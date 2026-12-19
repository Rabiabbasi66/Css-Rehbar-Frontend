import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./authService', () => ({
  getAuthToken: vi.fn(async () => 'test-id-token'),
}));

import {
  autosaveTestAttempt,
  clockSkewFromServer,
  computeRemainingSeconds,
  formatTimer,
  getTestAttempt,
  getTestHistory,
  getTestsOverview,
  setDevLockOverride,
  startTestAttempt,
  submitTestAttempt,
} from './testService';

function makeResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === undefined ? '' : JSON.stringify(payload)),
  };
}

const ACTIVE_ATTEMPT = {
  id: 'att-1',
  examType: 'mpt',
  status: 'in_progress',
  startedAt: '2026-12-19T10:00:00Z',
  expiresAt: '2026-12-19T13:20:00Z',
  serverTime: '2026-12-19T10:00:00Z',
  durationMinutes: 200,
  lastSavedAt: '2026-12-19T10:00:00Z',
  answers: {},
  flaggedIds: [],
  currentIndex: 0,
  rules: { id: 'mpt-200', sections: [] },
  meta: {},
  questions: [{ id: 'q-1', number: 1, prompt: 'Q?', options: ['A', 'B', 'C', 'D'] }],
};

let fetchMock;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('server clock helpers', () => {
  it('computes clock skew from the server timestamp', () => {
    const received = Date.parse('2026-12-19T10:00:05Z');
    expect(clockSkewFromServer('2026-12-19T10:00:10Z', received)).toBe(5000);
    expect(clockSkewFromServer('not-a-date', received)).toBe(0);
  });

  it('computes remaining seconds using the server clock and clamps at zero', () => {
    const now = Date.parse('2026-12-19T10:00:00Z');
    const expires = '2026-12-19T13:20:00Z';
    expect(computeRemainingSeconds(expires, 0, now)).toBe(12000);
    expect(computeRemainingSeconds(expires, 60000, now)).toBe(11940);
    expect(computeRemainingSeconds('2026-12-19T09:00:00Z', 0, now)).toBe(0);
    expect(computeRemainingSeconds('invalid', 0, now)).toBe(0);
  });

  it('formats timer values as HH:MM:SS', () => {
    expect(formatTimer(12000)).toBe('03:20:00');
    expect(formatTimer(65)).toBe('00:01:05');
    expect(formatTimer(-5)).toBe('00:00:00');
    expect(formatTimer(undefined)).toBe('00:00:00');
  });
});

describe('testService backend calls', () => {
  it('loads the server overview with the auth token', async () => {
    const overview = { serverTime: '2026-12-19T10:00:00Z', config: {}, eligibility: {} };
    fetchMock.mockResolvedValue(makeResponse(200, overview));
    await expect(getTestsOverview()).resolves.toEqual({ data: overview });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8000/api/tests/overview',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: 'Bearer test-id-token' }),
      })
    );
  });

  it('saves the personal-mode developer lock override on the server', async () => {
    const overview = { eligibility: { devOverride: 'force-unlocked' } };
    fetchMock.mockResolvedValue(makeResponse(200, overview));
    await expect(setDevLockOverride('force-unlocked')).resolves.toEqual({ data: overview });
    const [, options] = fetchMock.mock.calls[0];
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8000/api/tests/dev-override');
    expect(options.method).toBe('PUT');
    expect(JSON.parse(options.body)).toEqual({ mode: 'force-unlocked' });

    fetchMock.mockResolvedValueOnce(
      makeResponse(403, {
        error: {
          code: 'DEV_OVERRIDE_DISABLED',
          message: 'Developer lock override is only available in personal mode.',
        },
      })
    );
    await expect(setDevLockOverride('auto')).rejects.toMatchObject({
      status: 403,
      code: 'DEV_OVERRIDE_DISABLED',
    });
  });

  it('starts or resumes an attempt through the server', async () => {
    fetchMock.mockResolvedValue(makeResponse(201, { attempt: ACTIVE_ATTEMPT, resumed: false }));
    const res = await startTestAttempt('mpt');
    expect(res.data.attempt.id).toBe('att-1');
    expect(res.data.resumed).toBe(false);
    const [, options] = fetchMock.mock.calls[0];
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8000/api/tests/attempts');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ examType: 'mpt' });

    fetchMock.mockResolvedValueOnce(
      makeResponse(201, { attempt: { ...ACTIVE_ATTEMPT, examType: 'grand' }, resumed: true })
    );
    const resumed = await startTestAttempt('grand');
    expect(resumed.data.resumed).toBe(true);
  });

  it('surfaces clear shortage errors from the server', async () => {
    fetchMock.mockResolvedValue(
      makeResponse(409, {
        error: {
          code: 'INSUFFICIENT_APPROVED_QUESTIONS',
          message:
            'Not enough approved questions to build the MPT. General Abilities needs 60 approved MCQs but only 0 available. Questions are never repeated to fill a paper.',
          details: {
            examType: 'mpt',
            shortages: [
              {
                sectionId: 'general-abilities',
                sectionName: 'General Abilities',
                required: 60,
                available: 0,
              },
            ],
          },
        },
      })
    );
    await expect(startTestAttempt('mpt')).rejects.toMatchObject({
      status: 409,
      code: 'INSUFFICIENT_APPROVED_QUESTIONS',
      details: {
        shortages: [
          {
            sectionId: 'general-abilities',
            sectionName: 'General Abilities',
            required: 60,
            available: 0,
          },
        ],
      },
    });
  });

  it('fetches an attempt by encoded id', async () => {
    fetchMock.mockResolvedValue(makeResponse(200, { attempt: ACTIVE_ATTEMPT }));
    await expect(getTestAttempt('att/1')).resolves.toEqual({ data: { attempt: ACTIVE_ATTEMPT } });
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8000/api/tests/attempts/att%2F1');
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
  });

  it('autosaves progress on the server and supports keepalive flushing', async () => {
    fetchMock.mockResolvedValue(
      makeResponse(200, { attempt: { ...ACTIVE_ATTEMPT, answers: { 'q-1': 2 }, currentIndex: 3 } })
    );
    const progress = { answers: { 'q-1': 2 }, flaggedIds: ['q-1'], currentIndex: 3 };
    await expect(autosaveTestAttempt('att-1', progress)).resolves.toHaveProperty(
      'data.attempt.answers',
      { 'q-1': 2 }
    );
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:8000/api/tests/attempts/att-1');
    expect(options.method).toBe('PATCH');
    expect(JSON.parse(options.body)).toEqual(progress);
    expect(options.keepalive).toBeUndefined();

    fetchMock.mockResolvedValueOnce(makeResponse(200, { attempt: ACTIVE_ATTEMPT }));
    await autosaveTestAttempt('att-1', { answers: { 'q-1': 0 } }, { keepalive: true });
    const [, keepaliveOptions] = fetchMock.mock.calls[1];
    expect(JSON.parse(keepaliveOptions.body)).toEqual({ answers: { 'q-1': 0 } });
    expect(keepaliveOptions.keepalive).toBe(true);
  });

  it('submits final progress to the submit endpoint with or without a body', async () => {
    const submitted = { id: 'att-1', status: 'submitted', result: { totalScore: 66 } };
    fetchMock.mockResolvedValue(makeResponse(200, { attempt: submitted }));
    const progress = { answers: { 'q-1': 1 }, flaggedIds: [], currentIndex: 0 };
    await expect(submitTestAttempt('att-1', progress)).resolves.toEqual({
      data: { attempt: submitted },
    });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:8000/api/tests/attempts/att-1/submit');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual(progress);

    fetchMock.mockResolvedValueOnce(makeResponse(200, { attempt: submitted }));
    await submitTestAttempt('att-1');
    const [, noBodyOptions] = fetchMock.mock.calls[1];
    expect(noBodyOptions.body).toBeUndefined();
    expect(noBodyOptions.headers['Content-Type']).toBeUndefined();
  });

  it('loads saved test history from the server', async () => {
    const history = { attempts: [{ id: 'att-1', status: 'submitted', result: {} }] };
    fetchMock.mockResolvedValue(makeResponse(200, history));
    await expect(getTestHistory()).resolves.toEqual({ data: history });
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8000/api/tests/history');
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
  });
});
