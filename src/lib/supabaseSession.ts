// How to tell, without loading the Supabase SDK, that a visitor may be signed in.
// Shared by the app (src/lib/supabase.ts) and the build (vite.config.ts), so both agree.

/** Where the SDK saves the signed-in session: its own default key, sb-<project ref>-auth-token. */
export function authStorageKeyFor(supabaseUrl: string): string {
  return `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;
}

/** Sign-in links (email confirmation, password reset) bring the session in the URL. */
export const AUTH_REDIRECT_PARAM = /[#?&](?:access_token|error_description|code)=/;
