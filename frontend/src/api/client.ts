import { getApiUrl } from '@/lib/apiUrl';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * React Native's Android HTTP client has no connect or read timeout (OkHttpClientProvider sets both to 0),
 * so a request that stalls on a flaky network never settles and its screen spins forever ("Spend Guard:
 * checking…"). Every call gets a deadline. A GET is safe to repeat, so it gets one retry; a POST (creating
 * a payment) is not retried here, because sending it twice could create two payments.
 * A stall is reported as NETWORK, like any unreachable server, so callers' retry rules stay the same.
 */
const GET_TIMEOUT_MS = 12_000;
const POST_TIMEOUT_MS = 30_000;
const GET_ATTEMPTS = 2;

async function fetchWithDeadline(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch {
    throw new ApiError(0, 'NETWORK', controller.signal.aborted ? 'SolUPI took too long to answer' : 'Could not reach SolUPI');
  } finally {
    clearTimeout(timer);
  }
}

/** JSON over fetch with the backend's `{ error: { code, message } }` shape. Network failures and stalls → code NETWORK. */
export async function api<T>(method: 'GET' | 'POST', path: string, body?: unknown, headers?: Record<string, string>): Promise<T> {
  const url = `${getApiUrl()}/api${path}`;
  const init: RequestInit = {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
  const attempts = method === 'GET' ? GET_ATTEMPTS : 1;
  const timeoutMs = method === 'GET' ? GET_TIMEOUT_MS : POST_TIMEOUT_MS;
  let res: Response | undefined;
  for (let attempt = 1; !res; attempt++) {
    try {
      res = await fetchWithDeadline(url, init, timeoutMs);
    } catch (err) {
      if (attempt >= attempts) throw err;
    }
  }
  if (res.status === 204) return undefined as T;
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, json?.error?.code ?? 'HTTP', json?.error?.message ?? `HTTP ${res.status}`);
  return json as T;
}
