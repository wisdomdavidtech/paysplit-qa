import { request, type APIRequestContext } from '@playwright/test';
import { config } from './config';

export interface ApiResponse<T = any> {
  status: number;
  body: T;
  headers: Record<string, string>;
  /** Raw text, useful for non-JSON responses such as the CSV export. */
  text: string;
}

export interface CallOptions {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  /** Overrides the client's token. Pass `null` to send the request anonymously. */
  token?: string | null;
  multipart?: Record<string, string | { name: string; mimeType: string; buffer: Buffer }>;
  headers?: Record<string, string>;
  /**
   * What to do when the environment's throttle answers 429. Default 'wait': sleep until the
   * window resets and re-send. Use 'return' in tests that must SEE the 429 (rate-limit tests).
   */
  rateLimit?: 'wait' | 'return';
}

/**
 * A throttling 429 means "refused, NOT processed", so re-sending is safe for any method,
 * POST included. Business rules can also answer 429 (KYC: "Daily attempt limit reached");
 * those carry an error `code` and must be returned to the test, never waited out.
 */
const isThrottled = (res: ApiResponse) => res.status === 429 && !(res.body && typeof res.body === 'object' && 'code' in res.body);
const MAX_THROTTLE_WAITS = 10;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Thin wrapper around Playwright's APIRequestContext.
 *
 * Deliberately does NOT throw on 4xx/5xx: negative tests need to assert on the
 * status code and error body, so every call returns {status, body, headers}.
 */
export class ApiClient {
  constructor(
    private readonly ctx: APIRequestContext,
    public token?: string,
  ) {}

  static async create(token?: string): Promise<ApiClient> {
    const ctx = await request.newContext({ ignoreHTTPSErrors: false });
    return new ApiClient(ctx, token);
  }

  withToken(token: string | undefined): ApiClient {
    return new ApiClient(this.ctx, token);
  }

  /**
   * Two different kinds of "try again", handled differently on purpose:
   *  1. Throttling (429 without an error code): the server did nothing, so ANY method is
   *     re-sent after the rate-limit window resets.
   *  2. Transient infrastructure errors (502/503/504, connection resets): the server MAY have
   *     done the work, so ONLY idempotent requests are retried. A POST is never retried here:
   *     re-sending a money-moving request is exactly the double-payment bug this suite hunts.
   */
  async call<T = any>(method: string, path: string, opts: CallOptions = {}): Promise<ApiResponse<T>> {
    for (let wait = 1; ; wait++) {
      const res = await this.callWithTransientRetry<T>(method, path, opts);
      if (!isThrottled(res) || opts.rateLimit === 'return' || wait > MAX_THROTTLE_WAITS) return res;
      const resetSeconds = Number(res.headers['retry-after'] ?? res.headers['x-ratelimit-reset'] ?? 15);
      await sleep(Math.min(Math.max(resetSeconds, 5), 65) * 1_000);
    }
  }

  private async callWithTransientRetry<T = any>(method: string, path: string, opts: CallOptions): Promise<ApiResponse<T>> {
    const idempotent = ['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS'].includes(method.toUpperCase());
    const maxAttempts = idempotent ? 4 : 1;
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await this.callOnce<T>(method, path, opts);
        if (attempt < maxAttempts && [502, 503, 504].includes(res.status)) {
          await sleep(1_000 * attempt);
          continue;
        }
        return res;
      } catch (err) {
        if (attempt >= maxAttempts) throw err;
        await sleep(1_000 * attempt);
      }
    }
  }

  private async callOnce<T = any>(method: string, path: string, opts: CallOptions = {}): Promise<ApiResponse<T>> {
    const token = opts.token === null ? undefined : (opts.token ?? this.token);
    const url = `${config.apiBaseUrl}${path}`;
    const params = opts.query
      ? Object.fromEntries(
          Object.entries(opts.query)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)]),
        )
      : undefined;

    const res = await this.ctx.fetch(url, {
      method,
      params,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers ?? {}),
      },
      ...(opts.multipart ? { multipart: opts.multipart } : opts.body !== undefined ? { data: opts.body } : {}),
      failOnStatusCode: false,
      timeout: 30_000,
    });

    const text = await res.text();
    let body: any = text;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      /* non-JSON body (e.g. CSV) – keep the text */
    }
    return { status: res.status(), body, headers: res.headers(), text };
  }

  get = <T = any>(path: string, opts?: CallOptions) => this.call<T>('GET', path, opts);
  post = <T = any>(path: string, body?: unknown, opts?: CallOptions) => this.call<T>('POST', path, { ...opts, body });
  put = <T = any>(path: string, body?: unknown, opts?: CallOptions) => this.call<T>('PUT', path, { ...opts, body });
  patch = <T = any>(path: string, body?: unknown, opts?: CallOptions) => this.call<T>('PATCH', path, { ...opts, body });
  delete = <T = any>(path: string, opts?: CallOptions) => this.call<T>('DELETE', path, opts);

  async dispose() {
    await this.ctx.dispose();
  }
}
