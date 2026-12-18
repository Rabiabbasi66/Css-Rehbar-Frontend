import { useEffect, useState } from 'react';
import { ArrowRight, SkipForward } from 'lucide-react';
import { getLevelTestQuestions } from '../../services/studyPlanService';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { StateView } from '../ui/StateView';
import styles from './LevelTest.module.css';

export function LevelTest({ onSubmit, onSkip, busy = false }) {
  const [questions, setQuestions] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState({});

  const loadQuestions = async () => {
    setStatus('loading');
    setError('');
    try {
      const res = await getLevelTestQuestions();
      setQuestions(res.data);
      setStatus(res.data.length === 0 ? 'empty' : 'ready');
    } catch (err) {
      setError(err.message || 'Could not load level test.');
      setStatus('error');
    }
  };

  useEffect(() => {
    loadQuestions();
  }, []);

  const handleSelect = (qId, optionIdx) => {
    setAnswers((prev) => ({ ...prev, [qId]: optionIdx }));
  };

  const answeredCount = Object.keys(answers).length;

  return (
    <div className={styles.wrapper}>
      <Card accent="marigold" className={styles.card}>
        <div className={styles.header}>
          <div>
            <Badge tone="marigold">Step 2 of 2 • Optional Diagnostic</Badge>
            <h1 className={styles.title}>Quick baseline level check</h1>
            <p className={styles.subtitle}>
              Answer 4 short CSS questions to calibrate your starting level, or skip straight to
              your study dashboard.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onSkip}
            disabled={busy}
          >
            <SkipForward size={16} aria-hidden="true" />
            Skip for now
          </Button>
        </div>

        {status === 'loading' && <StateView status="loading" title="Loading diagnostic questions..." />}
        {status === 'error' && <StateView status="error" message={error} onRetry={loadQuestions} />}
        {status === 'empty' && (
          <StateView
            status="empty"
            title="No diagnostic questions available"
            actionLabel="Continue to Dashboard"
            onRetry={onSkip}
          />
        )}

        {status === 'ready' && (
          <div className={styles.questionsList}>
            {questions.map((q, index) => (
              <fieldset key={q.id} className={styles.questionBlock}>
                <legend className={styles.questionLegend}>
                  <span className={styles.qIndex}>{index + 1}.</span>
                  <span>
                    <span className={styles.qArea}>{q.area}:</span> {q.prompt}
                  </span>
                </legend>
                <div className={styles.optionsGrid}>
                  {q.options.map((opt, optIdx) => {
                    const checked = answers[q.id] === optIdx;
                    return (
                      <label
                        key={opt}
                        className={`${styles.optionLabel} ${checked ? styles.optionSelected : ''}`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={checked}
                          onChange={() => handleSelect(q.id, optIdx)}
                          className={styles.radioInput}
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}

            <div className={styles.footer}>
              <span className={styles.countText}>
                Answered {answeredCount} of {questions.length}
              </span>
              <div className={styles.footerActions}>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={onSkip}
                  disabled={busy}
                >
                  Skip
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => onSubmit(answers)}
                  disabled={busy}
                >
                  {busy ? 'Calculating...' : 'Finish & Open Dashboard'}
                  <ArrowRight size={17} aria-hidden="true" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
