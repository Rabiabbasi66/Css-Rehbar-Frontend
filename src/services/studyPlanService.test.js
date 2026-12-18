import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './apiClient';

vi.mock('./authService', () => ({
  getAuthToken: vi.fn(async () => 'test-id-token'),
}));

import {
  getLevelTestQuestions,
  getStudyPlan,
  getTodayTaskSummary,
  saveSubjectSelection,
  skipLevelTest,
  submitLevelTest,
  toggleTodayTask,
  updateTargetExamDate,
} from './studyPlanService';

function makeResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === undefined ? '' : JSON.stringify(payload)),
  };
}

const PLAN = {
  selectedOptionalIds: [],
  onboardingStep: 'subjects',
  levelTestResult: null,
  targetExamDate: '2027-02-15',
  todayTaskDone: false,
  streakDays: 0,
  completedUnits: 0,
  totalPlannedUnits: 12,
  nextTestTitle: 'Compulsory Baseline Diagnostic (20 MCQs)',
};

let fetchMock;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('studyPlanService backend connection', () => {
  it('loads the study plan with the auth token', async () => {
    fetchMock.mockResolvedValue(makeResponse(200, PLAN));
    await expect(getStudyPlan()).resolves.toEqual({ data: PLAN });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8000/api/study-plan',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: 'Bearer test-id-token' }),
      })
    );
  });

  it('saves optional subjects through the backend and surfaces validation errors', async () => {
    const ids = ['international-relations', 'physics', 'public-administration', 'constitutional-law'];
    const updated = { ...PLAN, selectedOptionalIds: ids, onboardingStep: 'level-test' };
    fetchMock.mockResolvedValue(makeResponse(200, updated));

    await expect(saveSubjectSelection(ids)).resolves.toEqual({ data: updated });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8000/api/study-plan/subjects',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ selectedOptionalIds: ids }),
      })
    );

    fetchMock.mockResolvedValueOnce(
      makeResponse(422, {
        error: {
          code: 'INVALID_SUBJECT_SELECTION',
          message: 'Optional subjects must total exactly 600 marks (currently 400).',
          details: { errors: ['Optional subjects must total exactly 600 marks (currently 400).'] },
        },
      })
    );
    await expect(saveSubjectSelection(['international-relations', 'physics'])).rejects.toMatchObject({
      name: 'ApiError',
      status: 422,
      code: 'INVALID_SUBJECT_SELECTION',
      message: 'Optional subjects must total exactly 600 marks (currently 400).',
    });
  });

  it('loads level test questions without answers and submits answers to the server', async () => {
    const questions = [
      { id: 'lt-1', area: 'English Precis', prompt: 'Pick one', options: ['A', 'B', 'C'] },
    ];
    fetchMock.mockResolvedValueOnce(makeResponse(200, { questions }));
    await expect(getLevelTestQuestions()).resolves.toEqual({ data: questions });

    const scored = {
      ...PLAN,
      onboardingStep: 'dashboard',
      levelTestResult: { skipped: false, score: 1, total: 4, level: 'Needs Core Review' },
    };
    fetchMock.mockResolvedValueOnce(makeResponse(200, scored));
    await expect(submitLevelTest({ 'lt-1': 1 })).resolves.toEqual({ data: scored });
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://localhost:8000/api/study-plan/level-test',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ skipped: false, answers: { 'lt-1': 1 } }),
      })
    );

    const skipped = {
      ...PLAN,
      onboardingStep: 'dashboard',
      levelTestResult: { skipped: true, level: 'Not assessed yet' },
    };
    fetchMock.mockResolvedValueOnce(makeResponse(200, skipped));
    await expect(skipLevelTest()).resolves.toEqual({ data: skipped });
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://localhost:8000/api/study-plan/level-test',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ skipped: true, answers: {} }),
      })
    );
  });

  it('updates daily task and target exam date through PATCH endpoints', async () => {
    const donePlan = { ...PLAN, todayTaskDone: true, streakDays: 1, completedUnits: 1 };
    fetchMock.mockResolvedValueOnce(makeResponse(200, donePlan));
    await expect(toggleTodayTask(true)).resolves.toEqual({ data: donePlan });
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://localhost:8000/api/study-plan/daily-task',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ done: true }) })
    );

    const datedPlan = { ...PLAN, targetExamDate: '2028-03-01' };
    fetchMock.mockResolvedValueOnce(makeResponse(200, datedPlan));
    await expect(updateTargetExamDate('2028-03-01')).resolves.toEqual({ data: datedPlan });
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://localhost:8000/api/study-plan/target-exam-date',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ targetExamDate: '2028-03-01' }),
      })
    );
  });

  it('turns network failures into clear ApiError messages', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(getStudyPlan()).rejects.toBeInstanceOf(ApiError);
    await expect(getStudyPlan()).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });

  it('builds the today task summary from selected optional subjects', () => {
    expect(getTodayTaskSummary([])).toMatch(/outline 1 Pakistan Affairs past question/);
    expect(getTodayTaskSummary(['international-relations'])).toMatch(
      /International Relations \(200 marks\)/
    );
  });
});
