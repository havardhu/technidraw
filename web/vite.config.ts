import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// The content security policy is part of the build (not a host setting), so it moves with the code.
// The browser may only talk to its own origin and the Tomteplan API. No third-party scripts.
function cspPlugin(apiOrigins: string[]): Plugin {
  const connect = ["'self'", ...apiOrigins].join(' ');
  const img = ["'self'", 'data:', 'blob:', ...apiOrigins].join(' ');
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src ${img}`,
    `connect-src ${connect}`,
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
  return {
    name: 'tomteplan-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace('<!-- csp -->', `<meta http-equiv="Content-Security-Policy" content="${csp}">`);
    },
  };
}

const origin = (url: string | undefined) => {
  if (!url) return null;
  try { return new URL(url).origin; } catch { return null; }
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiOrigins = [...new Set([origin(env.VITE_API_URL), origin(env.VITE_RENDER_URL)].filter((o): o is string => !!o))];
  return {
    plugins: [react(), cspPlugin(apiOrigins)],
    server: {
      port: 5173,
      // same-origin in development: /api goes to the local API
      proxy: { '/api': { target: env.VITE_DEV_API ?? 'http://localhost:5080', changeOrigin: true, timeout: 300_000, proxyTimeout: 300_000 } },
    },
    test: { environment: 'node', include: ['src/**/*.test.ts'] },
  };
});
