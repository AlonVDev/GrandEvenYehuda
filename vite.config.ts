import { defineConfig } from 'vite';
import { cpSync, createReadStream, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import wasm from 'vite-plugin-wasm';

// Map tiles live in data/chunks (owned by the map teammate). Serve them at /chunks/ in dev
// and copy them into dist/chunks/ at build, so they are never duplicated in git.
const chunks = resolve(import.meta.dirname, 'data/chunks');

// GitHub Pages project site: https://alonvdev.github.io/GrandEvenYehuda/
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/GrandEvenYehuda/' : '/',
  plugins: [wasm(), {
    name: 'chunks',
    configureServer(server) {
      server.middlewares.use('/chunks/', (req, res, next) => {
        const file = resolve(chunks, (req.url ?? '').split('?')[0].replace(/^\//, ''));
        if (!file.startsWith(chunks) || !existsSync(file)) return next();
        res.setHeader('Content-Type', 'application/json');
        createReadStream(file).pipe(res);
      });
    },
    closeBundle() { cpSync(chunks, resolve(import.meta.dirname, 'dist/chunks'), { recursive: true }); },
  }],
}));
