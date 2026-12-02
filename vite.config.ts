import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

function getAllowedPreviewHosts(): string[] {
  const hosts = new Set<string>();
  const rawNgHosts = process.env.NG_ALLOWED_HOSTS;
  if (rawNgHosts) {
    for (const entry of rawNgHosts.split(',')) {
      const trimmed = entry.trim();
      if (trimmed) {
        hosts.add(trimmed);
      }
    }
  }
  const appUrl = process.env.APP_URL;
  if (appUrl) {
    try {
      const hostname = new URL(appUrl).hostname;
      if (hostname) {
        hosts.add(hostname);
      }
    } catch {
      // Ignore malformed APP_URL values
    }
  }
  return Array.from(hosts);
}

export default defineConfig(() => {
  const disableHmr = process.env.DISABLE_HMR === 'true';
  const port = Number(process.env.PORT) || 3000;
  const allowedHosts = getAllowedPreviewHosts();

  return {
    plugins: [
      react(),
      tailwindcss(),
      // In Vite 8, server.ws is decoupled from server.hmr and /@vite/client still
      // attempts to connect a WebSocket on load even when server.ws === false.
      // When DISABLE_HMR=true (e.g. Google AI Studio Preview), disable the client
      // WebSocket connect call while preserving CSS/dev exports (updateStyle, etc.).
      ...(disableHmr
        ? [
            {
              name: 'disable-vite-client-ws-when-hmr-off',
              apply: 'serve' as const,
              enforce: 'post' as const,
              transform(code: string, id: string) {
                const normalizedId = id.replace(/\\/g, '/').split('?')[0];
                if (
                  normalizedId.endsWith('/vite/dist/client/client.mjs') &&
                  code.includes('transport.connect(createHMRHandler(handleMessage));')
                ) {
                  return {
                    code: code
                      .replace(
                        'console.debug("[vite] connecting...");',
                        '/* [vite] ws disabled when DISABLE_HMR=true */',
                      )
                      .replace(
                        'transport.connect(createHMRHandler(handleMessage));',
                        '/* WebSocket connection disabled while DISABLE_HMR=true */',
                      ),
                    map: null,
                  };
                }
                return null;
              },
            },
          ]
        : []),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port,
      strictPort: true,
      ...(allowedHosts.length > 0 ? {allowedHosts} : {}),
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: !disableHmr,
      // In Vite 8, server.ws is decoupled from server.hmr; disable WS when HMR is off.
      ...(disableHmr ? {ws: false as const} : {}),
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: disableHmr ? null : {},
    },
  };
});
