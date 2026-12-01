import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv, type Plugin} from 'vite';

import { cloudflare } from "@cloudflare/vite-plugin";
import { AUTH_REDIRECT_PARAM, authStorageKeyFor } from './src/lib/supabaseSession';

/**
 * The app loads the Supabase SDK on first use, so the landing page doesn't wait for it.
 * A visitor who may be signed in (a saved session, or a sign-in link in the URL) needs it
 * straight away, so this inline script starts that download alongside the app's own files.
 * It goes first in <head>: an inline script placed after the stylesheet would wait for it.
 */
function preloadSupabaseWhenSignedIn(supabaseUrl: string | undefined): Plugin {
  let base = '/';
  return {
    name: 'parite:preload-supabase-when-signed-in',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const chunk = Object.values(ctx.bundle ?? {}).find(file => file.type === 'chunk' && file.name === 'supabase');
        if (!supabaseUrl || !chunk) return html;

        let storageKey: string;
        try {
          storageKey = authStorageKeyFor(supabaseUrl);
        } catch {
          return html;
        }

        const script = [
          'try {',
          `if (${AUTH_REDIRECT_PARAM}.test(location.hash + location.search) || localStorage.getItem(${JSON.stringify(storageKey)}) !== null) {`,
          'var link = document.createElement("link");',
          'link.rel = "modulepreload";',
          'link.crossOrigin = "";',
          `link.href = ${JSON.stringify(base + chunk.fileName)};`,
          'document.head.appendChild(link);',
          '}',
          '} catch (error) {}',
        ].join(' ');
        return { html, tags: [{ tag: 'script', children: script, injectTo: 'head-prepend' }] };
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react(), tailwindcss(), cloudflare(), preloadSupabaseWhenSignedIn(env.VITE_SUPABASE_URL)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      // Keep fonts as separate cacheable files; Vite would otherwise inline the
      // smallest unicode subsets into the stylesheet as base64.
      assetsInlineLimit: (filePath: string) => (filePath.endsWith('.woff2') ? false : undefined),
      rollupOptions: {
        output: {
          // Vendor code changes less often than app code, so separate chunks
          // stay cached (immutable /assets/*) across app-only deploys.
          manualChunks(id) {
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react';
            if (/[\\/]node_modules[\\/](@supabase[\\/][^\\/]+|iceberg-js|tslib)[\\/]/.test(id)) return 'supabase';
            if (/[\\/]node_modules[\\/]qrcode\.react[\\/]/.test(id)) return 'qrcode';
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR can be disabled with DISABLE_HMR for low-resource local sessions.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});