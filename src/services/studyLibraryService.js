import { apiRequest, simulateRequest } from './apiClient';
import { getAuthToken } from './authService';
import {
  ADMIN_MCQ_TO_CURRICULUM_SUBJECT,
  getApprovedMcqs,
  getUploadedPastPapers,
} from './adminService';

/**
 * Study library service.
 * Curriculum, mistake notebook, and bookmarks are persisted on the backend per user.
 * Past papers and current affairs remain sample-backed until their backend stages land.
 */

export const SAMPLE_PAST_PAPERS = [
  {
    id: 'pp-pa-2024',
    subject: 'Pakistan Affairs',
    year: 2024,
    paperCode: 'CE-05',
    title: 'Pakistan Affairs — FPSC CSS Written Paper 2024',
    questions: [
      'Evaluate the constitutional significance of the 18th Amendment for provincial autonomy and fiscal federalism.',
      'Analyze Pakistan’s water security challenges in light of climate change and limited reservoir capacity.',
      'Discuss the economic and strategic dimensions of CPEC Phase II for regional connectivity.',
    ],
  },
  {
    id: 'pp-ca-2024',
    subject: 'Current Affairs',
    year: 2024,
    paperCode: 'CE-04',
    title: 'Current Affairs — FPSC CSS Written Paper 2024',
    questions: [
      'Assess the impact of global monetary tightening on developing economies’ debt sustainability.',
      'Examine the role of the UNFCCC Loss and Damage Fund for climate-vulnerable states like Pakistan.',
      'Discuss major power competition in the Indo-Pacific and its implications for South Asia.',
    ],
  },
  {
    id: 'pp-ep-2023',
    subject: 'English Precis & Composition',
    year: 2023,
    paperCode: 'CE-02',
    title: 'English Precis & Composition — FPSC CSS Paper 2023',
    questions: [
      'Write a precis of the given 360-word passage in about 120 words and suggest a suitable title.',
      'Read the comprehension passage and answer the five analytical questions in your own words.',
      'Correct five sentences involving subject-verb agreement, dangling modifiers, and prepositions.',
    ],
  },
  {
    id: 'pp-ir-2022',
    subject: 'International Relations',
    year: 2022,
    paperCode: 'OP-I-01',
    title: 'International Relations (Paper I) — FPSC CSS 2022',
    questions: [
      'Compare structural realism and neoliberal institutionalism in explaining multilateral cooperation.',
      'Evaluate the concept of economic diplomacy in shaping a middle power’s foreign policy.',
    ],
  },
];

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

function slugifySubject(subject) {
  return String(subject)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toQuizQuestion(mcq) {
  return {
    id: `admin-${mcq.id}`,
    prompt: mcq.prompt,
    options: mcq.options,
    correctIndex: mcq.correctIndex,
    explanation: `Correct answer: ${mcq.options[mcq.correctIndex]}`,
    source: 'admin',
  };
}

export function mergeApprovedMcqsIntoCurriculum(baseCurriculum, approvedMcqs = getApprovedMcqs()) {
  const cloned = baseCurriculum.map((subject) => ({
    ...subject,
    topics: [...subject.topics],
  }));

  const grouped = new Map();
  for (const mcq of approvedMcqs) {
    const adminSubject = mcq.subject;
    if (!grouped.has(adminSubject)) grouped.set(adminSubject, []);
    grouped.get(adminSubject).push(mcq);
  }

  for (const [adminSubject, mcqs] of grouped.entries()) {
    const slug = slugifySubject(adminSubject);
    const topic = {
      id: `approved-topic-${slug}`,
      title: 'Approved Practice MCQs',
      lessons: [
        {
          id: `approved-lesson-${slug}`,
          title: `Approved MCQs — ${adminSubject}`,
          duration: `${mcqs.length} question${mcqs.length === 1 ? '' : 's'}`,
          summary: `${mcqs.length} question${mcqs.length === 1 ? '' : 's'} approved by the admin team and published to students.`,
          keyPoints: [
            'These questions passed admin review before appearing here.',
            'Newly approved MCQs are added to lesson quizzes and full tests automatically.',
          ],
          quiz: mcqs.map(toQuizQuestion),
        },
      ],
    };

    const targetId = ADMIN_MCQ_TO_CURRICULUM_SUBJECT[adminSubject];
    const targetSubject = targetId ? cloned.find((subject) => subject.id === targetId) : null;
    if (targetSubject) {
      targetSubject.topics.push(topic);
    } else {
      cloned.push({
        id: `admin-subject-${slug}`,
        code: 'ADMIN',
        title: adminSubject,
        topics: [topic],
      });
    }
  }

  return cloned;
}

async function authorizedRequest(path, options = {}) {
  const token = await getAuthToken();
  return apiRequest(path, { ...options, token });
}

export async function getCurriculum() {
  const response = await authorizedRequest('/api/curriculum');
  const subjects = Array.isArray(response?.subjects) ? response.subjects : [];
  return { data: mergeApprovedMcqsIntoCurriculum(subjects, getApprovedMcqs()) };
}

export async function getPastPapers({ subject = 'All', year = 'All', simulateError = false } = {}) {
  const uploaded = getUploadedPastPapers().map((paper) => ({
    ...paper,
    questions: Array.isArray(paper.questions) ? paper.questions : [],
    source: 'upload',
  }));
  return simulateRequest(
    () =>
      [...uploaded, ...SAMPLE_PAST_PAPERS].filter((paper) => {
        const matchSubj = subject === 'All' || paper.subject === subject;
        const matchYear = year === 'All' || String(paper.year) === String(year);
        return matchSubj && matchYear;
      }),
    { simulateError, errorMessage: 'Could not load past papers.' }
  );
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
