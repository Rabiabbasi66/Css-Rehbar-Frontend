import { describe, expect, it } from 'vitest';
import {
  allocateGrandTestCounts,
  buildGrandTestExam,
  buildGrandTestSubjects,
  getGrandTestExam,
} from './grandTestService';
import { GRAND_TEST_RULES } from '../config/examRules';
import { COMPULSORY_SUBJECTS } from '../config/fpscSubjects';
import { scoreAttempt } from './testService';

// 200 (Group I) + 200 (Group II) + 100 (Group III) + 100 (Group IV) = 600
const VALID_SELECTION = [
  'international-relations',
  'physics',
  'public-administration',
  'history-usa',
];

// Same total with Urdu Literature instead of History of USA (Group V)
const VALID_SELECTION_WITH_URDU = [
  'international-relations',
  'physics',
  'public-administration',
  'urdu-literature',
];

describe('buildGrandTestExam', () => {
  it('rejects a missing or invalid optional subject selection', () => {
    expect(() => buildGrandTestExam()).toThrow(/exactly 600 marks/i);
    expect(() => buildGrandTestExam({ selectedOptionalIds: ['international-relations'] })).toThrow(
      /exactly 600 marks/i
    );
    expect(() =>
      buildGrandTestExam({
        selectedOptionalIds: ['international-relations', 'accountancy-auditing'],
      })
    ).toThrow(/Group I/i);
  });

  it('draws only from compulsory subjects plus the chosen optional subjects', () => {
    const exam = buildGrandTestExam({ selectedOptionalIds: VALID_SELECTION });
    const sectionIds = exam.rules.sections.map((s) => s.id);

    for (const subject of COMPULSORY_SUBJECTS) {
      expect(sectionIds).toContain(subject.id);
    }
    for (const optionalId of VALID_SELECTION) {
      expect(sectionIds).toContain(optionalId);
    }
    expect(sectionIds).not.toContain('gender-studies');
    expect(sectionIds).not.toContain('economics');
    expect(exam.rules.sections).toHaveLength(COMPULSORY_SUBJECTS.length + VALID_SELECTION.length);

    const optionalSections = exam.rules.sections.filter((s) => s.kind === 'optional');
    expect(optionalSections.map((s) => s.id).sort()).toEqual([...VALID_SELECTION].sort());
  });

  it('allocates the configured total question count across all subjects', () => {
    const exam = buildGrandTestExam({ selectedOptionalIds: VALID_SELECTION });
    const counts = exam.rules.sections.reduce((sum, s) => sum + s.count, 0);

    expect(counts).toBe(GRAND_TEST_RULES.totalQuestions);
    expect(exam.questions).toHaveLength(GRAND_TEST_RULES.totalQuestions);
    expect(exam.rules.sections.every((s) => s.count >= 1)).toBe(true);
    expect(exam.rules.durationMinutes).toBe(GRAND_TEST_RULES.durationMinutes);
    expect(exam.rules.id).toBe('grand-test');
    expect(exam.questions.every((q) => q.id.startsWith('grand-q-'))).toBe(true);
    expect(new Set(exam.questions.map((q) => q.id)).size).toBe(exam.questions.length);
    expect(exam.questions.some((q) => q.id.startsWith('mpt-q-'))).toBe(false);
  });

  it('gives weak subjects more questions than normal subjects', () => {
    const exam = buildGrandTestExam({
      selectedOptionalIds: VALID_SELECTION,
      weakSubjectIds: ['international-relations'],
    });
    const byId = Object.fromEntries(exam.rules.sections.map((s) => [s.id, s.count]));
    const weakCount = byId['international-relations'];
    const normalCounts = Object.entries(byId)
      .filter(([id]) => id !== 'international-relations')
      .map(([, count]) => count);

    expect(weakCount).toBeGreaterThan(Math.max(...normalCounts));
    expect(exam.meta.weakSubjectIds).toEqual(['international-relations']);
    expect(exam.rules.sections.reduce((sum, s) => sum + s.count, 0)).toBe(
      GRAND_TEST_RULES.totalQuestions
    );
  });

  it('keeps question counts and duration configurable', () => {
    const customRules = {
      ...GRAND_TEST_RULES,
      totalQuestions: 30,
      durationMinutes: 45,
      totalMarks: 30,
      passMark: 15,
      weakSubjectWeight: 3,
      normalSubjectWeight: 1,
    };
    const exam = buildGrandTestExam({
      selectedOptionalIds: VALID_SELECTION,
      weakSubjectIds: ['physics'],
      rules: customRules,
    });

    expect(exam.rules.totalQuestions).toBe(30);
    expect(exam.rules.durationMinutes).toBe(45);
    expect(exam.rules.passMark).toBe(15);
    expect(exam.questions).toHaveLength(30);
    expect(exam.rules.sections.reduce((sum, s) => sum + s.count, 0)).toBe(30);

    const byId = Object.fromEntries(exam.rules.sections.map((s) => [s.id, s.count]));
    const otherCounts = Object.entries(byId)
      .filter(([id]) => id !== 'physics')
      .map(([, count]) => count);
    expect(byId.physics).toBeGreaterThan(Math.max(...otherCounts));
  });

  it('throws when the total question count is smaller than the subject count', () => {
    const examSubjects = buildGrandTestSubjects(VALID_SELECTION);
    expect(() =>
      allocateGrandTestCounts(
        examSubjects,
        { ...GRAND_TEST_RULES, totalQuestions: 5 },
        []
      )
    ).toThrow(/at least the number of subjects/i);
  });

  it('marks Urdu Literature questions as Urdu', () => {
    const exam = buildGrandTestExam({ selectedOptionalIds: VALID_SELECTION_WITH_URDU });
    const urduQuestions = exam.questions.filter((q) => q.sectionId === 'urdu-literature');
    expect(urduQuestions.length).toBeGreaterThan(0);
    expect(urduQuestions.every((q) => q.isUrdu)).toBe(true);
  });

  it('can be scored with the shared scoring rules', () => {
    const exam = buildGrandTestExam({ selectedOptionalIds: VALID_SELECTION });
    const allCorrect = Object.fromEntries(exam.questions.map((q) => [q.id, q.correctIndex]));
    const result = scoreAttempt(exam.questions, allCorrect, exam.rules);

    expect(result.totalScore).toBe(GRAND_TEST_RULES.totalMarks);
    expect(result.totalPossible).toBe(GRAND_TEST_RULES.totalMarks);
    expect(result.passed).toBe(true);
    expect(result.weakAreas).toEqual([]);
    expect(result.sections).toHaveLength(exam.rules.sections.length);
  });
});

describe('getGrandTestExam', () => {
  it('returns the Grand Test through the mock transport', async () => {
    const response = await getGrandTestExam({
      selectedOptionalIds: VALID_SELECTION,
      weakSubjectIds: ['history-usa'],
      rules: { ...GRAND_TEST_RULES, totalQuestions: 20, durationMinutes: 30 },
    });
    expect(response.data.questions).toHaveLength(20);
    expect(response.data.rules.durationMinutes).toBe(30);
    expect(response.data.meta.weakSubjectIds).toEqual(['history-usa']);
  });
});
