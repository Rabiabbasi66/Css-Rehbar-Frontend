import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './apiClient';

vi.mock('./authService', () => ({
  ROLES: { STUDENT: 'student', ADMIN: 'admin' },
  getCurrentSessionUser: () => null,
  getAuthToken: vi.fn(async () => 'test-id-token'),
}));

import {
  getBookmarks,
  getCurriculum,
  getMistakes,
  recordMistake,
  removeMistake,
  toggleBookmark,
} from './studyLibraryService';
import { CURRICULUM_FIXTURE } from '../test/curriculumFixture';

function makeResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === undefined ? '' : JSON.stringify(payload)),
  };
}

const MISTAKE = {
  questionId: 'pa-q1',
  sourceLabel: 'Pakistan Affairs • Lesson 1',
  prompt: 'Which document introduced a bicameral legislature?',
  chosenOption: '1956 Constitution',
  correctOption: '1973 Constitution',
  explanation: 'The 1973 Constitution created the Senate.',
};

const BOOKMARK = {
  id: 'pa-lesson-1',
  type: 'Lesson',
  title: 'From Objectives Resolution to the 1973 Constitution',
  subtitle: 'Pakistan Affairs • Constitutional Evolution',
};

const SAVED_BOOKMARK = {
  id: 'pa-lesson-1',
  itemId: 'pa-lesson-1',
  type: 'Lesson',
  title: BOOKMARK.title,
  subtitle: BOOKMARK.subtitle,
  savedAt: '2026-12-18T10:00:00Z',
};

const SAVED_MISTAKE = {
  id: 'mistake-hash-id',
  ...MISTAKE,
  recordedAt: '2026-12-18T10:00:00Z',
};

let fetchMock;

beforeEach(() => {
  localStorage.clear();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('studyLibraryService backend connection', () => {
  it('loads curriculum from the backend with the auth token', async () => {
    fetchMock.mockResolvedValue(makeResponse(200, { subjects: CURRICULUM_FIXTURE }));
    const result = await getCurriculum();
    expect(result.data.map((subject) => subject.id)).toEqual([
      'pakistan-affairs',
      'english-precis',
      'general-science-ability',
    ]);
    expect(result.data[0].topics[0].lessons[0].quiz[0].id).toBe('pa-q1');
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8000/api/curriculum',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: 'Bearer test-id-token' }),
      })
    );
  });

  it('loads mistakes, records mistakes with questionId, and removes by id', async () => {
    fetchMock.mockResolvedValueOnce(makeResponse(200, { mistakes: [] }));
    await expect(getMistakes()).resolves.toEqual({ data: [] });

    fetchMock.mockResolvedValueOnce(makeResponse(200, { mistakes: [SAVED_MISTAKE] }));
    await expect(recordMistake(MISTAKE)).resolves.toEqual({ data: [SAVED_MISTAKE] });
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://localhost:8000/api/mistakes',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(MISTAKE),
      })
    );

    fetchMock.mockResolvedValueOnce(makeResponse(200, { mistakes: [] }));
    await expect(removeMistake(SAVED_MISTAKE.id)).resolves.toEqual({ data: [] });
    expect(fetchMock).toHaveBeenLastCalledWith(
      `http://localhost:8000/api/mistakes/${encodeURIComponent(SAVED_MISTAKE.id)}`,
      expect.objectContaining({ method: 'DELETE' })
    );
  });

  it('loads and toggles bookmarks using itemId', async () => {
    fetchMock.mockResolvedValueOnce(makeResponse(200, { bookmarks: [] }));
    await expect(getBookmarks()).resolves.toEqual({ data: [] });

    fetchMock.mockResolvedValueOnce(
      makeResponse(200, { bookmarked: true, bookmarks: [SAVED_BOOKMARK] })
    );
    await expect(toggleBookmark(BOOKMARK)).resolves.toEqual({ data: [SAVED_BOOKMARK] });
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://localhost:8000/api/bookmarks',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          itemId: 'pa-lesson-1',
          type: 'Lesson',
          title: BOOKMARK.title,
          subtitle: BOOKMARK.subtitle,
        }),
      })
    );

    // Removing from the notebook passes the saved bookmark object back in.
    fetchMock.mockResolvedValueOnce(
      makeResponse(200, { bookmarked: false, bookmarks: [] })
    );
    await expect(toggleBookmark(SAVED_BOOKMARK)).resolves.toEqual({ data: [] });
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://localhost:8000/api/bookmarks',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          itemId: 'pa-lesson-1',
          type: 'Lesson',
          title: SAVED_BOOKMARK.title,
          subtitle: SAVED_BOOKMARK.subtitle,
        }),
      })
    );
  });

  it('surfaces backend errors from notebook endpoints', async () => {
    fetchMock.mockResolvedValue(
      makeResponse(404, {
        error: {
          code: 'MISTAKE_NOT_FOUND',
          message: 'That mistake entry could not be found.',
        },
      })
    );
    await expect(removeMistake('missing')).rejects.toBeInstanceOf(ApiError);
    await expect(removeMistake('missing')).rejects.toMatchObject({
      status: 404,
      code: 'MISTAKE_NOT_FOUND',
      message: 'That mistake entry could not be found.',
    });
  });
});
