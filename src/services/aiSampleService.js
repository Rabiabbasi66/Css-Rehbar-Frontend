import { simulateRequest } from './apiClient';

/**
 * SAMPLE AI & WRITING FEEDBACK SERVICE — No API keys, sample responses only.
 * Replace with backend AI endpoints when connected.
 */

const SAMPLE_QA_KB = [
  {
    keywords: ['18th', 'amendment', 'federalism', 'nfc', 'constitution'],
    answer:
      'The 18th Constitutional Amendment (2010) omitted the Concurrent Legislative List, devolving 47 subjects to the provinces, strengthened the Council of Common Interests (CCI), and barred future NFC awards from reducing provincial shares below the previous award.',
    sources: [
      'Constitution of Pakistan (1973), Article 160 & Fourth Schedule',
      'FPSC Pakistan Affairs (CE-05) Core Syllabus',
    ],
  },
  {
    keywords: ['indus', 'water', 'treaty', 'river', 'climate'],
    answer:
      'Under the Indus Waters Treaty (1960), India has exclusive use of the three Eastern rivers (Ravi, Beas, Sutlej) while Pakistan receives the three Western rivers (Indus, Jhelum, Chenab). For CSS answers, pair treaty mechanics with domestic storage gaps and irrigation efficiency.',
    sources: [
      'Indus Waters Treaty (1960) — World Bank Archive Summary',
      'Ministry of Water Resources / IRSA Brief',
    ],
  },
  {
    keywords: ['precis', 'summary', 'english', 'word'],
    answer:
      'A standard CSS precis condenses the passage to roughly one-third of its original length, uses objective third-person indirect speech, avoids examples or personal commentary, and includes a concise title.',
    sources: [
      'FPSC English Precis & Composition (CE-02) Guidelines',
      'Exploring the World of English — Reference Rules',
    ],
  },
];

export async function askSampleAi(question) {
  return simulateRequest(() => {
    const q = (question || '').trim().toLowerCase();
    if (!q) {
      throw new Error('Please enter a question first.');
    }

    const match = SAMPLE_QA_KB.find((entry) =>
      entry.keywords.some((kw) => q.includes(kw))
    );

    if (match) {
      return {
        id: `ai-msg-${Date.now()}`,
        answer: match.answer,
        sources: match.sources,
        isSample: true,
      };
    }

    return {
      id: `ai-msg-${Date.now()}`,
      answer:
        'Sample response: Structure your CSS answer with a concise 2-sentence thesis, 3–4 thematic headings supported by constitutional or empirical references, and a realistic policy recommendation.',
      sources: [
        'CSS Rehbar Sample Knowledge Base',
        'FPSC Past Paper Marking Guidelines',
      ],
      isSample: true,
    };
  });
}

export async function reportWrongAiAnswer({ messageId, reason }) {
  return simulateRequest(
    () => ({
      messageId,
      reason: reason || 'Inaccurate or incomplete explanation',
      reportedAt: new Date().toISOString(),
    }),
    { delayMs: 140 }
  );
}

export async function evaluateSampleWriting({ mode, text }) {
  return simulateRequest(() => {
    const trimmed = (text || '').trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    if (words < 15) {
      throw new Error('Please write at least 15 words to receive sample feedback.');
    }

    if (mode === 'precis') {
      const targetRange = '100–120 words (for a ~330-word passage)';
      return {
        officialLabel: 'Practice Feedback Only — Not an official FPSC score',
        wordCount: words,
        indicativeBand: words >= 80 && words <= 140 ? 'On Target Range' : 'Check Word Limit',
        strengths: [
          'Draft submitted in clean paragraph form.',
          `Current word count: ${words} words (typical CSS precis target: ${targetRange}).`,
        ],
        improvements: [
          'Verify all sentences use third-person indirect speech and consistent past tense.',
          'Remove illustrative examples or parenthetical remarks to tighten condensation.',
        ],
      };
    }

    return {
      officialLabel: 'Practice Feedback Only — Not an official FPSC score',
      wordCount: words,
      indicativeBand: words >= 60 ? 'Structured Draft' : 'Needs Expansion',
      strengths: [
        'Clear attempt at analytical framing.',
        `Word count reviewed: ${words} words.`,
      ],
      improvements: [
        'State a single, arguable thesis in the opening paragraph before listing causes.',
        'Support each body paragraph with one concrete Pakistan policy example or institutional reference.',
      ],
    };
  });
}
