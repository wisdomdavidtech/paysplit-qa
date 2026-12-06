import { randomBytes } from 'node:crypto';
import { config } from './config';

/**
 * Disposable inbox on mail.tm (free public API, no personal data).
 * Used to receive PaySplit's email-verification and password-reset codes so that
 * onboarding can be automated end to end.
 */
export class Mailbox {
  private constructor(
    public readonly address: string,
    private readonly token: string,
  ) {}

  static async create(prefix = 'paysplitqa'): Promise<Mailbox> {
    const domains = await mailFetch('/domains');
    const domain: string = domains['hydra:member'].find((d: any) => d.isActive)?.domain;
    if (!domain) throw new Error('mail.tm returned no active domain');

    const local = `${prefix}${Date.now().toString(36)}${randomBytes(3).toString('hex')}`;
    const address = `${local}@${domain}`;
    const password = randomBytes(12).toString('hex');

    await mailFetch('/accounts', { method: 'POST', body: { address, password } });
    const { token } = await mailFetch('/token', { method: 'POST', body: { address, password } });
    return new Mailbox(address, token);
  }

  async messages(): Promise<any[]> {
    const res = await mailFetch('/messages', { token: this.token });
    return res['hydra:member'] ?? [];
  }

  async messageText(id: string): Promise<string> {
    const msg = await mailFetch(`/messages/${id}`, { token: this.token });
    const html = Array.isArray(msg.html) ? msg.html.join('\n') : (msg.html ?? '');
    return `${msg.subject ?? ''}\n${msg.text ?? ''}\n${html}`;
  }

  /**
   * Polls until a message arrives whose subject/text matches `match`, then returns
   * the first 6-digit code in it. `ignoreIds` lets callers skip codes they already used
   * (e.g. when testing "resend code").
   */
  async waitForCode(
    opts: { match?: RegExp; timeoutMs?: number; ignoreIds?: Set<string> } = {},
  ): Promise<{ code: string; messageId: string; subject: string }> {
    const { match, timeoutMs = 120_000, ignoreIds = new Set() } = opts;
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      for (const m of await this.messages()) {
        if (ignoreIds.has(m.id)) continue;
        const text = await this.messageText(m.id);
        if (match && !match.test(text)) continue;
        const code = text.match(/\b(\d{6})\b/)?.[1];
        if (code) return { code, messageId: m.id, subject: m.subject };
      }
      await sleep(2_000);
    }
    throw new Error(`No email with a 6-digit code reached ${this.address} within ${timeoutMs}ms`);
  }
}

async function mailFetch(
  path: string,
  opts: { method?: string; body?: unknown; token?: string } = {},
  attempt = 1,
): Promise<any> {
  let res: Response;
  try {
    res = await fetch(`${config.mailApiBaseUrl}${path}`, {
      method: opts.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  } catch (err) {
    // Network blip / timeout talking to the mail provider: back off and retry.
    // (Creating an inbox twice is harmless: each attempt uses a new random address.)
    if (attempt < 6) {
      await sleep(2_000 * attempt);
      return mailFetch(path, opts, attempt + 1);
    }
    throw err;
  }
  // mail.tm rate-limits at ~8 req/s; back off politely instead of failing the test.
  if ((res.status === 429 || res.status >= 500) && attempt < 6) {
    await sleep(1_000 * attempt);
    return mailFetch(path, opts, attempt + 1);
  }
  if (!res.ok) throw new Error(`mail.tm ${opts.method ?? 'GET'} ${path} -> ${res.status} ${await res.text()}`);
  return res.status === 204 ? {} : res.json();
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
