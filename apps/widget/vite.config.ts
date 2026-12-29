import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function serveBuiltOrDevWidgetPlugin(): Plugin {
  return {
    name: 'jd-ai-widget-script-route',
    configureServer(server) {
      server.middlewares.use('/jd-ai-widget.js', async (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          next();
          return;
        }
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Access-Control-Allow-Origin', '*');
        const builtPath = path.resolve(__dirname, 'dist/jd-ai-widget.js');
        if (fs.existsSync(builtPath)) {
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.end(fs.readFileSync(builtPath, 'utf8'));
          return;
        }
        const transformed = await server.transformRequest('/src/widget-entry.ts');
        if (transformed?.code) {
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.end(transformed.code);
          return;
        }
        next();
      });

      server.middlewares.use('/demos/sample-site.html', (_req, res, next) => {
        const samplePath = path.resolve(__dirname, 'demos/sample-site.html');
        if (fs.existsSync(samplePath)) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(fs.readFileSync(samplePath, 'utf8'));
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [serveBuiltOrDevWidgetPlugin()],
  server: {
    port: 5175,
    host: '127.0.0.1',
    cors: true,
  },
  build: {
    emptyOutDir: true,
    lib: {
      entry: path.resolve(__dirname, 'src/widget-entry.ts'),
      name: 'JDAIWidgetGlobal',
      formats: ['iife'],
      fileName: () => 'jd-ai-widget.js',
    },
    rollupOptions: {
      output: {
        extend: true,
      },
    },
  },
});
