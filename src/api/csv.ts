import { Elysia } from 'elysia';
import { createReadStream } from 'fs';
import { readFile } from 'fs/promises';
import path from 'path';
import csvParser from 'csv-parser';
import axios from 'axios';

const CSV_PATH = path.resolve(process.cwd(), 'data/customers.csv');
const API_URL = 'http://localhost:3000/api/process-customer';
const MAX_CONCURRENT = 50;
const MAX_RETRIES = 10;
const MAX_ERRORS_STORED = 500;

async function countCsvRows(filePath: string): Promise<number> {
  const text = await readFile(filePath, 'utf-8');
  let newlines = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\n') newlines++;
  }
  if (text.length > 0 && text[text.length - 1] !== '\n') {
    newlines++;
  }
  return newlines - 1;
}

const client = axios.create({ timeout: 30_000 });
const sleep = (ms: number) =>
  new Promise<void>((r) => {
    setTimeout(r, ms);
  });

export const csvRoutes = new Elysia({ prefix: '/api' }).post(
  '/csv',
  async () => {
    console.log('[csv] Route hit — counting rows…');

    let totalRows: number;
    try {
      totalRows = await countCsvRows(CSV_PATH);
    } catch (err) {
      console.error('[csv] Failed to read CSV file:', err);
      throw new Error('Could not read CSV file');
    }

    console.log(`[csv] Starting processing: ${totalRows} rows`);
    const startTime = Date.now();

    let processed = 0;
    let succeeded = 0;
    let failed = 0;
    let inFlight = 0;
    const errors: { row: number; id: string; message: string }[] = [];

    // Shared timestamp: no requests should be sent before this time.
    // Updated whenever ANY request receives a 429.
    let rateLimitResumeAt = 0;

    const result = await new Promise<{
      total: number;
      succeeded: number;
      failed: number;
      durationMs: number;
      requestsPerSecond: number;
      errors: typeof errors;
    }>((resolve, reject) => {
      let streamEnded = false;
      let resolved = false;

      let parser: ReturnType<typeof csvParser>;

      const tryFinish = () => {
        if (resolved) return;
        if (streamEnded && inFlight === 0) {
          resolved = true;
          const durationMs = Date.now() - startTime;
          console.log(
            `[csv] Complete: ${processed} processed | ${succeeded} succeeded | ${failed} failed | ${durationMs}ms`,
          );
          resolve({
            total: processed,
            succeeded,
            failed,
            durationMs,
            requestsPerSecond: parseFloat(((processed / durationMs) * 1000).toFixed(2)),
            errors,
          });
        }
      };

      const maybeResume = () => {
        if (
          !streamEnded &&
          !resolved &&
          inFlight < MAX_CONCURRENT &&
          Date.now() >= rateLimitResumeAt
        ) {
          parser.resume();
        }
      };

      const onRequestDone = () => {
        inFlight--;
        processed++;

        if (processed % 1000 === 0 || processed === totalRows) {
          const pct = ((processed / totalRows) * 100).toFixed(2);
          console.log(
            `[csv] Progress: ${processed}/${totalRows} (${pct}%) | Success: ${succeeded} | Failed: ${failed}`,
          );
        }

        maybeResume();
        tryFinish();
      };

      /**
       * Sends a single row to the process-customer endpoint.
       * On 429: pauses the stream, waits for the rate-limit window to reset,
       *         then retries — so the stream never floods past the limit.
       * On 5xx/network: retries with exponential backoff.
       * On success or permanent failure: calls onRequestDone.
       */
      const sendRow = async (
        row: { id: string; name: string; email: string },
        attempt = 0,
      ): Promise<void> => {
        // If the rate-limit window hasn't reset yet, wait for it
        const waitMs = rateLimitResumeAt - Date.now();
        if (waitMs > 0) {
          await sleep(waitMs);
        }

        try {
          await client.post(API_URL, {
            id: Number(row.id),
            name: row.name,
            email: row.email,
          });
          succeeded++;
          onRequestDone();
        } catch (err: unknown) {
          const axiosErr = err as {
            response?: { status?: number; headers?: Record<string, string> };
            message?: string;
          };
          const status = axiosErr.response?.status;

          if (attempt >= MAX_RETRIES) {
            failed++;
            if (errors.length < MAX_ERRORS_STORED) {
              errors.push({
                row: processed + 1,
                id: row.id,
                message: axiosErr.message ?? String(err),
              });
            }
            onRequestDone();
            return;
          }

          if (status === 429) {
            const retryAfterSec = Number(axiosErr.response?.headers?.['retry-after']) || 60;

            // Push the shared resume timestamp forward (with 1s buffer)
            // so ALL in-flight requests wait for the window to fully reset.
            const newResumeAt = Date.now() + (retryAfterSec + 1) * 1000;
            if (newResumeAt > rateLimitResumeAt) {
              rateLimitResumeAt = newResumeAt;
              parser.pause();
              console.log(
                `[csv] Rate limited — pausing stream for ${retryAfterSec + 1}s (attempt ${attempt + 1}/${MAX_RETRIES})`,
              );
            }

            // Sleep until the window resets, then retry this same row
            const w = rateLimitResumeAt - Date.now();
            if (w > 0) await sleep(w);
            return sendRow(row, attempt + 1);
          }

          if (!status || status >= 500) {
            // Network or server error: exponential backoff
            const delay = Math.min(1000 * 2 ** attempt, 30_000);
            await sleep(delay);
            return sendRow(row, attempt + 1);
          }

          // 4xx (non-429) — permanent client error, don't retry
          failed++;
          if (errors.length < MAX_ERRORS_STORED) {
            errors.push({
              row: processed + 1,
              id: row.id,
              message: axiosErr.message ?? String(err),
            });
          }
          onRequestDone();
        }
      };

      const fileStream = createReadStream(CSV_PATH);
      parser = fileStream.pipe(csvParser());

      fileStream.on('error', (err) => {
        console.error('[csv] File stream error:', err);
        if (!resolved) {
          resolved = true;
          reject(err);
        }
      });

      parser.on('error', (err) => {
        console.error('[csv] Parser error:', err);
        if (!resolved) {
          resolved = true;
          reject(err);
        }
      });

      parser.on('data', (row: { id: string; name: string; email: string }) => {
        inFlight++;

        if (inFlight >= MAX_CONCURRENT) {
          parser.pause();
        }

        sendRow(row);
      });

      parser.on('end', () => {
        console.log(`[csv] Stream finished — waiting for ${inFlight} in-flight requests`);
        streamEnded = true;
        tryFinish();
      });
    });

    return result;
  },
  {
    detail: {
      summary: 'Process CSV',
      description:
        'Streams data/customers.csv, sends each row to /api/process-customer with 50 max concurrent requests, retries with exponential backoff, and returns aggregated results.',
      tags: ['CSV'],
    },
  },
);
