import { apiRequest } from './apiClient';
import { getAuthToken } from './authService';

/**
 * Server-side exam service.
 * Question selection, timing, autosave, scoring, unlock rules and history all
 * live on the backend. The client only renders public attempt data.
 */

async function authorizedRequest(path, options = {}) {
  const token = await getAuthToken();
  return apiRequest(path, { ...options, token });
}

export async function getTestsOverview() {
  const data = await authorizedRequest('/api/tests/overview');
  return { data };
}

export async function setDevLockOverride(mode) {
  const data = await authorizedRequest('/api/tests/dev-override', {
    method: 'PUT',
    body: { mode },
  });
  return { data };
}

export async function startTestAttempt(examType) {
  const data = await authorizedRequest('/api/tests/attempts', {
    method: 'POST',
    body: { examType },
  });
  return { data };
}

export async function getTestAttempt(attemptId) {
  const data = await authorizedRequest(`/api/tests/attempts/${encodeURIComponent(attemptId)}`);
  return { data };
}

export async function autosaveTestAttempt(attemptId, progress, { keepalive = false } = {}) {
  const body = {};
  if (progress && 'answers' in progress) body.answers = progress.answers;
  if (progress && 'flaggedIds' in progress) body.flaggedIds = progress.flaggedIds;
  if (progress && 'currentIndex' in progress) body.currentIndex = progress.currentIndex;
  const data = await authorizedRequest(`/api/tests/attempts/${encodeURIComponent(attemptId)}`, {
    method: 'PATCH',
    body,
    keepalive,
  });
  return { data };
}

export async function submitTestAttempt(attemptId, progress) {
  const body = progress
    ? {
        answers: progress.answers,
        flaggedIds: progress.flaggedIds,
        currentIndex: progress.currentIndex,
      }
    : undefined;
  const data = await authorizedRequest(
    `/api/tests/attempts/${encodeURIComponent(attemptId)}/submit`,
    {
      method: 'POST',
      body,
    }
  );
  return { data };
}

export async function getTestHistory() {
  const data = await authorizedRequest('/api/tests/history');
  return { data };
}

export function clockSkewFromServer(serverTime, receivedAt = Date.now()) {
  const parsed = Date.parse(serverTime);
  return Number.isFinite(parsed) ? parsed - receivedAt : 0;
}

export function computeRemainingSeconds(expiresAt, clockSkewMs = 0, nowMs = Date.now()) {
  const expires = Date.parse(expiresAt);
  if (!Number.isFinite(expires)) return 0;
  return Math.max(0, Math.ceil((expires - (nowMs + clockSkewMs)) / 1000));
}

export function formatTimer(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((value) => String(value).padStart(2, '0')).join(':');
}
