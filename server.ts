import 'dotenv/config';
import express from 'express';
import type { Express, NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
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

const COMPRESSIBLE_MIME_RE =
  /^(?:application\/json|application\/javascript|text\/javascript|text\/html|text\/css|text\/plain|image\/svg\+xml)(?:;|$)/i;
const MIN_COMPRESS_BYTES = 1024;

function compressionMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'HEAD') {
    next();
    return;
  }

  const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
  const encoding: 'br' | 'gzip' | null = /\bbr\b/i.test(acceptEncoding)
    ? 'br'
    : /\bgzip\b/i.test(acceptEncoding)
      ? 'gzip'
      : null;

  if (!encoding) {
    next();
    return;
  }

  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);
  const origWriteHead = res.writeHead.bind(res);

  let compressor: zlib.BrotliCompress | zlib.Gzip | null = null;
  let decided = false;

  const ensureDecision = (firstChunkSize?: number): void => {
    if (decided) return;
    decided = true;

    if (
      res.statusCode === 204 ||
      res.statusCode === 304 ||
      res.getHeader('content-encoding')
    ) {
      return;
    }

    const contentType = String(res.getHeader('content-type') ?? '');
    if (!COMPRESSIBLE_MIME_RE.test(contentType)) {
      return;
    }

    const contentLengthHeader = res.getHeader('content-length');
    const knownLength =
      typeof contentLengthHeader === 'number'
        ? contentLengthHeader
        : typeof contentLengthHeader === 'string'
          ? Number(contentLengthHeader)
          : firstChunkSize;

    if (typeof knownLength === 'number' && Number.isFinite(knownLength) && knownLength < MIN_COMPRESS_BYTES) {
      return;
    }

    res.removeHeader('content-length');
    res.setHeader('Content-Encoding', encoding);
    res.vary('Accept-Encoding');

    let waitingForSocketDrain = false;
    let compressorPausedSource = false;

    compressor =
      encoding === 'br'
        ? zlib.createBrotliCompress({
            params: {
              [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
            },
          })
        : zlib.createGzip({ level: 6 });

    compressor.on('data', (chunk: Buffer) => {
      if (origWrite(chunk) === false) {
        waitingForSocketDrain = true;
        compressor?.pause();
        res.once('drain', () => {
          waitingForSocketDrain = false;
          compressor?.resume();
        });
      }
    });
    compressor.on('drain', () => {
      if (compressorPausedSource) {
        compressorPausedSource = false;
        if (!waitingForSocketDrain) {
          res.emit('drain');
        }
      }
    });
    compressor.on('end', () => {
      origEnd();
    });
    compressor.on('error', () => {
      origEnd();
    });
    res.on('close', () => {
      if (compressor && !compressor.destroyed) {
        compressor.destroy();
      }
    });

    // Track when compressor.write returns false so we forward 'drain' back to piped streams
    const origCompressorWrite = compressor.write.bind(compressor);
    compressor.write = ((...writeArgs: unknown[]) => {
      const ok = (origCompressorWrite as (...a: unknown[]) => boolean)(...writeArgs);
      if (!ok) {
        compressorPausedSource = true;
      }
      return ok;
    }) as typeof compressor.write;
  };

  res.writeHead = ((statusCode: number, ...args: unknown[]) => {
    res.statusCode = statusCode;
    // Apply any headers passed to writeHead before deciding compression
    const lastArg = args[args.length - 1];
    if (lastArg && typeof lastArg === 'object' && !Array.isArray(lastArg)) {
      for (const [k, v] of Object.entries(lastArg as Record<string, string | number | readonly string[]>)) {
        if (v !== undefined) res.setHeader(k, v);
      }
      args.pop();
    }
    ensureDecision();
    return (origWriteHead as (...a: unknown[]) => Response)(statusCode, ...args);
  }) as typeof res.writeHead;

  res.write = ((chunk: unknown, encodingArg?: unknown, cb?: unknown) => {
    ensureDecision();
    if (compressor) {
      return (compressor.write as (...a: unknown[]) => boolean)(chunk, encodingArg, cb);
    }
    return (origWrite as (...a: unknown[]) => boolean)(chunk, encodingArg, cb);
  }) as typeof res.write;

  res.end = ((chunk?: unknown, encodingArg?: unknown, cb?: unknown) => {
    const chunkLen =
      typeof chunk === 'string'
        ? Buffer.byteLength(chunk)
        : Buffer.isBuffer(chunk) || chunk instanceof Uint8Array
          ? chunk.byteLength
          : undefined;
    ensureDecision(chunkLen);
    if (compressor) {
      if (typeof chunk === 'function') {
        compressor.end(chunk as () => void);
      } else if (chunk !== undefined) {
        (compressor.end as (...a: unknown[]) => void)(chunk, encodingArg, cb);
      } else {
        compressor.end();
      }
      return res;
    }
    return (origEnd as (...a: unknown[]) => Response)(chunk, encodingArg, cb);
  }) as typeof res.end;

  next();
}

export async function createExpressApp(options: StartServerOptions = {}): Promise<Express> {
  const isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
  const distPath = options.distPath ?? resolveDefaultDistPath();

  const app = express();
  app.disable('x-powered-by');
  app.use(compressionMiddleware);
  app.use(express.json({ limit: '4mb' }));

  const setApiGetCacheHeaders = (req: Request, res: Response, status: number): void => {
    if (status === 200 && req.query.refresh !== 'true') {
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    } else {
      res.setHeader('Cache-Control', 'no-store');
    }
  };

  // GET /api/tournaments/current-week?refresh=false
  app.get('/api/tournaments/current-week', async (req: Request, res: Response) => {
    const result = await handleCurrentWeekTournaments(req.query as Record<string, unknown>);
    setApiGetCacheHeaders(req, res, result.status);
    res.status(result.status).json(result.data);
  });

  // POST /api/tournaments/extranet-sync (client-side browser/WebView BWF Extranet live feed sync)
  app.post('/api/tournaments/extranet-sync', async (req: Request, res: Response) => {
    const result = await handleExtranetSync((req.body ?? {}) as Record<string, unknown>);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json(result.data);
  });

  // POST /api/rankings/extranet-sync (client-side browser/WebView BWF Extranet world rankings sync)
  app.post('/api/rankings/extranet-sync', async (req: Request, res: Response) => {
    const result = await handleExtranetRankingsSync((req.body ?? {}) as Record<string, unknown>);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json(result.data);
  });

  // POST /api/rankings/extranet-breakdowns-sync (official BWF Extranet 52-week player breakdowns)
  app.post('/api/rankings/extranet-breakdowns-sync', async (req: Request, res: Response) => {
    const result = await handleExtranetBreakdownsSync((req.body ?? {}) as Record<string, unknown>);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json(result.data);
  });

  // GET /api/rankings?discipline=MS&mode=live|world|race&page=1&pageSize=25&...
  app.get('/api/rankings', async (req: Request, res: Response) => {
    const result = await handleRankings(req.query as Record<string, unknown>);
    setApiGetCacheHeaders(req, res, result.status);
    res.status(result.status).json(result.data);
  });

  // POST /api/player-profile
  app.post('/api/player-profile', async (req: Request, res: Response) => {
    const result = await handlePlayerProfile((req.body ?? {}) as Record<string, unknown>);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json(result.data);
  });

  // POST /api/compare
  app.post('/api/compare', async (req: Request, res: Response) => {
    const result = await handleCompare((req.body ?? {}) as Record<string, unknown>);
    res.setHeader('Cache-Control', 'no-store');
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
    // Content-hashed Vite bundles are immutable for 1 year
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        maxAge: '1y',
        immutable: true,
        etag: true,
      }),
    );
    // Self-hosted 4x3 country flag SVGs
    app.use(
      '/flags',
      express.static(path.join(distPath, 'flags'), {
        maxAge: '30d',
        immutable: true,
        etag: true,
      }),
    );
    // Remaining static files (favicons, icons, etc.)
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: '7d',
        etag: true,
      }),
    );

    const indexFile = path.join(distPath, 'index.html');
    const cachedIndexHtml = fs.existsSync(indexFile) ? fs.readFileSync(indexFile) : null;

    app.get('*', (_req: Request, res: Response) => {
      if (cachedIndexHtml) {
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(cachedIndexHtml);
      } else if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache');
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
