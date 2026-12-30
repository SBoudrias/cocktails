import { spawn } from 'node:child_process';

/**
 * Run yt-dlp to completion and hand back both its streams.
 *
 * Rejects only when the binary cannot start at all: yt-dlp exits non-zero for
 * a playlist holding one unavailable video (`--ignore-errors` keeps going) and
 * still prints the JSON the callers came for, so the exit status is not an
 * error here — the callers judge the output they got.
 */
export function runYtDlp(args: string[]): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn('yt-dlp', args);
    const stdout: string[] = [];
    const stderr: string[] = [];

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => stdout.push(chunk));
    child.stderr.on('data', (chunk: string) => stderr.push(chunk));
    child.on('error', (error) => {
      reject(new Error(`Failed to run yt-dlp: ${error.message}`, { cause: error }));
    });
    child.on('close', () => {
      resolve({ stdout: stdout.join(''), stderr: stderr.join('') });
    });
  });
}
