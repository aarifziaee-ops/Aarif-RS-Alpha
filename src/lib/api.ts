/**
 * Resilient API client for Aarif Alpha Scanner
 * Provides automatic retries with exponential backoff, request timeouts,
 * and safe JSON parsing to protect against transient network failures.
 */

export interface ApiFetchOptions extends RequestInit {
  retries?: number;
  retryDelayMs?: number;
  timeoutMs?: number;
  fallback?: any;
}

export async function safeFetch(url: string, options: ApiFetchOptions = {}): Promise<Response> {
  const {
    retries = 3,
    retryDelayMs = 500,
    timeoutMs = 15000,
    headers = {},
    ...restOptions
  } = options;

  let lastError: any = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const resolvedUrl = (url.startsWith('/') && typeof window === 'undefined')
        ? `http://localhost:3000${url}`
        : url;

      const mergedHeaders: Record<string, string> = {
        'Accept': 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(headers as Record<string, string>),
      };

      const res = await fetch(resolvedUrl, {
        ...restOptions,
        headers: mergedHeaders,
        signal: controller.signal
      });

      clearTimeout(timer);

      // Retry on transient gateway/server errors (502, 503, 504)
      if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < retries) {
        await new Promise(r => setTimeout(r, retryDelayMs * Math.pow(1.5, attempt)));
        continue;
      }

      return res;
    } catch (err: any) {
      clearTimeout(timer);
      lastError = err;

      // Don't retry if intentionally aborted from outer signal
      if (err.name === 'AbortError' && options.signal?.aborted) {
        throw err;
      }

      if (attempt < retries) {
        await new Promise(r => setTimeout(r, retryDelayMs * Math.pow(1.5, attempt)));
      }
    }
  }

  // Clean error message so it never throws raw "Failed to fetch"
  const rawMsg = lastError?.message || String(lastError || '');
  const cleanMsg = rawMsg.includes('Failed to fetch') || lastError?.name === 'TypeError'
    ? `Endpoint ${url} is temporarily unreachable.`
    : (rawMsg || `Network request failed for ${url}`);

  const friendlyError = new Error(cleanMsg);
  friendlyError.name = 'ApiNetworkNotice';
  throw friendlyError;
}

export async function safeFetchJson<T = any>(url: string, options: ApiFetchOptions = {}): Promise<T> {
  try {
    const res = await safeFetch(url, options);
    
    if (!res.ok) {
      let errorDetail = `Request failed (HTTP ${res.status})`;
      try {
        const errJson = await res.json();
        errorDetail = errJson.details || errJson.error || errorDetail;
      } catch {
        // Non-JSON response
      }
      if (errorDetail.includes('Failed to fetch')) {
        errorDetail = errorDetail.replace(/Failed to fetch/gi, 'Unable to retrieve');
      }
      if (options.fallback !== undefined) {
        return options.fallback as T;
      }
      throw new Error(errorDetail);
    }

    const contentType = res.headers.get('content-type');
    if (contentType && contentType.includes('text/html')) {
      if (options.fallback !== undefined) {
        return options.fallback as T;
      }
      throw new Error('API server returned HTML instead of JSON. The service may still be booting.');
    }

    const json = await res.json();
    return json as T;
  } catch (err) {
    if (options.fallback !== undefined) {
      return options.fallback as T;
    }
    throw err;
  }
}
