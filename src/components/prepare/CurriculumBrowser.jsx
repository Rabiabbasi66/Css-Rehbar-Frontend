import { useEffect, useState } from 'react';
import { ArrowLeft, Bookmark, CheckCircle2, ChevronRight, XCircle } from 'lucide-react';
import { getCurriculum } from '../../services/studyLibraryService';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { StateView } from '../ui/StateView';
import styles from './CurriculumBrowser.module.css';

export function CurriculumBrowser({ bookmarkedIds = [], onToggleBookmark, onRecordMistake }) {
  const [subjects, setSubjects] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');

  const [selectedSubjectId, setSelectedSubjectId] = useState(null);
  const [selectedTopicId, setSelectedTopicId] = useState(null);
  const [selectedLessonId, setSelectedLessonId] = useState(null);
  const [showQuiz, setShowQuiz] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState({});

  const loadCurriculum = async () => {
    setStatus('loading');
    setError('');
    try {
      const res = await getCurriculum();
      setSubjects(res.data);
      if (res.data.length > 0 && !selectedSubjectId) {
        setSelectedSubjectId(res.data[0].id);
      }
      setStatus(res.data.length === 0 ? 'empty' : 'ready');
    } catch (err) {
      setError(err.message || 'Could not load curriculum.');
      setStatus('error');
    }
  };

  useEffect(() => {
    loadCurriculum();
  }, []);

  if (status === 'loading') return <StateView status="loading" title="Loading subjects and lessons..." />;
  if (status === 'error') return <StateView status="error" message={error} onRetry={loadCurriculum} />;
  if (status === 'empty') return <StateView status="empty" title="No curriculum subjects available" />;

  const activeSubject = subjects.find((s) => s.id === selectedSubjectId) || subjects[0];
  const activeTopic = activeSubject?.topics.find((t) => t.id === selectedTopicId) || null;
  const activeLesson = activeTopic?.lessons.find((l) => l.id === selectedLessonId) || null;

  const handleSelectSubject = (subjId) => {
    setSelectedSubjectId(subjId);
    setSelectedTopicId(null);
    setSelectedLessonId(null);
    setShowQuiz(false);
    setQuizAnswers({});
  };

  const handleSelectTopic = (topicId) => {
    setSelectedTopicId(topicId);
    setSelectedLessonId(null);
    setShowQuiz(false);
    setQuizAnswers({});
  };

  const handleSelectLesson = (lessonId) => {
    setSelectedLessonId(lessonId);
    setShowQuiz(false);
    setQuizAnswers({});
  };

  const handleAnswerQuiz = (question, optionIdx) => {
    if (quizAnswers[question.id] !== undefined) return;
    setQuizAnswers((prev) => ({ ...prev, [question.id]: optionIdx }));

    if (optionIdx !== question.correctIndex && onRecordMistake) {
      onRecordMistake({
        questionId: question.id,
        sourceLabel: `${activeSubject.title} • ${activeLesson.title}`,
        prompt: question.prompt,
        chosenOption: question.options[optionIdx],
        correctOption: question.options[question.correctIndex],
        explanation: question.explanation,
      });
    }
  };

  const isLessonBookmarked = activeLesson && bookmarkedIds.includes(activeLesson.id);

  return (
    <div className={styles.layout}>
      {/* Subject Rail */}
      <aside className={styles.subjectRail} aria-label="Subjects">
        <h2 className={styles.railTitle}>Subjects</h2>
        <div className={styles.subjectList}>
          {subjects.map((subj) => (
            <button
              key={subj.id}
              type="button"
              onClick={() => handleSelectSubject(subj.id)}
              className={`${styles.subjectItem} ${activeSubject.id === subj.id ? styles.subjectItemActive : ''}`}
            >
              <span className={styles.subjectCode}>{subj.code}</span>
              <span>{subj.title}</span>
            </button>
          ))}
        </div>
      </aside>

      {/* Topic > Lesson > Quiz Panel */}
      <div className={styles.mainPanel}>
        {/* Breadcrumb */}
        <nav className={styles.breadcrumb} aria-label="Curriculum path">
          <button
            type="button"
            className={styles.crumbBtn}
            onClick={() => {
              setSelectedTopicId(null);
              setSelectedLessonId(null);
              setShowQuiz(false);
            }}
          >
            {activeSubject.title}
          </button>
          {activeTopic && (
            <>
              <ChevronRight size={15} aria-hidden="true" />
              <button
                type="button"
                className={styles.crumbBtn}
                onClick={() => {
                  setSelectedLessonId(null);
                  setShowQuiz(false);
                }}
              >
                {activeTopic.title}
              </button>
            </>
          )}
          {activeLesson && (
            <>
              <ChevronRight size={15} aria-hidden="true" />
              <span className={styles.crumbCurrent}>
                {showQuiz ? 'Lesson Quiz' : activeLesson.title}
              </span>
            </>
          )}
        </nav>

        {/* Level 1: Topics inside Subject */}
        {!activeTopic && (
          <div className={styles.listStack}>
            <h2 className={styles.panelHeading}>{activeSubject.title} — Topics</h2>
            {activeSubject.topics.map((topic) => (
              <Card key={topic.id} interactive className={styles.rowCard}>
                <div className={styles.rowBetween}>
                  <div>
                    <h3 className={styles.rowTitle}>{topic.title}</h3>
                    <p className={styles.rowMeta}>
                      {topic.lessonState === 'ai_draft' && 'AI draft lesson • '}
                      {topic.lessonState === 'not_found' && 'No lesson yet - sources missing • '}
                      {topic.lessonState === 'none' && 'No lesson yet - sources missing • '}
                      {topic.lessons.length} lesson(s)
                      {topic.status === 'draft' ? ' • official syllabus' : ''}
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => handleSelectTopic(topic.id)}>
                    Open Topic
                    <ChevronRight size={16} aria-hidden="true" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Level 2: Lessons inside Topic */}
        {activeTopic && !activeLesson && (
          <div className={styles.listStack}>
            <div className={styles.rowBetween}>
              <h2 className={styles.panelHeading}>{activeTopic.title}</h2>
              <Button variant="ghost" size="sm" onClick={() => setSelectedTopicId(null)}>
                <ArrowLeft size={15} aria-hidden="true" />
                All Topics
              </Button>
            </div>
            {activeTopic.lessons.map((lesson) => (
              <Card key={lesson.id} interactive className={styles.rowCard}>
                <div className={styles.rowBetween}>
                  <div>
                    <h3 className={styles.rowTitle}>{lesson.title}</h3>
                    <p className={styles.rowMeta}>
                      {lesson.duration} • {lesson.quiz.length} quiz question(s)
                    </p>
                  </div>
                  <Button variant="primary" size="sm" onClick={() => handleSelectLesson(lesson.id)}>
                    Read Lesson
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Level 3: Lesson Content */}
        {activeLesson && !showQuiz && (
          <Card accent="teal" className={styles.lessonCard}>
            <div className={styles.rowBetween}>
              <div className={styles.lessonBadges}>
                <Badge tone={activeLesson.noteStatus === 'ai_draft' ? 'marigold' : 'teal'}>
                  {activeLesson.duration}
                </Badge>
                {activeLesson.noteStatus === 'ai_draft' && (
                  <Badge tone="marigold">AI draft - not human checked</Badge>
                )}
                {activeLesson.needsScholarReview && (
                  <Badge tone="marigold">Needs scholar review</Badge>
                )}
                {activeLesson.mayBeOutdated && (
                  <Badge tone="marigold">May be outdated</Badge>
                )}
              </div>
              <div className={styles.lessonActions}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    onToggleBookmark({
                      id: activeLesson.id,
                      type: 'Lesson',
                      title: activeLesson.title,
                      subtitle: `${activeSubject.title} • ${activeTopic.title}`,
                    })
                  }
                >
                  <Bookmark
                    size={15}
                    fill={isLessonBookmarked ? 'currentColor' : 'none'}
                    aria-hidden="true"
                  />
                  {isLessonBookmarked ? 'Bookmarked' : 'Bookmark'}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setSelectedLessonId(null)}>
                  <ArrowLeft size={15} aria-hidden="true" />
                  Back
                </Button>
              </div>
            </div>

            <h2 className={styles.lessonTitle}>{activeLesson.title}</h2>
            <p className={styles.lessonSummary}>{activeLesson.summary}</p>

            <h3 className={styles.subHeading}>Key Exam Takeaways</h3>
            <ul className={styles.keyPoints}>
              {activeLesson.keyPoints.map((pt) => (
                <li key={pt}>{pt}</li>
              ))}
            </ul>

            {activeLesson.freshnessNote && (
              <p className={styles.freshnessNote}>{activeLesson.freshnessNote}</p>
            )}

            {Array.isArray(activeLesson.sources) && activeLesson.sources.length > 0 && (
              <>
                <h3 className={styles.subHeading}>Sources</h3>
                <ul className={styles.sourcesList}>
                  {activeLesson.sources.map((source, index) => (
                    <li key={index}>
                      {source.title}
                      {source.year ? ` (${source.year})` : ''}
                    </li>
                  ))}
                </ul>
              </>
            )}

            {activeLesson.quiz.length > 0 && (
              <div className={styles.lessonFooter}>
                <Button variant="primary" size="md" onClick={() => setShowQuiz(true)}>
                  Take Lesson Quiz ({activeLesson.quiz.length} Questions)
                  <ChevronRight size={16} aria-hidden="true" />
                </Button>
              </div>
            )}
          </Card>
        )}

        {/* Level 4: Lesson Quiz */}
        {activeLesson && showQuiz && (
          <Card accent="marigold" className={styles.lessonCard}>
            <div className={styles.rowBetween}>
              <Badge tone="marigold">Lesson Quiz</Badge>
              <Button variant="ghost" size="sm" onClick={() => setShowQuiz(false)}>
                <ArrowLeft size={15} aria-hidden="true" />
                Back to Lesson
              </Button>
            </div>
            <h2 className={styles.lessonTitle}>{activeLesson.title}</h2>

            <div className={styles.quizList}>
              {activeLesson.quiz.map((q, idx) => {
                const chosen = quizAnswers[q.id];
                const answered = chosen !== undefined;
                const isCorrect = chosen === q.correctIndex;

                return (
                  <div key={q.id} className={styles.quizItem}>
                    <p className={styles.quizPrompt}>
                      {idx + 1}. {q.prompt}
                    </p>
                    <div className={styles.quizOptions}>
                      {q.options.map((opt, optIdx) => {
                        const isPicked = chosen === optIdx;
                        const isRightOpt = answered && optIdx === q.correctIndex;
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={answered}
                            onClick={() => handleAnswerQuiz(q, optIdx)}
                            className={`${styles.quizOptionBtn} ${
                              isRightOpt
                                ? styles.optionCorrect
                                : isPicked && !isCorrect
                                  ? styles.optionWrong
                                  : ''
                            }`}
                          >
                            <span>{opt}</span>
                            {isRightOpt && <CheckCircle2 size={16} aria-hidden="true" />}
                            {isPicked && !isCorrect && <XCircle size={16} aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <p className={styles.quizExplain}>
                        <strong>{isCorrect ? 'Correct:' : 'Added to Mistake Notebook:'}</strong>{' '}
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
