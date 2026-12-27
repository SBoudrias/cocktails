/**
 * The content mapper executable: a JSON-RPC server over stdio that turns a
 * data file into a TypeScript module typed from its JSON Schema.
 *
 * Protocol (TypeScript 7.1 content mappers): LSP-style `Content-Length` framed
 * JSON-RPC. tsc sends `initialize`, then `openProject` per project, then
 * `transform` per imported file, and `closeProject` when the project is done.
 *
 * Run it through a tsconfig `contentMappers` entry; never import it.
 */

import process from 'node:process';
import { match } from 'ts-pattern';
import {
  asRecord,
  clearSchemaCaches,
  DIAGNOSTIC_SOURCE,
  readString,
  transformDataFile,
} from './transform.ts';

type JsonRpcRequest = {
  id?: number | string;
  method: string;
  params?: unknown;
};

/** The project handles tsc opened, between `openProject` and `closeProject`. */
const openProjects = new Set<string>();

function handleRequest(request: JsonRpcRequest): unknown {
  const params = asRecord(request.params);
  const projectHandle = readString(params, 'projectHandle') ?? '';
  return match(request.method)
    .with('initialize', () => ({
      positionEncoding: 'utf-16',
      diagnosticSource: DIAGNOSTIC_SOURCE,
    }))
    .with('openProject', () => {
      openProjects.add(projectHandle);
      return {};
    })
    .with('transform', () => {
      if (!openProjects.has(projectHandle)) {
        throw new Error(`Unknown project handle ${projectHandle}`);
      }
      return transformDataFile(
        readString(params, 'fileName') ?? '',
        readString(params, 'content') ?? '',
      );
    })
    .with('closeProject', () => {
      openProjects.delete(projectHandle);
      // The project is the unit that owns a schema snapshot: the next one reads
      // the schemas from disk again.
      if (openProjects.size === 0) {
        clearSchemaCaches();
      }
      return null;
    })
    .otherwise(() => null);
}

const write = (message: unknown): void => {
  const body = JSON.stringify(message);
  process.stdout.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
};

let pending = Buffer.alloc(0);

const drain = (): void => {
  for (;;) {
    const headerEnd = pending.indexOf('\r\n\r\n');
    if (headerEnd === -1) {
      return;
    }
    const header = pending.subarray(0, headerEnd).toString('utf8');
    const lengthMatch = /Content-Length: (\d+)/i.exec(header);
    if (lengthMatch?.[1] === undefined) {
      return;
    }
    const bodyStart = headerEnd + 4;
    const bodyEnd = bodyStart + Number(lengthMatch[1]);
    if (pending.length < bodyEnd) {
      return;
    }
    const body = pending.subarray(bodyStart, bodyEnd).toString('utf8');
    pending = pending.subarray(bodyEnd);

    const request: JsonRpcRequest = JSON.parse(body);
    if (request.id === undefined) {
      continue; // a notification: nothing to answer
    }
    try {
      write({ jsonrpc: '2.0', id: request.id, result: handleRequest(request) });
    } catch (error) {
      write({
        jsonrpc: '2.0',
        id: request.id,
        error: {
          code: -32603,
          message: error instanceof Error ? error.message : String(error),
        },
      });
    }
  }
};

process.stdin.on('data', (chunk: Buffer) => {
  pending = Buffer.concat([pending, chunk]);
  drain();
});
process.stdin.resume();
