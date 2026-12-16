export class ApiError extends Error {
  status: number;
  errors?: unknown;

  constructor(message: string, status: number, errors?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

let csrfToken = '';
let onUnauthorizedCallback: ((message: string) => void) | null = null;
let onActivityCallback: (() => void) | null = null;

export function setCsrfToken(token: string) {
  csrfToken = token;
}

export function getCsrfToken(): string {
  return csrfToken;
}

export function registerUnauthorizedHandler(cb: (message: string) => void) {
  onUnauthorizedCallback = cb;
}

export function registerActivityHandler(cb: () => void) {
  onActivityCallback = cb;
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuthRedirect?: boolean;
}

async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (!isFormData && options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (isMutation && csrfToken) {
    headers['X-CSRF-Token'] = csrfToken;
  }

  const url = endpoint.startsWith('/api') ? endpoint : `/api${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const res = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: 'include',
    body: isFormData
      ? (options.body as FormData)
      : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  });

  const contentType = res.headers.get('content-type') || '';
  const json = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const msg = json?.message || `Permintaan gagal (${res.status})`;
    if (res.status === 401 && !options.skipAuthRedirect && onUnauthorizedCallback) {
      onUnauthorizedCallback(msg);
    }
    throw new ApiError(msg, res.status, json?.errors);
  }

  // Setiap request sukses memperbarui aktivitas idle timer
  if (onActivityCallback && endpoint !== '/auth/session' && endpoint !== '/auth/logout') {
    onActivityCallback();
  }

  if (json?.data?.csrf_token) {
    csrfToken = json.data.csrf_token;
  }

  return (json?.data ?? json) as T;
}

export const api = {
  get: <T>(endpoint: string, opts?: RequestOptions) =>
    request<T>(endpoint, { ...opts, method: 'GET' }),

  post: <T>(endpoint: string, body?: unknown, opts?: RequestOptions) =>
    request<T>(endpoint, { ...opts, method: 'POST', body }),

  put: <T>(endpoint: string, body?: unknown, opts?: RequestOptions) =>
    request<T>(endpoint, { ...opts, method: 'PUT', body }),

  delete: <T>(endpoint: string, opts?: RequestOptions) =>
    request<T>(endpoint, { ...opts, method: 'DELETE' }),
};
