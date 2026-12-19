/**
 * Transport layer for CSS Rehbar frontend.
 * `apiRequest` talks to the FastAPI backend; `simulateRequest` remains for
 * study services that are still sample-backed.
 */

const DEFAULT_DELAY_MS = 260;
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(
  /\/+$/,
  ''
);

export function toApiUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'REQUEST_FAILED', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function parseResponse(response) {
  let payload = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const apiError = payload?.error;
    throw new ApiError(apiError?.message || 'The request could not be completed. Please try again.', {
      status: response.status,
      code: apiError?.code || 'REQUEST_FAILED',
      details: apiError?.details || null,
    });
  }

  return payload;
}

function networkError() {
  return new ApiError(
    'Could not reach the server. Check your internet connection and make sure the backend is running, then try again.',
    { code: 'NETWORK_ERROR' }
  );
}

export async function apiRequest(path, { method = 'GET', body, token, signal, keepalive } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const fetchOptions = {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  };
  if (keepalive) fetchOptions.keepalive = true;

  let response;
  try {
    response = await fetch(toApiUrl(path), fetchOptions);
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw networkError();
  }

  return parseResponse(response);
}

export async function apiUpload(path, { formData, token, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(toApiUrl(path), {
      method: 'POST',
      headers,
      body: formData,
      signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw networkError();
  }

  return parseResponse(response);
}

export async function apiBlob(path, { token, signal } = {}) {
  const headers = { Accept: 'application/pdf,application/octet-stream' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(toApiUrl(path), { method: 'GET', headers, signal });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw networkError();
  }

  if (!response.ok) {
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    const apiError = payload?.error;
    throw new ApiError(apiError?.message || 'The file could not be downloaded.', {
      status: response.status,
      code: apiError?.code || 'REQUEST_FAILED',
      details: apiError?.details || null,
    });
  }

  return response.blob();
}

export async function simulateRequest(
  resolver,
  { delayMs = DEFAULT_DELAY_MS, simulateError = false, errorMessage = 'Unable to load sample data.' } = {}
) {
  await new Promise((resolve) => setTimeout(resolve, delayMs));

  if (simulateError) {
    throw new Error(errorMessage);
  }

  const data = typeof resolver === 'function' ? resolver() : resolver;
  return {
    data,
    isSample: true,
    fetchedAt: new Date().toISOString(),
  };
}
