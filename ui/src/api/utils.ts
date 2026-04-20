import cookie from 'react-cookies';

export class ApiError extends Error {
  debug?: Record<string, unknown>;
  status: number;

  constructor(message: string, status: number, debug?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.debug = debug;
  }
}

async function handleResponse(res: Response) {
  if (!res.ok) {
    // Try to extract a clean message from a JSON error body; fall back to
    // a generic status string — never expose raw HTML/tracebacks to the UI.
    let message: string | null = null;
    let debug: Record<string, unknown> | undefined;
    try {
      const json = await res.json();
      message = json?.detail ?? json?.error ?? json?.message ?? null;
      debug = json?.debug ?? undefined;
    } catch {
      message = null;
    }
    throw new ApiError(message ?? `Request failed (${res.status})`, res.status, debug);
  }
  if (res.status === 204) return null;
  return res.json();
}

export function get(endpoint) {
  return fetch(endpoint, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  }).then(handleResponse);
}

export function post(endpoint, body) {
  const csrfToken = cookie.load('csrftoken');
  return fetch(endpoint, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-CSRFToken': csrfToken,
    },
    body: JSON.stringify(body),
  }).then(handleResponse);
}

export function patch(endpoint, body) {
  const csrfToken = cookie.load('csrftoken');
  return fetch(endpoint, {
    method: 'PATCH',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-CSRFToken': csrfToken,
    },
    body: JSON.stringify(body),
  }).then(handleResponse);
}

export function del(endpoint) {
  const csrfToken = cookie.load('csrftoken');
  return fetch(endpoint, {
    method: 'DELETE',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'X-CSRFToken': csrfToken,
    },
  }).then(handleResponse);
}
