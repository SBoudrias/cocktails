import { spawn } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const mainPath = path.join(import.meta.dirname, 'main.ts');
const podcastPath = path.join(
  import.meta.dirname,
  '../data/recipes/podcast/cocktail-college/_source.podcast',
);

type JsonRpcResponse = {
  id: number;
  result?: unknown;
  error?: { message: string };
};

const frame = (message: unknown): string => {
  const body = JSON.stringify(message);
  return `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`;
};

/** Sends every request at once and resolves with one response per request. */
const exchange = (requests: unknown[]): Promise<JsonRpcResponse[]> =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [mainPath], {
      stdio: ['pipe', 'pipe', 'inherit'],
    });
    const responses: JsonRpcResponse[] = [];
    let pending = Buffer.alloc(0);

    child.stdout.on('data', (chunk: Buffer) => {
      pending = Buffer.concat([pending, chunk]);
      for (;;) {
        const headerEnd = pending.indexOf('\r\n\r\n');
        if (headerEnd === -1) {
          return;
        }
        const header = pending.subarray(0, headerEnd).toString('utf8');
        const length = Number(/Content-Length: (\d+)/i.exec(header)?.[1]);
        const bodyStart = headerEnd + 4;
        if (pending.length < bodyStart + length) {
          return;
        }
        const body = pending.subarray(bodyStart, bodyStart + length).toString('utf8');
        pending = pending.subarray(bodyStart + length);
        const response: JsonRpcResponse = JSON.parse(body);
        responses.push(response);
        if (responses.length === requests.length) {
          child.kill();
          resolve(responses);
          return;
        }
      }
    });
    child.on('error', reject);
    child.stdin.write(requests.map(frame).join(''));
  });

describe('the content mapper server', () => {
  it('answers the content mapper protocol over stdio', async () => {
    const content = `${JSON.stringify(
      {
        $schema: '../../../../schemas/podcast.schema.json',
        name: 'Cocktail College',
        link: 'https://vinepair.com/cocktail-college/',
        description: 'A weekly deep-dive into classic cocktails.',
      },
      null,
      2,
    )}\n`;
    const responses = await exchange([
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
      { jsonrpc: '2.0', id: 2, method: 'openProject', params: { projectHandle: 'p1' } },
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'transform',
        params: { projectHandle: 'p1', fileName: podcastPath, content },
      },
      {
        jsonrpc: '2.0',
        id: 4,
        method: 'transform',
        params: { projectHandle: 'unknown', fileName: podcastPath, content },
      },
      { jsonrpc: '2.0', id: 5, method: 'closeProject', params: { projectHandle: 'p1' } },
    ]);

    expect(responses[0]?.result).toEqual({
      positionEncoding: 'utf-16',
      diagnosticSource: 'data-schema',
    });
    expect(responses[1]?.result).toEqual({});
    expect(responses[2]?.result).toMatchObject({ extension: '.ts', diagnostics: [] });
    expect(responses[3]?.error?.message).toBe('Unknown project handle unknown');
    expect(responses[4]?.result).toBeNull();
  });
});
