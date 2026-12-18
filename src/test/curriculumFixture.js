export const CURRICULUM_FIXTURE = [
  {
    id: 'pakistan-affairs',
    code: 'CE-05',
    title: 'Pakistan Affairs',
    topics: [
      {
        id: 'pa-constitutional',
        title: 'Constitutional Evolution & 1973 Constitution',
        lessons: [
          {
            id: 'pa-lesson-1',
            title: 'From Objectives Resolution (1949) to the 1973 Constitution',
            duration: '18 min read',
            summary: 'Constitutional milestones.',
            keyPoints: ['Objectives Resolution (March 1949).'],
            quiz: [
              {
                id: 'pa-q1',
                prompt: 'Which constitutional document introduced a bicameral legislature in Pakistan?',
                options: ['1956 Constitution', '1962 Constitution', '1973 Constitution'],
                correctIndex: 2,
                explanation: 'The 1973 Constitution created the Senate.',
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'english-precis',
    code: 'CE-02',
    title: 'English Precis & Composition',
    topics: [],
  },
  {
    id: 'general-science-ability',
    code: 'CE-03',
    title: 'General Science & Ability',
    topics: [],
  },
];

export function makeCurriculumFetch() {
  return async (url) => {
    if (String(url).endsWith('/api/curriculum')) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ subjects: CURRICULUM_FIXTURE }),
      };
    }
    throw new Error(`Unexpected fetch in test: ${url}`);
  };
}
