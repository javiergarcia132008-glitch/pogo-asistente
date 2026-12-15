/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { readFileSync } from 'node:fs';

// promos.json vive en la raíz porque lo actualiza la tarea programada de Claude cada 3 días.
// Este plugin lo sirve en desarrollo y lo copia al build sin moverlo de sitio.
function promos(): Plugin {
  const read = () => readFileSync(new URL('./promos.json', import.meta.url), 'utf8');
  return {
    name: 'promos-json',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0].endsWith('/promos.json')) { res.setHeader('Content-Type', 'application/json'); res.end(read()); }
        else next();
      });
    },
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'promos.json', source: read() }); },
  };
}

export default defineConfig({
  base: '/pogo-asistente/',
  plugins: [preact(), promos()],
  build: { target: 'es2022', sourcemap: false },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'worker/src/**/*.test.ts'] },
});
