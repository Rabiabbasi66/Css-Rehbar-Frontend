import { apiBlob, apiRequest, toApiUrl } from './apiClient';
import { getAuthToken } from './authService';

/**
 * Study library service.
 * Curriculum, past papers, current affairs, mistake notebook, and bookmarks
 * are persisted on the backend.
 */

export function extractApprovedMcqsFromCurriculum(subjects = []) {
  const mcqs = [];
  for (const subject of Array.isArray(subjects) ? subjects : []) {
    const subjectTitle = subject?.title || '';
    const topics = Array.isArray(subject?.topics) ? subject.topics : [];
    for (const topic of topics) {
      if (!String(topic?.id || '').startsWith('approved-topic-')) continue;
      for (const lesson of Array.isArray(topic?.lessons) ? topic.lessons : []) {
        for (const question of Array.isArray(lesson?.quiz) ? lesson.quiz : []) {
          if (!question || typeof question.id !== 'string' || !question.id.startsWith('admin-')) {
            continue;
          }
          const options = Array.isArray(question.options) ? question.options : [];
          if (
            options.length === 0 ||
            !Number.isInteger(question.correctIndex) ||
            question.correctIndex < 0 ||
            question.correctIndex >= options.length
          ) {
            continue;
          }
          mcqs.push({
            id: question.id.slice('admin-'.length),
            subject: subjectTitle,
            prompt: question.prompt,
            options,
            correctIndex: question.correctIndex,
          });
        }
      }
    }
  }
  return mcqs;
}

async function authorizedRequest(path, options = {}) {
  const token = await getAuthToken();
  return apiRequest(path, { ...options, token });
}

export async function getCurriculum() {
  const response = await authorizedRequest('/api/curriculum');
  const subjects = Array.isArray(response?.subjects) ? response.subjects : [];
  return { data: subjects };
}

export async function getApprovedMcqsFromBackend() {
  const { data } = await getCurriculum();
  return extractApprovedMcqsFromCurriculum(data);
}

export async function getPastPapers({ subject = 'All', year = 'All' } = {}) {
  const params = new URLSearchParams();
  if (subject && subject !== 'All') params.set('subject', subject);
  if (year && String(year) !== 'All') params.set('year', String(year));
  const query = params.toString();
  const response = await authorizedRequest(`/api/past-papers${query ? `?${query}` : ''}`);
  const papers = (Array.isArray(response?.papers) ? response.papers : []).map((paper) => ({
    ...paper,
    pdfUrl: toApiUrl(paper.pdfUrl),
  }));
  return { data: papers };
}

/**
 * Past-paper PDFs require a verified login, so they cannot be loaded through a
 * plain <iframe src> or <a href>. Fetch with the auth token and return an
 * object URL the caller must revoke with URL.revokeObjectURL.
 */
export async function getPastPaperObjectUrl(paperId) {
  const token = await getAuthToken();
  const blob = await apiBlob(`/api/past-papers/${encodeURIComponent(paperId)}/file`, { token });
  return URL.createObjectURL(blob);
}

export async function getPastPaperQuestions(paperId) {
  const response = await authorizedRequest(
    `/api/past-papers/${encodeURIComponent(paperId)}/questions`
  );
  return {
    paper: response?.paper || null,
    questions: Array.isArray(response?.questions) ? response.questions : [],
  };
}

export async function getCurrentAffairsArticles() {
  const response = await authorizedRequest('/api/current-affairs');
  const articles = Array.isArray(response?.articles) ? response.articles : [];
  return { data: articles, isSample: false };
}

export async function getMistakes() {
  const response = await authorizedRequest('/api/mistakes');
  return { data: Array.isArray(response?.mistakes) ? response.mistakes : [] };
}

export async function recordMistake(mistake) {
  const response = await authorizedRequest('/api/mistakes', {
    method: 'POST',
    body: {
      questionId: mistake.questionId,
      sourceLabel: mistake.sourceLabel,
      prompt: mistake.prompt,
      chosenOption: mistake.chosenOption,
      correctOption: mistake.correctOption,
      explanation: mistake.explanation,
    },
  });
  return { data: Array.isArray(response?.mistakes) ? response.mistakes : [] };
}

export async function removeMistake(mistakeId) {
  const response = await authorizedRequest(
    `/api/mistakes/${encodeURIComponent(mistakeId)}`,
    { method: 'DELETE' }
  );
  return { data: Array.isArray(response?.mistakes) ? response.mistakes : [] };
}

export async function getBookmarks() {
  const response = await authorizedRequest('/api/bookmarks');
  return { data: Array.isArray(response?.bookmarks) ? response.bookmarks : [] };
}

export async function toggleBookmark(item) {
  const response = await authorizedRequest('/api/bookmarks', {
    method: 'POST',
    body: {
      itemId: item.id || item.itemId,
      type: item.type,
      title: item.title,
      subtitle: item.subtitle || '',
    },
  });
  return { data: Array.isArray(response?.bookmarks) ? response.bookmarks : [] };
}
