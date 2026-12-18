import { EXAM_UNLOCK_RULES, GRAND_TEST_RULES, MPT_RULES } from '../config/examRules';
import { STORAGE_KEYS } from '../config/storageKeys';
import { simulateRequest } from './apiClient';
import { ADMIN_MCQ_TO_MPT_SECTION, getApprovedMcqs } from './adminService';

/**
 * SAMPLE TEST SERVICE — Replace with backend exam & scoring APIs later.
 * Builds the 200-MCQ MPT from curated section seeds, handles autosave,
 * scoring via configurable rules, unlock eligibility from signup date,
 * and weak-area tracking used by the Grand Test.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const SECTION_SEEDS = {
  'general-abilities': [
    {
      prompt: 'If 5 policy analysts review 150 files in 3 days, how many files can 2 analysts review in 6 days at the same rate?',
      options: ['100 files', '120 files', '140 files', '150 files'],
      correctIndex: 1,
    },
    {
      prompt: 'A budget allocation increases by 20% in Year 1 and decreases by 10% in Year 2. What is the net percentage change?',
      options: ['+8%', '+10%', '+12%', '+6%'],
      correctIndex: 0,
    },
    {
      prompt: 'Find the next term in the logical sequence: 3, 9, 27, 81, ...',
      options: ['162', '243', '216', '324'],
      correctIndex: 1,
    },
  ],
  english: [
    {
      prompt: 'Choose the closest synonym of "PRAGMATIC":',
      options: ['Idealistic', 'Practical', 'Obscure', 'Hasty'],
      correctIndex: 1,
    },
    {
      prompt: 'Select the grammatically correct sentence:',
      options: [
        'Each of the candidates have submitted their dossier.',
        'Each of the candidates has submitted their dossier.',
        'Each of the candidates are submitting their dossier.',
        'Each of the candidates were submitted their dossier.',
      ],
      correctIndex: 1,
    },
    {
      prompt: 'Identify the correct preposition: "The committee deliberated ___ the proposed amendment."',
      options: ['on', 'with', 'to', 'at'],
      correctIndex: 0,
    },
  ],
  'general-knowledge': [
    {
      prompt: 'Which constitutional amendment in Pakistan omitted the Concurrent Legislative List?',
      options: ['14th Amendment', '17th Amendment', '18th Amendment', '25th Amendment'],
      correctIndex: 2,
    },
    {
      prompt: 'The headquarters of the International Court of Justice (ICJ) is located in:',
      options: ['Geneva', 'The Hague', 'Vienna', 'New York'],
      correctIndex: 1,
    },
    {
      prompt: 'Which mountain range separates the Indian subcontinent from the Tibetan Plateau?',
      options: ['Hindu Kush', 'Karakoram', 'Himalayas', 'Sulaiman'],
      correctIndex: 2,
    },
  ],
  'islamic-studies': [
    {
      prompt: 'The Treaty of Hudaybiyyah was signed in which Hijri year?',
      options: ['4 AH', '6 AH', '8 AH', '10 AH'],
      correctIndex: 1,
    },
    {
      prompt: 'Which term refers to consensus among qualified Islamic jurists on a legal ruling?',
      options: ['Qiyas', 'Ijma', 'Ijtihad', 'Istihsan'],
      correctIndex: 1,
    },
  ],
  urdu: [
    {
      prompt: 'مشہور نظم "مسدسِ حالی" (مد و جزرِ اسلام) کس شاعر کی تصنیف ہے؟',
      options: ['علامہ اقبال', 'الطاف حسین حالی', 'شبلی نعمانی', 'مرزا غالب'],
      correctIndex: 1,
      isUrdu: true,
    },
    {
      prompt: 'جب کلام میں دو متضاد الفاظ یا خیالات ایک ساتھ لائے جائیں تو اسے کون سی صنعت کہتے ہیں؟',
      options: ['تشبیہ', 'استعارہ', 'صنعتِ تضاد', 'تلمیح'],
      correctIndex: 2,
      isUrdu: true,
    },
  ],
};

export const SECTION_TO_SUBJECT_IDS = {
  'general-abilities': ['general-science-ability'],
  english: ['english-precis', 'english-essay'],
  'general-knowledge': ['pakistan-affairs', 'current-affairs'],
  'islamic-studies': ['islamic-studies'],
  urdu: ['urdu-literature'],
};

export function buildSampleMptQuestions(rules = MPT_RULES) {
  const approvedBySection = {};
  for (const mcq of getApprovedMcqs()) {
    const sectionId = ADMIN_MCQ_TO_MPT_SECTION[mcq.subject];
    if (!sectionId) continue;
    if (!approvedBySection[sectionId]) approvedBySection[sectionId] = [];
    approvedBySection[sectionId].push(mcq);
  }

  const questions = [];
  let number = 1;

  for (const section of rules.sections) {
    const approved = approvedBySection[section.id] || [];
    const seeds = SECTION_SEEDS[section.id] || [];
    for (let i = 0; i < section.count; i += 1) {
      if (i < approved.length) {
        const mcq = approved[i];
        questions.push({
          id: `mpt-admin-${mcq.id}`,
          number,
          sectionId: section.id,
          sectionName: section.name,
          subjectKind: 'admin-approved',
          isUrdu: false,
          prompt: mcq.prompt,
          options: mcq.options,
          correctIndex: mcq.correctIndex,
        });
      } else {
        const seedIdx = i - approved.length;
        const seed = seeds[seedIdx % seeds.length];
        const isRepeated = seedIdx >= seeds.length;
        questions.push({
          id: `mpt-q-${number}`,
          number,
          sectionId: section.id,
          sectionName: section.name,
          isUrdu: Boolean(seed.isUrdu),
          prompt: `${seed.prompt}${isRepeated ? ` (${number})` : ''}`,
          options: seed.options,
          correctIndex: seed.correctIndex,
        });
      }
      number += 1;
    }
  }

  return questions;
}

export async function getMptExam() {
  return simulateRequest(() => ({
    rules: MPT_RULES,
    questions: buildSampleMptQuestions(),
  }));
}

export function computeDaysSinceJoined(createdAt, now = new Date()) {
  if (!createdAt) return 0;
  const joined = new Date(createdAt);
  if (Number.isNaN(joined.getTime())) return 0;
  const diff = now.getTime() - joined.getTime();
  return Math.max(0, Math.floor(diff / DAY_MS));
}

export function getExamEligibility({
  createdAt,
  now = new Date(),
  lockOverride = 'auto',
  unlockRules = EXAM_UNLOCK_RULES,
} = {}) {
  const daysSinceJoined = computeDaysSinceJoined(createdAt, now);
  const joined = createdAt ? new Date(createdAt) : null;
  const validJoined = joined && !Number.isNaN(joined.getTime()) ? joined : now;

  const mockTestUnlocked =
    lockOverride === 'force-unlocked' ||
    (lockOverride !== 'force-locked' && daysSinceJoined >= unlockRules.mockTestUnlockDays);
  const grandTestUnlocked =
    lockOverride === 'force-unlocked' ||
    (lockOverride !== 'force-locked' && daysSinceJoined >= unlockRules.grandTestUnlockDays);

  return {
    daysSinceJoined,
    mockTestUnlocked,
    grandTestUnlocked,
    nextMockUnlockDate: new Date(
      validJoined.getTime() + unlockRules.mockTestUnlockDays * DAY_MS
    ).toISOString(),
    grandTestUnlockDate: new Date(
      validJoined.getTime() + unlockRules.grandTestUnlockDays * DAY_MS
    ).toISOString(),
  };
}

function autosaveKeyFor(examType) {
  return examType === 'grand' ? STORAGE_KEYS.grandAutosave : STORAGE_KEYS.mptAutosave;
}

export function loadAutosavedExam(examType = 'mpt') {
  try {
    const raw = localStorage.getItem(autosaveKeyFor(examType));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveExamProgress(examType = 'mpt', state) {
  try {
    localStorage.setItem(autosaveKeyFor(examType), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearExamProgress(examType = 'mpt') {
  try {
    localStorage.removeItem(autosaveKeyFor(examType));
  } catch {
    // Ignore
  }
}

export function getDevLockOverride() {
  try {
    return localStorage.getItem(STORAGE_KEYS.devLockOverride) || 'auto'; // 'auto' | 'force-locked' | 'force-unlocked'
  } catch {
    return 'auto';
  }
}

export function setDevLockOverride(mode) {
  try {
    localStorage.setItem(STORAGE_KEYS.devLockOverride, mode);
  } catch {
    // Ignore
  }
}

function readWeakAreas() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.weakAreas);
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      sectionIds: Array.isArray(parsed?.sectionIds) ? parsed.sectionIds : [],
      subjectIds: Array.isArray(parsed?.subjectIds) ? parsed.subjectIds : [],
    };
  } catch {
    return { sectionIds: [], subjectIds: [] };
  }
}

export function recordWeakAreas({ sectionIds, subjectIds } = {}) {
  const current = readWeakAreas();
  const updated = {
    sectionIds: sectionIds !== undefined ? sectionIds : current.sectionIds,
    subjectIds: subjectIds !== undefined ? subjectIds : current.subjectIds,
  };
  try {
    localStorage.setItem(STORAGE_KEYS.weakAreas, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
  return updated;
}

export function getWeakSubjectIds() {
  const { sectionIds, subjectIds } = readWeakAreas();
  const mapped = sectionIds.flatMap((id) => SECTION_TO_SUBJECT_IDS[id] || []);
  return [...new Set([...mapped, ...subjectIds])];
}

export function scoreAttempt(questions, answersById, rules = MPT_RULES) {
  const sectionStats = {};
  for (const sec of rules.sections) {
    sectionStats[sec.id] = {
      id: sec.id,
      name: sec.name,
      total: sec.count,
      attempted: 0,
      correct: 0,
      wrong: 0,
      score: 0,
      percent: 0,
    };
  }

  let totalCorrect = 0;
  let totalWrong = 0;
  let totalAttempted = 0;

  for (const q of questions) {
    const sec = sectionStats[q.sectionId];
    if (!sec) continue;
    const picked = answersById[q.id];
    if (picked !== undefined) {
      totalAttempted += 1;
      sec.attempted += 1;
      if (picked === q.correctIndex) {
        totalCorrect += 1;
        sec.correct += 1;
      } else {
        totalWrong += 1;
        sec.wrong += 1;
      }
    }
  }

  const rawScore =
    totalCorrect * rules.marksPerCorrect - totalWrong * rules.negativeMarking;
  const totalScore = Math.max(0, Number(rawScore.toFixed(2)));
  const passed = totalScore >= rules.passMark;

  const sectionsList = Object.values(sectionStats).map((sec) => {
    const secScore = Math.max(
      0,
      Number((sec.correct * rules.marksPerCorrect - sec.wrong * rules.negativeMarking).toFixed(2))
    );
    const percent = Math.round((secScore / Math.max(1, sec.total)) * 100);
    return { ...sec, score: secScore, percent };
  });

  const weakAreas = sectionsList.filter(
    (sec) => sec.percent < rules.weakAreaThresholdPercent
  );

  return {
    totalScore,
    totalPossible: rules.totalQuestions * rules.marksPerCorrect,
    passMark: rules.passMark,
    passed,
    totalAttempted,
    totalCorrect,
    totalWrong,
    sections: sectionsList,
    weakAreas,
  };
}

export const scoreMptAttempt = scoreAttempt;

export { GRAND_TEST_RULES, MPT_RULES };
