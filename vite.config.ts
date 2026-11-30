import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), cloudflare()],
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