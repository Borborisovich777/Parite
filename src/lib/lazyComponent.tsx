import { use, type ComponentType } from 'react';

export interface ModuleLoader<TModule> {
  /** Starts (or reuses) the network request for the module. */
  load: () => Promise<TModule>;
  /** Starts loading in the background; a failure is retried on first render. */
  preload: () => void;
  /** Returns the module once it has loaded, without suspending. */
  peek: () => TModule | undefined;
}

const CHUNK_RELOAD_KEY = 'parite_chunk_reload_at';

/**
 * Each deploy replaces the content-hashed chunks in /assets, so a tab opened
 * before a deploy can fail to load a lazy chunk. When the server now serves a
 * different build, reload once to pick it up. A plain network error returns
 * false and is left to the caller.
 */
async function reloadIfNewBuildDeployed(): Promise<boolean> {
  try {
    const lastReloadAt = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? 0);
    if (Date.now() - lastReloadAt < 10_000) return false;

    const currentEntry = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
    if (!currentEntry) return false;

    const response = await fetch('/', { cache: 'no-store' });
    if (!response.ok) return false;

    const latestDocument = new DOMParser().parseFromString(await response.text(), 'text/html');
    const latestEntry = latestDocument
      .querySelector<HTMLScriptElement>('script[type="module"][src]')
      ?.getAttribute('src');
    if (!latestEntry || new URL(latestEntry, window.location.href).href === currentEntry) return false;

    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

/**
 * Wraps a dynamic `import()` so it runs once, can be started early (preloaded),
 * and can be read synchronously after it resolves.
 */
/* @__NO_SIDE_EFFECTS__ */
export function createModuleLoader<TModule>(
  importModule: () => Promise<TModule>,
): ModuleLoader<TModule> {
  let loadedModule: TModule | undefined;
  let pendingModule: Promise<TModule> | undefined;

  const load = () => {
    pendingModule ??= importModule().then(
      module => {
        loadedModule = module;
        return module;
      },
      async error => {
        // Keep the loading state on screen while the page reloads into the new build.
        if (await reloadIfNewBuildDeployed()) return new Promise<TModule>(() => {});

        // Let a later render retry, for example after a network blip.
        pendingModule = undefined;
        throw error;
      },
    );

    return pendingModule;
  };

  return {
    load,
    preload: () => {
      load().catch(() => {});
    },
    peek: () => loadedModule,
  };
}

/**
 * Like `React.lazy`, but renders synchronously once the module has been
 * preloaded, so an already-downloaded screen never flashes its Suspense
 * fallback. Until then it suspends to the nearest `<Suspense>` boundary.
 */
/* @__NO_SIDE_EFFECTS__ */
export function lazyComponent<TModule, TExport extends keyof TModule>(
  loader: ModuleLoader<TModule>,
  exportName: TExport,
): TModule[TExport] {
  function LazyComponent(props: object) {
    const module = loader.peek() ?? use(loader.load());
    const Component = module[exportName] as ComponentType<object>;

    return <Component {...props} />;
  }

  LazyComponent.displayName = `Lazy(${String(exportName)})`;

  return LazyComponent as TModule[TExport];
}
