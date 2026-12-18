/**
 * FPSC CSS Examination Subject Configuration
 * Compulsory papers are fixed at 600 marks total.
 * Optional papers must total exactly 600 marks:
 * - Group I: at most one 200-mark subject.
 * - Group II: one 200-mark subject OR up to two 100-mark subjects.
 * - Groups III-VII: at most one 100-mark subject each.
 */

export const MAX_COMPULSORY_MARKS = 600;
export const MAX_OPTIONAL_MARKS = 600;

export const GROUP_RULE_TYPES = {
  SINGLE_200: 'single-200',
  ONE_200_OR_TWO_100: 'one-200-or-two-100',
  SINGLE_100: 'single-100',
};

export const COMPULSORY_SUBJECTS = [
  { id: 'english-essay', code: 'CE-01', title: 'English Essay', marks: 100 },
  { id: 'english-precis', code: 'CE-02', title: 'English Precis & Composition', marks: 100 },
  { id: 'general-science-ability', code: 'CE-03', title: 'General Science & Ability', marks: 100 },
  { id: 'current-affairs', code: 'CE-04', title: 'Current Affairs', marks: 100 },
  { id: 'pakistan-affairs', code: 'CE-05', title: 'Pakistan Affairs', marks: 100 },
  { id: 'islamic-studies', code: 'CE-06', title: 'Islamic Studies / Ethics', marks: 100 },
];

export const OPTIONAL_GROUPS = [
  {
    id: 'group-1',
    name: 'Group I',
    ruleType: GROUP_RULE_TYPES.SINGLE_200,
    ruleNote: 'At most 1 subject (200 marks)',
    maxSelection: 1,
    subjects: [
      { id: 'accountancy-auditing', title: 'Accountancy & Auditing', marks: 200 },
      { id: 'economics', title: 'Economics', marks: 200 },
      { id: 'computer-science', title: 'Computer Science', marks: 200 },
      { id: 'political-science', title: 'Political Science', marks: 200 },
      { id: 'international-relations', title: 'International Relations', marks: 200 },
    ],
  },
  {
    id: 'group-2',
    name: 'Group II',
    ruleType: GROUP_RULE_TYPES.ONE_200_OR_TWO_100,
    ruleNote: 'One 200-mark subject OR up to two 100-mark subjects',
    maxSelection: 2,
    subjects: [
      { id: 'physics', title: 'Physics', marks: 200 },
      { id: 'chemistry', title: 'Chemistry', marks: 200 },
      { id: 'applied-mathematics', title: 'Applied Mathematics', marks: 100 },
      { id: 'pure-mathematics', title: 'Pure Mathematics', marks: 100 },
      { id: 'statistics', title: 'Statistics', marks: 100 },
      { id: 'geology', title: 'Geology', marks: 100 },
    ],
  },
  {
    id: 'group-3',
    name: 'Group III',
    ruleType: GROUP_RULE_TYPES.SINGLE_100,
    ruleNote: 'At most 1 subject (100 marks)',
    maxSelection: 1,
    subjects: [
      { id: 'business-administration', title: 'Business Administration', marks: 100 },
      { id: 'public-administration', title: 'Public Administration', marks: 100 },
      { id: 'governance-public-policies', title: 'Governance & Public Policies', marks: 100 },
      { id: 'town-planning', title: 'Town Planning & Urban Management', marks: 100 },
    ],
  },
  {
    id: 'group-4',
    name: 'Group IV',
    ruleType: GROUP_RULE_TYPES.SINGLE_100,
    ruleNote: 'At most 1 subject (100 marks)',
    maxSelection: 1,
    subjects: [
      { id: 'history-pakistan-india', title: 'History of Pakistan & India', marks: 100 },
      { id: 'islamic-history', title: 'Islamic History & Culture', marks: 100 },
      { id: 'british-history', title: 'British History', marks: 100 },
      { id: 'european-history', title: 'European History', marks: 100 },
      { id: 'history-usa', title: 'History of USA', marks: 100 },
    ],
  },
  {
    id: 'group-5',
    name: 'Group V',
    ruleType: GROUP_RULE_TYPES.SINGLE_100,
    ruleNote: 'At most 1 subject (100 marks)',
    maxSelection: 1,
    subjects: [
      { id: 'gender-studies', title: 'Gender Studies', marks: 100 },
      { id: 'environmental-science', title: 'Environmental Science', marks: 100 },
      { id: 'agriculture-forestry', title: 'Agriculture & Forestry', marks: 100 },
      { id: 'botany', title: 'Botany', marks: 100 },
      { id: 'zoology', title: 'Zoology', marks: 100 },
      { id: 'english-literature', title: 'English Literature', marks: 100 },
      { id: 'urdu-literature', title: 'Urdu Literature', marks: 100 },
    ],
  },
  {
    id: 'group-6',
    name: 'Group VI',
    ruleType: GROUP_RULE_TYPES.SINGLE_100,
    ruleNote: 'At most 1 subject (100 marks)',
    maxSelection: 1,
    subjects: [
      { id: 'law', title: 'Law', marks: 100 },
      { id: 'constitutional-law', title: 'Constitutional Law', marks: 100 },
      { id: 'international-law', title: 'International Law', marks: 100 },
      { id: 'muslim-law', title: 'Muslim Law & Jurisprudence', marks: 100 },
      { id: 'mercantile-law', title: 'Mercantile Law', marks: 100 },
      { id: 'criminology', title: 'Criminology', marks: 100 },
      { id: 'philosophy', title: 'Philosophy', marks: 100 },
    ],
  },
  {
    id: 'group-7',
    name: 'Group VII',
    ruleType: GROUP_RULE_TYPES.SINGLE_100,
    ruleNote: 'At most 1 subject (100 marks)',
    maxSelection: 1,
    subjects: [
      { id: 'journalism', title: 'Journalism & Mass Communication', marks: 100 },
      { id: 'psychology', title: 'Psychology', marks: 100 },
      { id: 'geography', title: 'Geography', marks: 100 },
      { id: 'sociology', title: 'Sociology', marks: 100 },
      { id: 'anthropology', title: 'Anthropology', marks: 100 },
      { id: 'punjabi', title: 'Punjabi', marks: 100 },
      { id: 'sindhi', title: 'Sindhi', marks: 100 },
      { id: 'pashto', title: 'Pashto', marks: 100 },
      { id: 'balochi', title: 'Balochi', marks: 100 },
      { id: 'persian', title: 'Persian', marks: 100 },
      { id: 'arabic', title: 'Arabic', marks: 100 },
    ],
  },
];

export function findOptionalSubjectById(subjectId) {
  for (const group of OPTIONAL_GROUPS) {
    const match = group.subjects.find((s) => s.id === subjectId);
    if (match) {
      return { ...match, groupId: group.id, groupName: group.name, ruleType: group.ruleType };
    }
  }
  return null;
}

export function calculateOptionalMarks(selectedIds) {
  return selectedIds.reduce((sum, id) => {
    const subject = findOptionalSubjectById(id);
    return sum + (subject ? subject.marks : 0);
  }, 0);
}

export function validateOptionalSelection(selectedIds = []) {
  const errors = [];
  const ids = Array.isArray(selectedIds) ? selectedIds : [];

  if (new Set(ids).size !== ids.length) {
    errors.push('Duplicate optional subjects selected.');
  }

  const subjects = [];
  for (const id of ids) {
    const subject = findOptionalSubjectById(id);
    if (!subject) {
      errors.push(`Unknown optional subject: ${id}`);
    } else {
      subjects.push(subject);
    }
  }

  for (const group of OPTIONAL_GROUPS) {
    const chosen = subjects.filter((s) => s.groupId === group.id);
    if (chosen.length === 0) continue;

    if (group.ruleType === GROUP_RULE_TYPES.SINGLE_200) {
      if (chosen.length > 1) {
        errors.push(`${group.name}: select at most one 200-mark subject.`);
      } else if (chosen.some((s) => s.marks !== 200)) {
        errors.push(`${group.name}: selected subject must be 200 marks.`);
      }
    } else if (group.ruleType === GROUP_RULE_TYPES.ONE_200_OR_TWO_100) {
      const has200 = chosen.some((s) => s.marks === 200);
      const all100 = chosen.every((s) => s.marks === 100);
      if (has200 && chosen.length > 1) {
        errors.push(`${group.name}: choose either one 200-mark subject or up to two 100-mark subjects.`);
      } else if (!all100 && !has200) {
        errors.push(`${group.name}: invalid subject combination.`);
      } else if (all100 && chosen.length > 2) {
        errors.push(`${group.name}: select at most two 100-mark subjects.`);
      }
    } else if (group.ruleType === GROUP_RULE_TYPES.SINGLE_100) {
      if (chosen.length > 1) {
        errors.push(`${group.name}: select at most one 100-mark subject.`);
      } else if (chosen.some((s) => s.marks !== 100)) {
        errors.push(`${group.name}: selected subject must be 100 marks.`);
      }
    }
  }

  const marks = subjects.reduce((sum, s) => sum + s.marks, 0);
  if (marks < MAX_OPTIONAL_MARKS) {
    errors.push(`Optional subjects must total exactly ${MAX_OPTIONAL_MARKS} marks (currently ${marks}).`);
  } else if (marks > MAX_OPTIONAL_MARKS) {
    errors.push(`Optional subjects cannot exceed ${MAX_OPTIONAL_MARKS} marks (currently ${marks}).`);
  }

  return {
    valid: errors.length === 0,
    marks,
    remainingMarks: MAX_OPTIONAL_MARKS - marks,
    errors,
  };
}

export function toggleOptionalSubject(selectedIds, subjectId) {
  const subject = findOptionalSubjectById(subjectId);
  if (!subject) {
    return { selectedIds, notice: 'Unknown optional subject.' };
  }
  if (selectedIds.includes(subjectId)) {
    return { selectedIds: selectedIds.filter((id) => id !== subjectId), notice: '' };
  }

  const group = OPTIONAL_GROUPS.find((g) => g.id === subject.groupId);
  const groupIds = new Set(group.subjects.map((s) => s.id));
  const inGroup = selectedIds.filter((id) => groupIds.has(id));
  const withoutGroup = selectedIds.filter((id) => !groupIds.has(id));
  let next;

  if (group.ruleType === GROUP_RULE_TYPES.ONE_200_OR_TWO_100) {
    if (subject.marks === 200) {
      next = [...withoutGroup, subjectId];
    } else {
      const has200 = inGroup.some((id) => findOptionalSubjectById(id)?.marks === 200);
      if (has200) {
        next = [...withoutGroup, subjectId];
      } else if (inGroup.length >= 2) {
        return {
          selectedIds,
          notice: `${group.name} allows up to two 100-mark subjects. Deselect one first.`,
        };
      } else {
        next = [...selectedIds, subjectId];
      }
    }
  } else {
    next = [...withoutGroup, subjectId];
  }

  const nextMarks = calculateOptionalMarks(next);
  if (nextMarks > MAX_OPTIONAL_MARKS) {
    return {
      selectedIds,
      notice: `Adding ${subject.title} (${subject.marks} marks) would exceed the ${MAX_OPTIONAL_MARKS}-mark optional total. Deselect another optional paper first.`,
    };
  }

  return { selectedIds: next, notice: '' };
}
