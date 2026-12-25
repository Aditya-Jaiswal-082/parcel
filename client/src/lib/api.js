// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// The session lives in an HttpOnly cookie that this code can't read. The browser sends it for us.
export class ApiError extends Error {
  constructor(status, data) {
    super(data?.error || 'Something went wrong. Try again.');
    this.status = status;
    this.fields = data?.fields || {};
    this.data = data;
  }
}

const ASLEEP = import.meta.env.DEV
  ? 'The local server is not running. In the server folder, run: npm run dev'
  : 'The server is waking up. Try again in a minute.';

async function call(method, path, body, type = 'application/json') {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'ParcelSwift',
        ...(body !== undefined && { 'Content-Type': type }),
      },
      body: body === undefined || body instanceof Blob ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, { error: "Can't reach the server. Check your connection and try again." });
  }
  // Our server always answers in JSON. Anything else is the host's own page, shown while the server
  // wakes up or restarts, even when it says 200.
  if (!res.headers.get('content-type')?.includes('application/json')) {
    throw new ApiError(503, { error: ASLEEP, waking: true });
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('session-ended'));
    throw new ApiError(res.status, data);
  }
  return data;
}

export const api = {
  get: (path) => call('GET', path),
  post: (path, body = {}) => call('POST', path, body),
  patch: (path, body = {}) => call('PATCH', path, body),
  photo: (deliveryId, kind, blob) => call('POST', `/photos/${deliveryId}/${kind}`, blob, 'image/jpeg'),
  delete: (path) => call('DELETE', path),
};
