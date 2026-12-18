import { describe, expect, it } from 'vitest';
import {
  GROUP_RULE_TYPES,
  calculateOptionalMarks,
  toggleOptionalSubject,
  validateOptionalSelection,
} from './fpscSubjects';

// 200 (G1) + 200 (G2) + 100 (G3) + 100 (G4) = 600
const VALID_WITH_TWO_200S = [
  'international-relations',
  'physics',
  'public-administration',
  'history-usa',
];

// 200 (G1) + 100 + 100 (G2) + 100 (G3) + 100 (G4) = 600
const VALID_WITH_TWO_100S = [
  'international-relations',
  'applied-mathematics',
  'pure-mathematics',
  'public-administration',
  'history-usa',
];

describe('validateOptionalSelection', () => {
  it('accepts 600 marks with one 200-mark subject in Group I and one in Group II', () => {
    const result = validateOptionalSelection(VALID_WITH_TWO_200S);
    expect(result.valid).toBe(true);
    expect(result.marks).toBe(600);
    expect(result.remainingMarks).toBe(0);
    expect(result.errors).toEqual([]);
  });

  it('accepts 600 marks with two 100-mark subjects in Group II', () => {
    const result = validateOptionalSelection(VALID_WITH_TWO_100S);
    expect(result.valid).toBe(true);
    expect(result.marks).toBe(600);
    expect(result.errors).toEqual([]);
  });

  it('rejects fewer than 600 marks', () => {
    const result = validateOptionalSelection(['international-relations']);
    expect(result.valid).toBe(false);
    expect(result.marks).toBe(200);
    expect(result.remainingMarks).toBe(400);
    expect(result.errors.join(' ')).toMatch(/exactly 600 marks/i);
  });

  it('rejects totals over 600 marks', () => {
    const result = validateOptionalSelection([
      'international-relations',
      'physics',
      'public-administration',
      'history-usa',
      'gender-studies',
    ]);
    expect(result.valid).toBe(false);
    expect(result.marks).toBe(700);
    expect(result.errors.join(' ')).toMatch(/cannot exceed 600 marks/i);
  });

  it('rejects more than one subject in Group I', () => {
    const result = validateOptionalSelection(['international-relations', 'economics']);
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toMatch(/Group I/i);
  });

  it('rejects a 200-mark subject combined with a 100-mark subject in Group II', () => {
    const result = validateOptionalSelection(['physics', 'statistics']);
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toMatch(/Group II.*either one 200-mark subject or up to two 100/i);
  });

  it('rejects three 100-mark subjects in Group II', () => {
    const result = validateOptionalSelection([
      'applied-mathematics',
      'pure-mathematics',
      'statistics',
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toMatch(/Group II.*at most two 100-mark subjects/i);
  });

  it('rejects more than one subject in Groups III to VII', () => {
    const group3 = validateOptionalSelection(['public-administration', 'business-administration']);
    expect(group3.errors.join(' ')).toMatch(/Group III.*at most one 100-mark subject/i);

    const group5 = validateOptionalSelection(['gender-studies', 'urdu-literature']);
    expect(group5.errors.join(' ')).toMatch(/Group V.*at most one 100-mark subject/i);

    const group7 = validateOptionalSelection(['psychology', 'sociology']);
    expect(group7.errors.join(' ')).toMatch(/Group VII.*at most one 100-mark subject/i);
  });

  it('rejects duplicate and unknown subject ids', () => {
    const result = validateOptionalSelection([
      ...VALID_WITH_TWO_200S,
      'physics',
      'does-not-exist',
    ]);
    const joined = result.errors.join(' ');
    expect(result.valid).toBe(false);
    expect(joined).toMatch(/Duplicate/i);
    expect(joined).toMatch(/Unknown optional subject: does-not-exist/i);
  });

  it('calculates marks for known subjects only', () => {
    expect(calculateOptionalMarks(['international-relations', 'public-administration'])).toBe(300);
    expect(calculateOptionalMarks(['unknown-id'])).toBe(0);
    expect(calculateOptionalMarks([])).toBe(0);
  });

  it('exposes group rule types', () => {
    expect(GROUP_RULE_TYPES).toEqual({
      SINGLE_200: 'single-200',
      ONE_200_OR_TWO_100: 'one-200-or-two-100',
      SINGLE_100: 'single-100',
    });
  });
});

describe('toggleOptionalSubject', () => {
  it('replaces the selection inside a single-choice group', () => {
    const result = toggleOptionalSubject(['economics'], 'international-relations');
    expect(result.selectedIds).toEqual(['international-relations']);
    expect(result.notice).toBe('');
  });

  it('deselects an already selected subject', () => {
    const result = toggleOptionalSubject(['economics', 'physics'], 'physics');
    expect(result.selectedIds).toEqual(['economics']);
    expect(result.notice).toBe('');
  });

  it('replaces a Group II 200-mark subject when a 100-mark subject is picked', () => {
    const result = toggleOptionalSubject(['physics'], 'statistics');
    expect(result.selectedIds).toEqual(['statistics']);
    expect(result.notice).toBe('');
  });

  it('replaces two Group II 100-mark subjects when a 200-mark subject is picked', () => {
    const result = toggleOptionalSubject(
      ['applied-mathematics', 'pure-mathematics'],
      'chemistry'
    );
    expect(result.selectedIds).toEqual(['chemistry']);
    expect(result.notice).toBe('');
  });

  it('blocks a third 100-mark subject in Group II with a notice', () => {
    const before = ['applied-mathematics', 'pure-mathematics'];
    const result = toggleOptionalSubject(before, 'statistics');
    expect(result.selectedIds).toEqual(before);
    expect(result.notice).toMatch(/Group II/i);
  });

  it('blocks additions that would exceed 600 marks', () => {
    const before = [...VALID_WITH_TWO_100S];
    const result = toggleOptionalSubject(before, 'gender-studies');
    expect(result.selectedIds).toEqual(before);
    expect(result.notice).toMatch(/exceed the 600-mark/i);
  });

  it('ignores unknown subjects', () => {
    const result = toggleOptionalSubject(['economics'], 'nope');
    expect(result.selectedIds).toEqual(['economics']);
    expect(result.notice).toMatch(/Unknown/i);
  });
});
