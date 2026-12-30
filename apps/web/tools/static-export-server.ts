/**
 * The static server the offline harness serves the export through: it mirrors
 * GitHub Pages' clean-URL resolution (route → route.html) over the export
 * directory, answers with Pages' real cache header, and can be taken offline
 * mid-run.
 *
 * `setOnline(false)` destroys sockets, so the offline phases run on genuine
 * network failures — what the service worker sees in the field. `setOnline`
 * and `setServingRoots` are the harness's controls: the redeploy phase puts an
 * overlay directory of changed files ahead of the export, standing in for a
 * newly deployed build.
 */
import { readFile, stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

export type ExportServer = {
  /** `http://127.0.0.1:<port>` — the origin the export is served from. */
  origin: string;
  setOnline(nextOnline: boolean): void;
  setServingRoots(roots: string[]): void;
  close(): Promise<void>;
};

/**
 * The decoded path of a request's URL, or none when it is malformed: a bad
 * percent-encoding answers 400, never a crash.
 */
function requestPath(url: string | undefined): string | undefined {
  try {
    return decodeURIComponent(new URL(url ?? '/', 'http://127.0.0.1').pathname);
  } catch {
    return undefined;
  }
}

/**
 * The file a clean URL resolves to, the way GitHub Pages resolves it: the path
 * itself, then `.html` beside it, then a directory's `index.html`. The serving
 * roots are searched in order, so an overlay root wins over the export behind
 * it.
 */
async function findServedFile(roots: string[], rel: string) {
  const withSlash = rel.endsWith('/') ? `${rel}index.html` : rel;
  for (const candidate of [withSlash, `${withSlash}.html`, `${withSlash}/index.html`]) {
    for (const root of roots) {
      const filepath = path.join(root, candidate);
      const fileStat = await stat(filepath).catch(() => undefined);
      if (fileStat?.isFile()) return { filepath, candidate };
    }
  }
  return undefined;
}

/**
 * Start serving the export on a free loopback port. `basePath` is the base
 * path the export was built with: requests outside it are not the app's.
 */
export async function startExportServer({
  outDir,
  basePath,
}: {
  outDir: string;
  basePath: string;
}): Promise<ExportServer> {
  let servingRoots = [outDir];
  let online = true;

  /** Answers one request from the serving roots: its file, or a 400/404. */
  const answer = async (req: http.IncomingMessage, res: http.ServerResponse) => {
    if (!online) {
      req.socket.destroy();
      return;
    }
    const pathname = requestPath(req.url);
    if (pathname === undefined) {
      res.writeHead(400).end();
      return;
    }
    if (!pathname.startsWith(basePath)) {
      res.writeHead(404).end('not found');
      return;
    }
    const served = await findServedFile(
      servingRoots,
      pathname.slice(basePath.length) || '/',
    );
    if (!served) {
      res.writeHead(404).end('not found');
      return;
    }
    res
      .writeHead(200, {
        'Content-Type':
          MIME[path.extname(served.candidate)] ?? 'application/octet-stream',
        // GitHub Pages' real header (curl-verified: max-age=600 on
        // every file, sw.js included). The harness must run inside
        // that window, not around it: a no-store server can't tell a
        // service worker that honors the HTTP cache from one that
        // fetches past it, and the pull-to-update refresh is only
        // correct if the worker's fetches never land on the CDN's
        // stale window.
        'Cache-Control': 'max-age=600',
      })
      .end(await readFile(served.filepath));
  };

  const serve = async (req: http.IncomingMessage, res: http.ServerResponse) => {
    try {
      await answer(req, res);
    } catch {
      // A request that fails mid-reply (a client that hung up): the socket is
      // gone, so there is nobody left to answer.
      res.destroy();
    }
  };

  const server = http.createServer(serve);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;

  return {
    origin: `http://127.0.0.1:${port}`,
    setOnline(nextOnline: boolean) {
      online = nextOnline;
    },
    setServingRoots(roots: string[]) {
      servingRoots = roots;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
