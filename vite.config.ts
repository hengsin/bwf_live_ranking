import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  const pkg = JSON.parse(
    fs.readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf8'),
  ) as { version?: string };
  return {
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version ?? '1.1.0'),
    },
    plugins: [
      react(),
      tailwindcss(),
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
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const flagSrc = path.resolve(
            import.meta.dirname,
            'node_modules/flag-icons/flags/4x3',
          );
          const flagDist = path.resolve(distDir, 'flags/4x3');
          if (fs.existsSync(distDir) && fs.existsSync(flagSrc)) {
            fs.cpSync(flagSrc, flagDist, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'serve-flag-svgs-dev',
        apply: 'serve',
        configureServer(server): void {
          const flagSrc = path.resolve(
            import.meta.dirname,
            'node_modules/flag-icons/flags/4x3',
          );
          server.middlewares.use('/flags/4x3', (req, res, next) => {
            const raw = (req.url || '').split('?')[0].replace(/^\/+/, '');
            if (!/^[a-z0-9-]+\.svg$/i.test(raw)) {
              next();
              return;
            }
            const filePath = path.join(flagSrc, raw);
            if (fs.existsSync(filePath)) {
              res.setHeader('Content-Type', 'image/svg+xml');
              res.setHeader('Cache-Control', 'public, max-age=86400');
              fs.createReadStream(filePath).pipe(res);
              return;
            }
            next();
          });
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
