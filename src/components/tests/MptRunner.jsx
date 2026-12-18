import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flag,
  RotateCcw,
  Save,
} from 'lucide-react';
import { getGrandTestExam } from '../../services/grandTestService';
import {
  clearExamProgress,
  getMptExam,
  getWeakSubjectIds,
  loadAutosavedExam,
  recordWeakAreas,
  saveExamProgress,
  scoreAttempt,
} from '../../services/testService';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { StateView } from '../ui/StateView';
import styles from './MptRunner.module.css';

function formatTimer(totalSeconds) {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export function MptRunner({ onExit, examType = 'mpt', selectedOptionalIds = [] }) {
  const isGrand = examType === 'grand';
  const examLabel = isGrand ? 'Grand Test' : 'MPT';

  const [exam, setExam] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [flaggedIds, setFlaggedIds] = useState([]);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [paletteSection, setPaletteSection] = useState('all');
  const [result, setResult] = useState(null);
  const [lastSavedAt, setLastSavedAt] = useState(null);

  const loadExam = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const res = isGrand
        ? await getGrandTestExam({
            selectedOptionalIds,
            weakSubjectIds: getWeakSubjectIds(),
          })
        : await getMptExam();
      const loadedExam = res.data;
      setExam(loadedExam);

      const saved = loadAutosavedExam(examType);
      if (saved && !saved.submitted) {
        setAnswers(saved.answers || {});
        setFlaggedIds(saved.flaggedIds || []);
        setCurrentIndex(saved.currentIndex || 0);
        setSecondsLeft(
          typeof saved.secondsLeft === 'number'
            ? saved.secondsLeft
            : loadedExam.rules.durationMinutes * 60
        );
      } else {
        setSecondsLeft(loadedExam.rules.durationMinutes * 60);
      }
      setStatus('ready');
    } catch (err) {
      setError(err.message || `Could not load ${examLabel} exam.`);
      setStatus('error');
    }
  }, [examType, examLabel, isGrand, selectedOptionalIds]);

  useEffect(() => {
    loadExam();
  }, [loadExam]);

  const handleSubmitExam = useCallback(
    (autoSubmitted = false) => {
      if (!exam || result) return;
      const scored = scoreAttempt(exam.questions, answers, exam.rules);
      if (isGrand) {
        recordWeakAreas({ subjectIds: scored.weakAreas.map((sec) => sec.id) });
      } else {
        recordWeakAreas({ sectionIds: scored.weakAreas.map((sec) => sec.id) });
      }
      setResult({ ...scored, autoSubmitted });
      clearExamProgress(examType);
    },
    [exam, answers, result, isGrand, examType]
  );

  // Countdown timer + auto-submit at 0
  useEffect(() => {
    if (status !== 'ready' || result) return undefined;

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [status, result]);

  useEffect(() => {
    if (status === 'ready' && !result && secondsLeft === 0) {
      handleSubmitExam(true);
    }
  }, [status, result, secondsLeft, handleSubmitExam]);

  // Autosave whenever answers, flags, index, or time changes
  useEffect(() => {
    if (status !== 'ready' || result) return;
    saveExamProgress(examType, {
      answers,
      flaggedIds,
      currentIndex,
      secondsLeft,
      submitted: false,
    });
    setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  }, [status, result, answers, flaggedIds, currentIndex, secondsLeft, examType]);

  const paletteQuestions = useMemo(() => {
    if (!exam) return [];
    if (paletteSection === 'all') return exam.questions;
    return exam.questions.filter((q) => q.sectionId === paletteSection);
  }, [exam, paletteSection]);

  if (status === 'loading') {
    return (
      <StateView
        status="loading"
        title={isGrand ? 'Preparing Grand Test...' : 'Preparing 200-MCQ MPT Simulator...'}
      />
    );
  }
  if (status === 'error') return <StateView status="error" message={error} onRetry={loadExam} />;

  const totalQuestions = exam.questions.length;
  const currentQuestion = exam.questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const isFlagged = currentQuestion && flaggedIds.includes(currentQuestion.id);

  const handleSelectOption = (optionIdx) => {
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optionIdx }));
  };

  const handleToggleFlag = () => {
    setFlaggedIds((prev) =>
      prev.includes(currentQuestion.id)
        ? prev.filter((id) => id !== currentQuestion.id)
        : [...prev, currentQuestion.id]
    );
  };

  const handleRestart = () => {
    clearExamProgress(examType);
    setAnswers({});
    setFlaggedIds([]);
    setCurrentIndex(0);
    setSecondsLeft(exam.rules.durationMinutes * 60);
    setResult(null);
  };

  if (result) {
    return (
      <div className={styles.resultWrap}>
        <Card accent={result.passed ? 'teal' : 'coral'} className={styles.resultCard}>
          <div className={styles.resultTop}>
            <div>
              <Badge tone={result.passed ? 'teal' : 'coral'}>
                {result.passed
                  ? isGrand
                    ? 'Passed Grand Test'
                    : 'Passed MPT Threshold'
                  : isGrand
                    ? 'Below Grand Test Pass Mark'
                    : 'Below Pass Mark'}
              </Badge>
              <h1 className={styles.resultTitle}>
                Score: {result.totalScore} / {result.totalPossible}
              </h1>
              <p className={styles.resultSub}>
                Pass mark: {result.passMark} • Attempted: {result.totalAttempted} / {totalQuestions}
                {result.autoSubmitted ? ' • Auto-submitted when timer ended' : ''}
              </p>
            </div>
            <div className={styles.resultActions}>
              <Button variant="secondary" size="sm" onClick={handleRestart}>
                <RotateCcw size={15} aria-hidden="true" />
                Retake {examLabel}
              </Button>
              <Button variant="ghost" size="sm" onClick={onExit}>
                Back to Tests
              </Button>
            </div>
          </div>

          <h2 className={styles.sectionHeading}>Section Breakdown</h2>
          <div className={styles.sectionGrid}>
            {result.sections.map((sec) => (
              <div key={sec.id} className={styles.secBox}>
                <div className={styles.secRow}>
                  <strong>{sec.name}</strong>
                  <span>
                    {sec.score} / {sec.total} ({sec.percent}%)
                  </span>
                </div>
                <div className={styles.secTrack}>
                  <div
                    className={`${styles.secFill} ${
                      sec.percent < exam.rules.weakAreaThresholdPercent ? styles.secWeak : ''
                    }`}
                    style={{ width: `${sec.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className={styles.weakBox}>
            <div className={styles.weakHeader}>
              <AlertCircle size={18} color="#B83D19" aria-hidden="true" />
              <h2 className={styles.sectionHeading}>
                Weak Areas ({result.weakAreas.length})
              </h2>
            </div>
            {result.weakAreas.length === 0 ? (
              <p className={styles.weakNote}>
                All sections met the {exam.rules.weakAreaThresholdPercent}% threshold. Keep
                drilling timed sets to widen your margin.
              </p>
            ) : (
              <ul className={styles.weakList}>
                {result.weakAreas.map((sec) => (
                  <li key={sec.id}>
                    <strong>{sec.name}</strong> ({sec.score}/{sec.total} — {sec.percent}%):
                    {isGrand
                      ? ' This subject will receive extra questions next time.'
                      : ' Prioritize foundational lessons and targeted MCQs in this section.'}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className={styles.runnerLayout}>
      {/* Top Status Bar */}
      <div className={styles.statusBar}>
        <div className={styles.statusLeft}>
          <Button variant="ghost" size="sm" onClick={onExit}>
            <ArrowLeft size={15} aria-hidden="true" />
            Exit
          </Button>
          <span className={styles.examTitle}>{exam.rules.title}</span>
        </div>

        <div className={styles.statusRight}>
          {lastSavedAt && (
            <span className={styles.autosaveBadge}>
              <Save size={14} aria-hidden="true" />
              Autosaved {lastSavedAt}
            </span>
          )}
          <span
            className={`${styles.timerPill} ${secondsLeft < 600 ? styles.timerUrgent : ''}`}
            aria-live="off"
          >
            <Clock size={15} aria-hidden="true" />
            {formatTimer(secondsLeft)}
          </span>
          <Button variant="primary" size="sm" onClick={() => handleSubmitExam(false)}>
            <CheckCircle2 size={15} aria-hidden="true" />
            Submit ({answeredCount}/{totalQuestions})
          </Button>
        </div>
      </div>

      <div className={styles.workspaceGrid}>
        {/* Question Card */}
        <Card accent="teal" className={styles.questionCard}>
          <div className={styles.qHeader}>
            <div className={styles.qMeta}>
              <Badge tone="teal">{currentQuestion.sectionName}</Badge>
              <span className={styles.qCounter}>
                Question {currentQuestion.number} of {totalQuestions}
              </span>
            </div>
            <Button
              type="button"
              variant={isFlagged ? 'accent' : 'secondary'}
              size="sm"
              onClick={handleToggleFlag}
              aria-pressed={isFlagged}
            >
              <Flag size={15} aria-hidden="true" />
              {isFlagged ? 'Flagged' : 'Flag'}
            </Button>
          </div>

          <h2
            className={`${styles.qPrompt} ${currentQuestion.isUrdu ? 'urduText' : ''}`}
            lang={currentQuestion.isUrdu ? 'ur' : undefined}
            dir={currentQuestion.isUrdu ? 'rtl' : undefined}
          >
            {currentQuestion.prompt}
          </h2>

          <div className={styles.optionsList} role="radiogroup" aria-label="Answer choices">
            {currentQuestion.options.map((opt, idx) => {
              const selected = answers[currentQuestion.id] === idx;
              return (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => handleSelectOption(idx)}
                  className={`${styles.optionBtn} ${selected ? styles.optionSelected : ''}`}
                >
                  <span className={styles.optionLetter}>{String.fromCharCode(65 + idx)}</span>
                  <span
                    className={`${styles.optionText} ${currentQuestion.isUrdu ? 'urduText' : ''}`}
                    lang={currentQuestion.isUrdu ? 'ur' : undefined}
                    dir={currentQuestion.isUrdu ? 'rtl' : undefined}
                  >
                    {opt}
                  </span>
                </button>
              );
            })}
          </div>

          <div className={styles.navControls}>
            <Button
              variant="secondary"
              size="md"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Previous
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={currentIndex === totalQuestions - 1}
              onClick={() => setCurrentIndex((i) => Math.min(totalQuestions - 1, i + 1))}
            >
              Next
              <ArrowRight size={16} aria-hidden="true" />
            </Button>
          </div>
        </Card>

        {/* Question Palette */}
        <Card className={styles.paletteCard}>
          <div className={styles.paletteHeader}>
            <h2 className={styles.paletteTitle}>Question Palette</h2>
            <select
              aria-label="Filter palette by section"
              value={paletteSection}
              onChange={(e) => setPaletteSection(e.target.value)}
              className={styles.sectionSelect}
            >
              <option value="all">All {totalQuestions} MCQs</option>
              {exam.rules.sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.count})
                </option>
              ))}
            </select>
          </div>

          <div className={styles.legend}>
            <span><i className={`${styles.dot} ${styles.dotAnswered}`} /> Answered ({answeredCount})</span>
            <span><i className={`${styles.dot} ${styles.dotFlagged}`} /> Flagged ({flaggedIds.length})</span>
            <span><i className={styles.dot} /> Unanswered</span>
          </div>

          <div className={styles.paletteGrid}>
            {paletteQuestions.map((q) => {
              const qIdx = q.number - 1;
              const isCurrent = qIdx === currentIndex;
              const isAns = answers[q.id] !== undefined;
              const isFlag = flaggedIds.includes(q.id);

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(qIdx)}
                  aria-label={`Question ${q.number}${isAns ? ', answered' : ''}${isFlag ? ', flagged' : ''}`}
                  className={`${styles.pBtn} ${isAns ? styles.pAnswered : ''} ${
                    isFlag ? styles.pFlagged : ''
                  } ${isCurrent ? styles.pCurrent : ''}`}
                >
                  {q.number}
                </button>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
