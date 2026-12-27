import { useEffect, useState } from 'react';
import { Bookmark, Calendar, CheckCircle2, Globe, XCircle } from 'lucide-react';
import { getCurrentAffairsArticles } from '../../services/studyLibraryService';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { StateView } from '../ui/StateView';
import styles from './CurrentAffairsView.module.css';

export function CurrentAffairsView({ bookmarkedIds = [], onToggleBookmark, onRecordMistake }) {
  const [articles, setArticles] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [answers, setAnswers] = useState({});

  const loadArticles = async () => {
    setStatus('loading');
    setError('');
    try {
      const res = await getCurrentAffairsArticles();
      setArticles(res.data);
      if (res.data.length > 0 && !expandedId) {
        setExpandedId(res.data[0].id);
      }
      setStatus(res.data.length === 0 ? 'empty' : 'ready');
    } catch (err) {
      setError(err.message || 'Could not load current affairs briefings.');
      setStatus('error');
    }
  };

  useEffect(() => {
    loadArticles();
  }, []);

  if (status === 'loading') return <StateView status="loading" title="Loading current affairs..." />;
  if (status === 'error') return <StateView status="error" message={error} onRetry={loadArticles} />;
  if (status === 'empty')
    return (
      <StateView
        status="empty"
        title="Current affairs are not available yet"
        message="Current affairs appear here once official dated sources are in the database."
      />
    );

  const handleAnswer = (article, mcq, optionIdx) => {
    if (answers[mcq.id] !== undefined) return;
    setAnswers((prev) => ({ ...prev, [mcq.id]: optionIdx }));

    if (optionIdx !== mcq.correctIndex && onRecordMistake) {
      onRecordMistake({
        questionId: mcq.id,
        sourceLabel: `Current Affairs • ${article.source} (${article.date})`,
        prompt: mcq.prompt,
        chosenOption: mcq.options[optionIdx],
        correctOption: mcq.options[mcq.correctIndex],
        explanation: mcq.explanation,
      });
    }
  };

  return (
    <div className={styles.stack}>
      {articles.map((article) => {
        const isBookmarked = bookmarkedIds.includes(article.id);
        const showMcqs = expandedId === article.id;

        return (
          <Card key={article.id} accent="teal" className={styles.articleCard}>
            <div className={styles.headerRow}>
              <div className={styles.metaGroup}>
                <Badge tone="teal">{article.category}</Badge>
                <span className={styles.metaItem}>
                  <Globe size={14} aria-hidden="true" />
                  <strong>Source:</strong> {article.source}
                </span>
                <span className={styles.metaItem}>
                  <Calendar size={14} aria-hidden="true" />
                  <strong>Date:</strong> {article.date}
                </span>
              </div>

              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  onToggleBookmark({
                    id: article.id,
                    type: 'Current Affairs',
                    title: article.title,
                    subtitle: `${article.source} • ${article.date}`,
                  })
                }
              >
                <Bookmark
                  size={15}
                  fill={isBookmarked ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
                {isBookmarked ? 'Bookmarked' : 'Bookmark'}
              </Button>
            </div>

            <h2 className={styles.title}>{article.title}</h2>
            <p className={styles.summary}>{article.summary}</p>

            <ul className={styles.angles}>
              {(article.keyAngles || []).map((angle) => (
                <li key={angle}>{angle}</li>
              ))}
            </ul>

            {(article.mcqs || []).length > 0 && (
              <div className={styles.mcqToggleRow}>
                <Button
                  variant={showMcqs ? 'secondary' : 'primary'}
                  size="sm"
                  onClick={() => setExpandedId(showMcqs ? null : article.id)}
                >
                  {showMcqs ? 'Hide MCQs' : `Practice ${(article.mcqs || []).length} MCQs`}
                </Button>
              </div>
            )}

            {showMcqs && (
              <div className={styles.mcqList}>
                {(article.mcqs || []).map((mcq, idx) => {
                  const chosen = answers[mcq.id];
                  const answered = chosen !== undefined;
                  const isCorrect = chosen === mcq.correctIndex;

                  return (
                    <div key={mcq.id} className={styles.mcqItem}>
                      <p className={styles.mcqPrompt}>
                        {idx + 1}. {mcq.prompt}
                      </p>
                      <div className={styles.mcqOptions}>
                        {mcq.options.map((opt, optIdx) => {
                          const isPicked = chosen === optIdx;
                          const isRightOpt = answered && optIdx === mcq.correctIndex;
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={answered}
                              onClick={() => handleAnswer(article, mcq, optIdx)}
                              className={`${styles.mcqBtn} ${
                                isRightOpt
                                  ? styles.optCorrect
                                  : isPicked && !isCorrect
                                    ? styles.optWrong
                                    : ''
                              }`}
                            >
                              <span>{opt}</span>
                              {isRightOpt && <CheckCircle2 size={15} aria-hidden="true" />}
                              {isPicked && !isCorrect && <XCircle size={15} aria-hidden="true" />}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <p className={styles.mcqExplain}>
                          <strong>{isCorrect ? 'Correct:' : 'Logged to Mistake Notebook:'}</strong>{' '}
                          {mcq.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
