import 'dotenv/config';
import express from 'express';
import type { Express, Request, Response } from 'express';
import fs from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  handleCompare,
  handleCurrentWeekTournaments,
  handleExtranetBreakdownsSync,
  handleExtranetRankingsSync,
  handleExtranetSync,
  handlePlayerProfile,
  handleRankings,
} from './bwfApiCore.ts';

export interface StartServerOptions {
  port?: number;
  host?: string;
  distPath?: string;
  isProduction?: boolean;
}

export interface RunningServer {
  app: Express;
  server: Server;
  port: number;
  host: string;
  close: () => Promise<void>;
}

function resolveDefaultDistPath(): string {
  try {
    if (typeof __dirname === 'string') {
      return path.resolve(__dirname, 'dist');
    }
  } catch {
    // ESM runtime without __dirname
  }
  const metaUrl = import.meta.url;
  if (metaUrl) {
    return path.resolve(path.dirname(fileURLToPath(metaUrl)), 'dist');
  }
  return path.resolve(process.cwd(), 'dist');
}

export async function createExpressApp(options: StartServerOptions = {}): Promise<Express> {
  const isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
  const distPath = options.distPath ?? resolveDefaultDistPath();

  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // GET /api/tournaments/current-week?refresh=false
  app.get('/api/tournaments/current-week', async (req: Request, res: Response) => {
    const result = await handleCurrentWeekTournaments(req.query as Record<string, unknown>);
    res.status(result.status).json(result.data);
  });

  // POST /api/tournaments/extranet-sync (client-side browser/WebView BWF Extranet live feed sync)
  app.post('/api/tournaments/extranet-sync', async (req: Request, res: Response) => {
    const result = await handleExtranetSync((req.body ?? {}) as Record<string, unknown>);
    res.status(result.status).json(result.data);
  });

  // POST /api/rankings/extranet-sync (client-side browser/WebView BWF Extranet world rankings sync)
  app.post('/api/rankings/extranet-sync', async (req: Request, res: Response) => {
    const result = await handleExtranetRankingsSync((req.body ?? {}) as Record<string, unknown>);
    res.status(result.status).json(result.data);
  });

  // POST /api/rankings/extranet-breakdowns-sync (official BWF Extranet 52-week player breakdowns)
  app.post('/api/rankings/extranet-breakdowns-sync', async (req: Request, res: Response) => {
    const result = await handleExtranetBreakdownsSync((req.body ?? {}) as Record<string, unknown>);
    res.status(result.status).json(result.data);
  });

  // GET /api/rankings?discipline=MS&mode=live|world|race&page=1&pageSize=25&...
  app.get('/api/rankings', async (req: Request, res: Response) => {
    const result = await handleRankings(req.query as Record<string, unknown>);
    res.status(result.status).json(result.data);
  });

  // POST /api/player-profile
  app.post('/api/player-profile', async (req: Request, res: Response) => {
    const result = await handlePlayerProfile((req.body ?? {}) as Record<string, unknown>);
    res.status(result.status).json(result.data);
  });

  // POST /api/compare
  app.post('/api/compare', async (req: Request, res: Response) => {
    const result = await handleCompare((req.body ?? {}) as Record<string, unknown>);
    res.status(result.status).json(result.data);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  return app;
}

export async function startServer(options: StartServerOptions = {}): Promise<RunningServer> {
  const isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
  const requestedPort = options.port ?? (Number(process.env.PORT) || 3000);
  const defaultHost =
    process.env.HOST?.trim() ||
    (!isProduction && !process.env.K_SERVICE ? 'localhost' : '0.0.0.0');
  const host = options.host ?? defaultHost;
  const app = await createExpressApp({ ...options, isProduction });

  return new Promise<RunningServer>((resolve, reject) => {
    const server = app.listen(requestedPort, host, () => {
      const addr = server.address() as AddressInfo | null;
      const actualPort = addr?.port ?? requestedPort;
      if (process.env.SHUTTLERANK_EMBEDDED !== 'true') {
        console.log(`ShuttleRank server listening on http://${host}:${actualPort}`);
      }
      resolve({
        app,
        server,
        port: actualPort,
        host,
        close: () =>
          new Promise<void>((resClose) => {
            server.close(() => resClose());
          }),
      });
    });
    server.on('error', reject);
  });
}

if (process.env.SHUTTLERANK_EMBEDDED !== 'true') {
  startServer().catch((err) => {
    console.error('Failed to start ShuttleRank server:', err);
    process.exit(1);
  });
}
