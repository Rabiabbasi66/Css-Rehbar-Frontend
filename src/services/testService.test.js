import { describe, expect, it } from 'vitest';
import {
  MPT_RULES,
  buildSampleMptQuestions,
  clearExamProgress,
  computeDaysSinceJoined,
  getDevLockOverride,
  getExamEligibility,
  getWeakSubjectIds,
  loadAutosavedExam,
  recordWeakAreas,
  saveExamProgress,
  scoreAttempt,
  setDevLockOverride,
} from './testService';
import { STORAGE_KEYS } from '../config/storageKeys';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-17T12:00:00.000Z');

function daysAgo(days) {
  return new Date(NOW.getTime() - days * DAY_MS).toISOString();
}

describe('computeDaysSinceJoined', () => {
  it('counts whole days since the signup date', () => {
    expect(computeDaysSinceJoined(daysAgo(10), NOW)).toBe(10);
    expect(computeDaysSinceJoined(new Date(NOW.getTime() - (6 * DAY_MS + 23 * 3600 * 1000)).toISOString(), NOW)).toBe(6);
    expect(computeDaysSinceJoined(NOW.toISOString(), NOW)).toBe(0);
  });

  it('never returns negative days and handles invalid dates', () => {
    expect(computeDaysSinceJoined(daysAgo(-3), NOW)).toBe(0);
    expect(computeDaysSinceJoined('not-a-date', NOW)).toBe(0);
    expect(computeDaysSinceJoined(undefined, NOW)).toBe(0);
  });
});

describe('getExamEligibility', () => {
  it('keeps both tests locked before day 7', () => {
    for (const days of [0, 3, 6]) {
      const result = getExamEligibility({ createdAt: daysAgo(days), now: NOW });
      expect(result.daysSinceJoined).toBe(days);
      expect(result.mockTestUnlocked).toBe(false);
      expect(result.grandTestUnlocked).toBe(false);
    }
  });

  it('unlocks the MPT at day 7 but keeps the Grand Test locked', () => {
    const result = getExamEligibility({ createdAt: daysAgo(7), now: NOW });
    expect(result.daysSinceJoined).toBe(7);
    expect(result.mockTestUnlocked).toBe(true);
    expect(result.grandTestUnlocked).toBe(false);
  });

  it('keeps the Grand Test locked at day 89 and unlocks it at day 90', () => {
    const day89 = getExamEligibility({ createdAt: daysAgo(89), now: NOW });
    expect(day89.mockTestUnlocked).toBe(true);
    expect(day89.grandTestUnlocked).toBe(false);

    const day90 = getExamEligibility({ createdAt: daysAgo(90), now: NOW });
    expect(day90.mockTestUnlocked).toBe(true);
    expect(day90.grandTestUnlocked).toBe(true);
  });

  it('computes next unlock dates from the signup date', () => {
    const createdAt = '2026-12-10T08:00:00.000Z';
    const result = getExamEligibility({ createdAt, now: NOW });
    expect(result.nextMockUnlockDate).toBe('2026-12-17T08:00:00.000Z');
    expect(result.grandTestUnlockDate).toBe('2027-03-10T08:00:00.000Z');
  });

  it('supports developer force-unlocked and force-locked overrides', () => {
    const forcedOpen = getExamEligibility({
      createdAt: daysAgo(0),
      now: NOW,
      lockOverride: 'force-unlocked',
    });
    expect(forcedOpen.mockTestUnlocked).toBe(true);
    expect(forcedOpen.grandTestUnlocked).toBe(true);

    const forcedLocked = getExamEligibility({
      createdAt: daysAgo(200),
      now: NOW,
      lockOverride: 'force-locked',
    });
    expect(forcedLocked.mockTestUnlocked).toBe(false);
    expect(forcedLocked.grandTestUnlocked).toBe(false);
  });

  it('honours custom unlock rules', () => {
    const result = getExamEligibility({
      createdAt: daysAgo(5),
      now: NOW,
      unlockRules: { mockTestUnlockDays: 3, grandTestUnlockDays: 5 },
    });
    expect(result.mockTestUnlocked).toBe(true);
    expect(result.grandTestUnlocked).toBe(true);
  });

  it('stores the dev lock override under the renamed CSS Rehbar key', () => {
    expect(getDevLockOverride()).toBe('auto');
    setDevLockOverride('force-unlocked');
    expect(getDevLockOverride()).toBe('force-unlocked');
    expect(localStorage.getItem(STORAGE_KEYS.devLockOverride)).toBe('force-unlocked');
  });
});

describe('scoreAttempt', () => {
  const customRules = {
    totalQuestions: 4,
    marksPerCorrect: 1,
    negativeMarking: 0.25,
    passMark: 2,
    weakAreaThresholdPercent: 50,
    sections: [
      { id: 'a', name: 'Section A', count: 2 },
      { id: 'b', name: 'Section B', count: 2 },
    ],
  };
  const customQuestions = [
    { id: 'q1', sectionId: 'a', correctIndex: 0 },
    { id: 'q2', sectionId: 'a', correctIndex: 1 },
    { id: 'q3', sectionId: 'b', correctIndex: 2 },
    { id: 'q4', sectionId: 'b', correctIndex: 3 },
  ];

  it('scores correct, wrong and unattempted answers with negative marking', () => {
    const result = scoreAttempt(
      customQuestions,
      { q1: 0, q2: 0, q3: 2 },
      customRules
    );
    expect(result.totalAttempted).toBe(3);
    expect(result.totalCorrect).toBe(2);
    expect(result.totalWrong).toBe(1);
    expect(result.totalScore).toBe(1.75);
    expect(result.totalPossible).toBe(4);
    expect(result.passMark).toBe(2);
    expect(result.passed).toBe(false);

    const sectionA = result.sections.find((s) => s.id === 'a');
    expect(sectionA).toMatchObject({
      total: 2,
      attempted: 2,
      correct: 1,
      wrong: 1,
      score: 0.75,
      percent: 38,
    });
    const sectionB = result.sections.find((s) => s.id === 'b');
    expect(sectionB).toMatchObject({
      total: 2,
      attempted: 1,
      correct: 1,
      wrong: 0,
      score: 1,
      percent: 50,
    });

    expect(result.weakAreas.map((w) => w.id)).toEqual(['a']);
  });

  it('never returns a negative total score', () => {
    const result = scoreAttempt(
      [{ id: 'q1', sectionId: 'a', correctIndex: 0 }],
      { q1: 1 },
      {
        totalQuestions: 1,
        marksPerCorrect: 1,
        negativeMarking: 1,
        passMark: 0,
        weakAreaThresholdPercent: 50,
        sections: [{ id: 'a', name: 'Section A', count: 1 }],
      }
    );
    expect(result.totalScore).toBe(0);
    expect(result.totalWrong).toBe(1);
    expect(result.weakAreas.map((w) => w.id)).toEqual(['a']);
  });

  it('scores the full 200-question MPT with the default rules', () => {
    const questions = buildSampleMptQuestions();
    expect(questions).toHaveLength(MPT_RULES.totalQuestions);
    expect(questions[0].id).toBe('mpt-q-1');
    expect(questions.at(-1).id).toBe('mpt-q-200');
    expect(questions.some((q) => q.isUrdu)).toBe(true);

    const allCorrect = Object.fromEntries(questions.map((q) => [q.id, q.correctIndex]));
    const perfect = scoreAttempt(questions, allCorrect, MPT_RULES);
    expect(perfect.totalScore).toBe(200);
    expect(perfect.totalAttempted).toBe(200);
    expect(perfect.totalWrong).toBe(0);
    expect(perfect.passed).toBe(true);
    expect(perfect.weakAreas).toEqual([]);
    expect(perfect.sections.map((s) => [s.id, s.total])).toEqual([
      ['general-abilities', 60],
      ['english', 50],
      ['general-knowledge', 50],
      ['islamic-studies', 20],
      ['urdu', 20],
    ]);

    const blank = scoreAttempt(questions, {}, MPT_RULES);
    expect(blank.totalScore).toBe(0);
    expect(blank.totalAttempted).toBe(0);
    expect(blank.passed).toBe(false);
    expect(blank.weakAreas).toHaveLength(5);
  });
});

describe('exam autosave', () => {
  it('keeps MPT and Grand Test progress in separate renamed storage keys', () => {
    saveExamProgress('mpt', { answers: { 'mpt-q-1': 2 }, secondsLeft: 5000 });
    saveExamProgress('grand', { answers: { 'grand-q-1': 1 }, secondsLeft: 9000 });

    expect(localStorage.getItem(STORAGE_KEYS.mptAutosave)).toContain('mpt-q-1');
    expect(localStorage.getItem(STORAGE_KEYS.grandAutosave)).toContain('grand-q-1');

    expect(loadAutosavedExam('mpt')).toEqual({
      answers: { 'mpt-q-1': 2 },
      secondsLeft: 5000,
    });
    expect(loadAutosavedExam('grand')).toEqual({
      answers: { 'grand-q-1': 1 },
      secondsLeft: 9000,
    });
  });

  it('defaults to the MPT autosave key', () => {
    saveExamProgress(undefined, { answers: { 'mpt-q-2': 0 } });
    expect(loadAutosavedExam()).toEqual({ answers: { 'mpt-q-2': 0 } });
  });

  it('clears only the requested exam type', () => {
    saveExamProgress('mpt', { answers: { a: 1 } });
    saveExamProgress('grand', { answers: { b: 2 } });

    clearExamProgress('mpt');
    expect(loadAutosavedExam('mpt')).toBeNull();
    expect(loadAutosavedExam('grand')).toEqual({ answers: { b: 2 } });

    clearExamProgress('grand');
    expect(loadAutosavedExam('grand')).toBeNull();
  });

  it('returns null for missing or corrupt autosave data', () => {
    expect(loadAutosavedExam('mpt')).toBeNull();
    localStorage.setItem(STORAGE_KEYS.mptAutosave, '{not-json');
    expect(loadAutosavedExam('mpt')).toBeNull();
  });
});

describe('weak area tracking', () => {
  it('maps weak MPT sections to Grand Test subjects', () => {
    recordWeakAreas({ sectionIds: ['urdu', 'english'] });
    expect(getWeakSubjectIds().sort()).toEqual(
      ['english-essay', 'english-precis', 'urdu-literature'].sort()
    );
  });

  it('merges weak Grand Test subject ids with previously mapped sections', () => {
    recordWeakAreas({ sectionIds: ['urdu'] });
    recordWeakAreas({ subjectIds: ['history-usa', 'history-usa', 'physics'] });
    expect(getWeakSubjectIds().sort()).toEqual(
      ['history-usa', 'physics', 'urdu-literature'].sort()
    );
  });

  it('persists weak areas under the renamed CSS Rehbar key', () => {
    recordWeakAreas({ sectionIds: ['english'] });
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.weakAreas));
    expect(stored.sectionIds).toEqual(['english']);
  });
});
