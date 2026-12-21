import { defineConfig } from 'vitest/config';
import pkg from './package.json' with { type: 'json' };

// Shown under Meer, so you can check which build is on your phone.
const APP_VERSION = `${pkg.version} (${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC)`;

// The page may only talk to itself and to the Claude API, so the API key and
// photos can't be sent anywhere else. GitHub Pages can't set HTTP headers, so
// the policy goes in a <meta> tag. It is only added to the built page: the dev
// server injects inline scripts that this policy would block.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "connect-src 'self' https://api.anthropic.com",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

export default defineConfig({
  // The site is served from https://pmeyfroyt87.github.io/bordwijs/
  base: '/bordwijs/',
  build: { target: 'es2022' },
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  plugins: [
    {
      name: 'bordwijs-csp',
      apply: 'build',
      transformIndexHtml(html) {
        return html.replace(
          '<!-- CSP -->',
          `<meta http-equiv="Content-Security-Policy" content="${CSP}">`,
        );
      },
    },
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
});
