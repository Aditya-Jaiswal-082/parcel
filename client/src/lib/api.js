// The session lives in an HttpOnly cookie that this code can't read. The browser sends it for us.
export class ApiError extends Error {
  constructor(status, data) {
    super(data?.error || 'Something went wrong. Try again.');
    this.status = status;
    this.fields = data?.fields || {};
    this.data = data;
  }
}

async function call(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'ParcelSwift',
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, { error: "Can't reach the server. Check your connection and try again." });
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
  delete: (path) => call('DELETE', path),
};
