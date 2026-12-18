/**
 * Configurable CSS Exam & Marking Rules
 * Adjust unlock intervals, durations, pass marks, and negative marking here.
 */

export const EXAM_UNLOCK_RULES = {
  mockTestUnlockDays: 7,
  mockTestIntervalDays: 7,
  grandTestUnlockDays: 90, // 3 months
};

export const MPT_RULES = {
  id: 'mpt-200',
  title: 'CSS MPT Full-Length Simulator',
  totalQuestions: 200,
  durationMinutes: 200,
  passMark: 66,
  marksPerCorrect: 1,
  negativeMarking: 0, // Set e.g. 0.25 if negative marking is enabled
  weakAreaThresholdPercent: 45,
  sections: [
    { id: 'general-abilities', name: 'General Abilities', count: 60 },
    { id: 'english', name: 'English', count: 50 },
    { id: 'general-knowledge', name: 'General Knowledge', count: 50 },
    { id: 'islamic-studies', name: 'Islamic Studies', count: 20 },
    { id: 'urdu', name: 'Urdu', count: 20 },
  ],
};

export const GRAND_TEST_RULES = {
  id: 'grand-test',
  title: 'CSS Grand Test — Compulsory & Optional',
  unlockAfterDays: EXAM_UNLOCK_RULES.grandTestUnlockDays,
  totalQuestions: 100, // Total MCQs across compulsory + chosen optional subjects
  durationMinutes: 180,
  totalMarks: 100,
  passMark: 40,
  marksPerCorrect: 1,
  negativeMarking: 0,
  weakAreaThresholdPercent: 45,
  weakSubjectWeight: 2, // Extra share for subjects that were weak in previous tests
  normalSubjectWeight: 1,
};
