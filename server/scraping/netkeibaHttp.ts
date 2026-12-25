/**
 * netkeiba系サイトへのHTTP取得。失敗理由（HTTPステータス / タイムアウト / 空レスポンス）を
 * そのままログに残し、呼び出し側がデモデータへ落ちずに「取得失敗」を判別できるようにする。
 */

export type ScrapeFailureKind = "http_error" | "network_error" | "empty_body" | "parse_error";

export class ScrapeError extends Error {
  readonly kind: ScrapeFailureKind;
  readonly url: string;
  readonly status: number | null;
  readonly retryAfterMs: number | null;

  constructor(kind: ScrapeFailureKind, url: string, message: string, status: number | null = null, retryAfterMs: number | null = null) {
    super(message);
    this.name = "ScrapeError";
    this.kind = kind;
    this.url = url;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

/** 取得元がアクセスを制限しているときのHTTPステータスか。 */
export function isBlockStatus(status: number | null): boolean {
  return status === 403 || status === 429 || status === 503;
}

/** Retry-After は秒数またはHTTP日付で返る。 */
export function parseRetryAfterMs(value: string | null, now = Date.now()): number | null {
  if (!value) return null;
  const seconds = Number(value);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - now;
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

const MIN_REQUEST_GAP_MS = Number(process.env.SCRAPE_MIN_GAP_MS ?? "1000");
const BLOCK_PAUSE_MS = 6 * 60 * 1000;
const MAX_BLOCK_PAUSE_MS = 60 * 60 * 1000;

let nextRequestAt = 0;
let blockedUntil = 0;
let blockedStatus: number | null = null;
let consecutiveBlocks = 0;

export function resetRequestGate() {
  nextRequestAt = 0;
  blockedUntil = 0;
  blockedStatus = null;
  consecutiveBlocks = 0;
}

function assertNotBlocked(url: string) {
  const remaining = blockedUntil - Date.now();
  if (remaining > 0) {
    throw new ScrapeError("http_error", url, `取得元の制限(HTTP ${blockedStatus})により休止中です`, blockedStatus, remaining);
  }
}

/** 出馬表・オッズ・結果の取得が重なっても、全体で一定間隔を空けて1件ずつ送る。 */
async function waitForRequestSlot(url: string) {
  assertNotBlocked(url);
  const now = Date.now();
  const slot = Math.max(now, nextRequestAt);
  nextRequestAt = slot + MIN_REQUEST_GAP_MS;
  if (slot > now) await new Promise((resolve) => setTimeout(resolve, slot - now));
  assertNotBlocked(url);
}

function pauseAfterBlock(status: number, retryAfterMs: number | null) {
  consecutiveBlocks += 1;
  const backoff = Math.min(BLOCK_PAUSE_MS * 2 ** (consecutiveBlocks - 1), MAX_BLOCK_PAUSE_MS);
  blockedStatus = status;
  blockedUntil = Date.now() + Math.max(backoff, retryAfterMs ?? 0);
}

export async function fetchHtml(url: string, options: { referer?: string; timeoutMs?: number } = {}): Promise<string> {
  const headers: Record<string, string> = {
    "User-Agent": USER_AGENT,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "ja,en-US;q=0.7,en;q=0.3",
  };
  if (options.referer) headers.Referer = options.referer;

  await waitForRequestSlot(url);
  let response: Response;
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(options.timeoutMs ?? 20000) });
  } catch (error) {
    throw new ScrapeError("network_error", url, `ネットワークエラー: ${String(error)}`);
  }

  if (!response.ok) {
    const retryAfterMs = parseRetryAfterMs(response.headers.get("retry-after"));
    if (isBlockStatus(response.status)) pauseAfterBlock(response.status, retryAfterMs);
    throw new ScrapeError("http_error", url, `HTTP ${response.status} ${response.statusText}`, response.status, retryAfterMs);
  }
  consecutiveBlocks = 0;

  const body = await response.text();
  if (body.trim() === "") {
    throw new ScrapeError("empty_body", url, "レスポンス本文が空でした", response.status);
  }
  return body;
}

export function describeScrapeError(error: unknown): string {
  if (error instanceof ScrapeError) {
    return `[${error.kind}${error.status === null ? "" : ` status=${error.status}`}] ${error.url} :: ${error.message}`;
  }
  return String(error);
}
