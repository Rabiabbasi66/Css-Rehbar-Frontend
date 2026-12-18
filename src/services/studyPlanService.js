import { findOptionalSubjectById } from '../config/fpscSubjects';
import { apiRequest } from './apiClient';
import { getAuthToken } from './authService';

/**
 * Study plan, subject selection, level test, daily task, and target date.
 * All persistence and FPSC optional-subject validation happen on the backend.
 */

async function authorizedRequest(path, options = {}) {
  const token = await getAuthToken();
  return apiRequest(path, { ...options, token });
}

export async function getStudyPlan() {
  const data = await authorizedRequest('/api/study-plan');
  return { data };
}

export async function saveSubjectSelection(selectedOptionalIds) {
  const data = await authorizedRequest('/api/study-plan/subjects', {
    method: 'PUT',
    body: { selectedOptionalIds },
  });
  return { data };
}

export async function getLevelTestQuestions() {
  const response = await authorizedRequest('/api/study-plan/level-test');
  return { data: Array.isArray(response?.questions) ? response.questions : [] };
}

export async function submitLevelTest(answersById) {
  const data = await authorizedRequest('/api/study-plan/level-test', {
    method: 'POST',
    body: { skipped: false, answers: answersById || {} },
  });
  return { data };
}

export async function skipLevelTest() {
  const data = await authorizedRequest('/api/study-plan/level-test', {
    method: 'POST',
    body: { skipped: true, answers: {} },
  });
  return { data };
}

export async function toggleTodayTask(done) {
  const data = await authorizedRequest('/api/study-plan/daily-task', {
    method: 'PATCH',
    body: { done: Boolean(done) },
  });
  return { data };
}

export async function updateTargetExamDate(dateStr) {
  const data = await authorizedRequest('/api/study-plan/target-exam-date', {
    method: 'PATCH',
    body: { targetExamDate: dateStr },
  });
  return { data };
}

export function getTodayTaskSummary(selectedOptionalIds) {
  const firstOptional = selectedOptionalIds.length > 0
    ? findOptionalSubjectById(selectedOptionalIds[0])
    : null;
  if (firstOptional) {
    return `Draft 1 precis passage (CE-02) + review Unit 1 of ${firstOptional.title} (${firstOptional.marks} marks).`;
  }
  return 'Draft 1 precis passage (CE-02) + outline 1 Pakistan Affairs past question.';
}
