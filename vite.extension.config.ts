import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  const pkg = JSON.parse(
    fs.readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf8'),
  ) as { version?: string };
  return {
    base: './',
    define: {
      'import.meta.env.VITE_BUILD_TARGET': JSON.stringify('extension'),
      __APP_VERSION__: JSON.stringify(pkg.version ?? '1.1.0'),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'copy-extension-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const outDir = path.resolve(import.meta.dirname, 'dist-extension');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(outDir, 'src/assets');
          if (fs.existsSync(outDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
          const flagSrc = path.resolve(
            import.meta.dirname,
            'node_modules/flag-icons/flags/4x3',
          );
          const flagDist = path.resolve(outDir, 'flags/4x3');
          if (fs.existsSync(outDir) && fs.existsSync(flagSrc)) {
            fs.cpSync(flagSrc, flagDist, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      outDir: 'dist-extension',
      emptyOutDir: true,
    },
  };
});
