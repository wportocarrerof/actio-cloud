import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FLUJOS_SRC_DIR = path.resolve(__dirname, '../../docs/flujos');

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function copyFlujosDir(srcDir: string, destDir: string): void {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'README.md') continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyFlujosDir(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function serveAndBundleFlujos(): Plugin {
  let outDir = path.resolve(__dirname, 'dist');

  return {
    name: 'actio-flujos-manual',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use('/flujos', (req, res, next) => {
        const rawUrl = (req.url ?? '/').split('?')[0] ?? '/';
        const relPath = rawUrl === '/' || rawUrl === '' ? 'index.html' : rawUrl.replace(/^\/+/, '');
        const resolved = path.resolve(FLUJOS_SRC_DIR, relPath);

        if (!resolved.startsWith(FLUJOS_SRC_DIR + path.sep) && resolved !== FLUJOS_SRC_DIR) {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }
        if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
          next();
          return;
        }

        const ext = path.extname(resolved).toLowerCase();
        res.setHeader('Content-Type', MIME_BY_EXT[ext] ?? 'application/octet-stream');
        fs.createReadStream(resolved).pipe(res);
      });
    },
    closeBundle() {
      copyFlujosDir(FLUJOS_SRC_DIR, path.join(outDir, 'flujos'));
    },
  };
}

export default defineConfig({
  plugins: [react(), serveAndBundleFlujos()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
});
