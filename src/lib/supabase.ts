import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { AccountAccess } from '../types';
import { createModuleLoader } from './lazyComponent';
import { AUTH_REDIRECT_PARAM, authStorageKeyFor } from './supabaseSession';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// The SDK is a large download that the landing page doesn't use, so it loads the first
// time something needs the client instead of with the page. For a visitor who may be
// signed in, a script that vite.config.ts adds to index.html starts the download at once.
// Naming the one export used lets the bundler leave the rest of the SDK out.
const supabaseSdk = createModuleLoader(() =>
  import('@supabase/supabase-js').then(({ createClient }) => ({ createClient })),
);
let supabaseClient: SupabaseClient | undefined;
const readyListeners = new Set<(client: SupabaseClient) => void>();

export async function getSupabase(): Promise<SupabaseClient> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.');
  }

  const { createClient } = await supabaseSdk.load();
  if (!supabaseClient) {
    supabaseClient = createClient(supabaseUrl!, supabaseAnonKey!, {
      // The SDK's default key, passed explicitly so existing sign-ins carry over and
      // mayHaveSession() checks the same key.
      auth: { storageKey: authStorageKeyFor(supabaseUrl!) },
    });
    for (const listener of readyListeners) listener(supabaseClient);
    readyListeners.clear();
  }

  return supabaseClient;
}

/**
 * Calls back with the client as soon as it exists, whatever loads it first (restoring a
 * session, the background preload or a sign-in). Returns a function that stops waiting.
 */
export function onSupabaseReady(listener: (client: SupabaseClient) => void): () => void {
  if (supabaseClient) {
    listener(supabaseClient);
    return () => {};
  }

  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
}

/**
 * False only when nobody can be signed in on this device: no saved session and no
 * sign-in link in the URL. The landing page can then show without waiting for the SDK.
 */
export function mayHaveSession(): boolean {
  if (!isSupabaseConfigured) return false;

  const { hash, search } = window.location;
  if (AUTH_REDIRECT_PARAM.test(hash) || AUTH_REDIRECT_PARAM.test(search)) return true;

  try {
    return window.localStorage.getItem(authStorageKeyFor(supabaseUrl!)) !== null;
  } catch {
    // Storage is blocked or the URL is malformed: let the SDK decide, as before.
    return true;
  }
}

/**
 * Loads the SDK in the background once the page has finished loading, so signing in
 * doesn't wait for it. Returns a function that cancels a preload that hasn't started.
 */
export function preloadSupabaseAfterPageLoad(): () => void {
  let idleCallback: number | undefined;
  let timer: number | undefined;

  const preload = () => {
    // A failure is retried, and reported, by the next call that needs the client.
    getSupabase().catch(() => {});
  };
  const schedule = () => {
    if (typeof window.requestIdleCallback === 'function') {
      idleCallback = window.requestIdleCallback(preload, { timeout: 2000 });
    } else {
      timer = window.setTimeout(preload, 200);
    }
  };

  if (document.readyState === 'complete') schedule();
  else window.addEventListener('load', schedule, { once: true });

  return () => {
    window.removeEventListener('load', schedule);
    if (idleCallback !== undefined) window.cancelIdleCallback(idleCallback);
    if (timer !== undefined) window.clearTimeout(timer);
  };
}

function throwAuthError(error: unknown): never {
  if (error && typeof error === 'object' && 'message' in error) {
    const authError = new Error(String((error as { message: unknown }).message)) as Error & {
      code?: string;
      reasons?: string[];
    };
    const code = 'code' in error ? (error as { code?: unknown }).code : undefined;
    const reasons = 'reasons' in error ? (error as { reasons?: unknown }).reasons : undefined;

    if (typeof code === 'string') authError.code = code;
    if (Array.isArray(reasons)) {
      authError.reasons = reasons.filter((reason): reason is string => typeof reason === 'string');
    }

    throw authError;
  }

  throw new Error('Authentication failed.');
}

export async function signUpWithEmail(
  email: string,
  password: string,
  emailRedirectTo?: string,
): Promise<User | null> {
  const client = await getSupabase();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: emailRedirectTo ? { emailRedirectTo } : undefined,
  });
  if (error) throwAuthError(error);
  return data.session?.user ?? null;
}

export async function signInWithEmail(email: string, password: string): Promise<User | null> {
  const client = await getSupabase();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throwAuthError(error);
  return data.user ?? null;
}

export async function sendPasswordResetEmail(email: string, redirectTo: string): Promise<void> {
  const client = await getSupabase();
  const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throwAuthError(error);
}

export async function setRecoveredPassword(password: string): Promise<User> {
  const client = await getSupabase();
  const { data, error } = await client.auth.updateUser({ password });
  if (error) throwAuthError(error);
  if (!data.user) throw new Error('Could not update the account password.');
  return data.user;
}

export async function signOut(): Promise<void> {
  const client = await getSupabase();
  const { error } = await client.auth.signOut();
  if (error) throwAuthError(error);
}

function parseAccountAccess(value: unknown, operation: string): AccountAccess {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${operation} returned an invalid account record.`);
  }

  return value as AccountAccess;
}

export type AccountAccessLookup =
  | { mode: 'enforced'; access: AccountAccess }
  | { mode: 'legacy'; access: null };

const isMissingAccountAccessRpc = (error: unknown) => {
  if (!error || typeof error !== 'object') return false;

  const candidate = error as { code?: unknown; message?: unknown; details?: unknown; hint?: unknown };
  const context = [candidate.message, candidate.details, candidate.hint]
    .filter((value): value is string => typeof value === 'string')
    .join(' ')
    .toLowerCase();

  return candidate.code === 'PGRST202' && context.includes('get_my_account_access');
};

const accountApprovalIsRequired = String(import.meta.env.VITE_ACCOUNT_APPROVAL_MODE ?? '')
  .trim()
  .toLowerCase() === 'required';

const accountAccessUnavailableError = () => {
  const error = new Error(
    'Account verification is temporarily unavailable. Ask an administrator to finish the account-access setup, then try again.'
  ) as Error & { code?: string };
  error.code = 'ACCOUNT_ACCESS_UNAVAILABLE';
  return error;
};

export async function getMyAccountAccess(): Promise<AccountAccessLookup> {
  const client = await getSupabase();
  let { data, error } = await client.rpc('get_my_account_access');

  // A schema-cache refresh can briefly make a newly deployed RPC invisible.
  // Retry once before treating the project as a pre-account-approval schema.
  if (isMissingAccountAccessRpc(error)) {
    await new Promise(resolve => window.setTimeout(resolve, 300));
    ({ data, error } = await client.rpc('get_my_account_access'));
  }

  if (isMissingAccountAccessRpc(error)) {
    if (accountApprovalIsRequired) throw accountAccessUnavailableError();

    // Backward compatibility for projects that have not installed the account
    // approval migration yet. Never use this path for permission, network, data,
    // or real pending/rejected-account errors.
    return { mode: 'legacy', access: null };
  }

  if (error) throwAuthError(error);
  return {
    mode: 'enforced',
    access: parseAccountAccess(data, 'get_my_account_access'),
  };
}

export async function listPendingAccountAccess(): Promise<AccountAccess[]> {
  const client = await getSupabase();
  const { data, error } = await client.rpc('list_pending_account_access');
  if (error) throwAuthError(error);
  if (!Array.isArray(data)) throw new Error('Could not read account approval requests.');
  return data.map(value => parseAccountAccess(value, 'list_pending_account_access'));
}

export async function approveAccount(userId: string): Promise<void> {
  const client = await getSupabase();
  const { error } = await client.rpc('approve_account', { user_id_input: userId });
  if (error) throwAuthError(error);
}

export async function rejectAccount(userId: string): Promise<void> {
  const client = await getSupabase();
  const { error } = await client.rpc('reject_account', { user_id_input: userId });
  if (error) throwAuthError(error);
}

async function reauthenticateWithPassword(email: string, currentPassword: string): Promise<User> {
  const client = await getSupabase();
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password: currentPassword,
  });
  if (error) throwAuthError(error);
  if (!data.user) throw new Error('Could not verify the signed-in account.');
  return data.user;
}

export async function changeAccountEmail(
  currentEmail: string,
  currentPassword: string,
  nextEmail: string,
): Promise<User> {
  const client = await getSupabase();
  await reauthenticateWithPassword(currentEmail, currentPassword);

  const { data, error } = await client.auth.updateUser({ email: nextEmail });
  if (error) throwAuthError(error);
  if (!data.user) throw new Error('Could not update the account email.');
  return data.user;
}

export async function changeAccountPassword(nextPassword: string): Promise<User> {
  const client = await getSupabase();
  const { data, error } = await client.auth.updateUser({ password: nextPassword });
  if (error) throwAuthError(error);
  if (!data.user) throw new Error('Could not update the account password.');
  return data.user;
}
