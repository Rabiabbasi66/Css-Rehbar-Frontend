import { apiBlob, apiRequest, simulateRequest, toApiUrl } from './apiClient';
import { getAuthToken } from './authService';

/**
 * Study library service.
 * Curriculum, past papers, mistake notebook, and bookmarks are persisted on the backend.
 * Current affairs remain sample-backed until their backend stage lands.
 */

export const SAMPLE_CA_ARTICLES = [
  {
    id: 'ca-2026-1',
    title: 'Indus Basin Resilience & Climate Adaptation Financing',
    source: 'Dawn / Ministry of Climate Change Brief',
    date: '2026-11-18',
    category: 'Climate & Water',
    summary:
      'Examines how Pakistan can pair Indus Basin irrigation modernization with multilateral adaptation grants and the UNFCCC Loss and Damage mechanism.',
    keyAngles: [
      'Reducing canal seepage losses and scaling laser land leveling',
      'Aligning provincial water-pricing frameworks with conservation',
      'Preparing bankable adaptation projects for global climate funds',
    ],
    mcqs: [
      {
        id: 'ca1-m1',
        prompt: 'Which international fund was operationalized to assist climate-vulnerable nations with irreversible climate impacts?',
        options: ['UNFCCC Loss and Damage Fund', 'IMF Extended Fund Facility', 'WTO Aid for Trade'],
        correctIndex: 0,
        explanation: 'The UNFCCC Loss and Damage Fund targets climate-vulnerable countries facing severe climate losses.',
      },
      {
        id: 'ca1-m2',
        prompt: 'Approximately what share of Pakistan’s freshwater withdrawals goes to agriculture?',
        options: ['Around 45%', 'Around 70%', 'Over 90%'],
        correctIndex: 2,
        explanation: 'Agriculture accounts for over 90% of Pakistan’s freshwater withdrawals.',
      },
      {
        id: 'ca1-m3',
        prompt: 'Which treaty governs the sharing of the Indus River system between Pakistan and India?',
        options: ['Simla Agreement (1972)', 'Indus Waters Treaty (1960)', 'Tashkent Declaration (1966)'],
        correctIndex: 1,
        explanation: 'The 1960 Indus Waters Treaty was brokered by the World Bank.',
      },
      {
        id: 'ca1-m4',
        prompt: 'Which domestic authority coordinates inter-provincial water shares in Pakistan?',
        options: ['IRSA', 'PEMRA', 'SECP'],
        correctIndex: 0,
        explanation: 'IRSA (Indus River System Authority) implements the 1991 Water Apportionment Accord.',
      },
      {
        id: 'ca1-m5',
        prompt: 'Which agricultural practice directly reduces field-level irrigation waste?',
        options: ['Flood irrigation', 'Laser land leveling & drip irrigation', 'Unlined earthen channels'],
        correctIndex: 1,
        explanation: 'Laser land leveling and drip irrigation significantly cut evaporation and runoff losses.',
      },
    ],
  },
  {
    id: 'ca-2026-2',
    title: 'Fiscal Consolidation, Direct Taxation & SOE Governance',
    source: 'Economic Survey of Pakistan / SBP Annual Report',
    date: '2026-10-29',
    category: 'Economy & Governance',
    summary:
      'Breaks down why broadening the direct tax base, digitizing revenue administration, and restructuring loss-making State-Owned Enterprises are central to macroeconomic stability.',
    keyAngles: [
      'Shifting from regressive indirect taxes toward documented direct income',
      'Addressing power sector circular debt via distribution loss reduction',
      'Strengthening SOE board independence under the SOE Act',
    ],
    mcqs: [
      {
        id: 'ca2-m1',
        prompt: 'Why is heavy reliance on indirect taxation considered regressive?',
        options: [
          'It taxes higher incomes at a higher rate',
          'It places a larger proportional burden on lower-income households',
          'It eliminates customs duties',
        ],
        correctIndex: 1,
        explanation: 'Indirect taxes on consumption take a larger share of income from poorer households.',
      },
      {
        id: 'ca2-m2',
        prompt: 'Circular debt in Pakistan primarily affects which sector?',
        options: ['Telecommunications', 'Power and energy sector', 'Aviation'],
        correctIndex: 1,
        explanation: 'Circular debt stems from unpaid subsidies, line losses, and tariff gaps in the energy chain.',
      },
      {
        id: 'ca2-m3',
        prompt: 'Which institution publishes Pakistan’s annual Monetary Policy & Macroeconomic Review?',
        options: ['State Bank of Pakistan (SBP)', 'Planning Commission', 'Competition Commission'],
        correctIndex: 0,
        explanation: 'The State Bank of Pakistan sets monetary policy and publishes annual economic reviews.',
      },
      {
        id: 'ca2-m4',
        prompt: 'What is a primary goal of the State-Owned Enterprises (Governance and Operations) framework?',
        options: [
          'Increasing political appointments',
          'Professionalizing boards and reducing fiscal losses',
          'Ending all public infrastructure projects',
        ],
        correctIndex: 1,
        explanation: 'SOE governance reforms aim for commercial accountability and fiscal sustainability.',
      },
      {
        id: 'ca2-m5',
        prompt: 'Broadening the tax net in Pakistan mainly targets:',
        options: [
          'Untaxed retail, real estate, and under-documented sectors',
          'Reducing export-oriented IT services',
          'Removing provincial sales tax on services',
        ],
        correctIndex: 0,
        explanation: 'Documenting retail, wholesale, and real estate expands direct tax collection.',
      },
    ],
  },
];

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

export async function getCurrentAffairsArticles({ simulateError = false } = {}) {
  return simulateRequest(() => SAMPLE_CA_ARTICLES, {
    simulateError,
    errorMessage: 'Could not load current affairs articles.',
  });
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
