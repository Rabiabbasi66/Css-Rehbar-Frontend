/**
 * Transport layer for CSS Rehbar frontend.
 * `apiRequest` talks to the FastAPI backend; `simulateRequest` remains for
 * study services that are still sample-backed.
 */

const DEFAULT_DELAY_MS = 260;
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(
  /\/+$/,
  ''
);

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'REQUEST_FAILED', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest(path, { method = 'GET', body, token, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError(
      'Could not reach the server. Check your internet connection and make sure the backend is running, then try again.',
      { code: 'NETWORK_ERROR' }
    );
  }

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
