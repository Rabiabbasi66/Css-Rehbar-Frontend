import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import {
  autosaveTestAttempt,
  clockSkewFromServer,
  computeRemainingSeconds,
  formatTimer,
  startTestAttempt,
  submitTestAttempt,
} from '../../services/testService';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { StateView } from '../ui/StateView';
import styles from './MptRunner.module.css';

function formatSavedTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function MptRunner({ onExit, examType = 'mpt' }) {
  const isGrand = examType === 'grand';
  const examLabel = isGrand ? 'Grand Test' : 'MPT';

  const [attempt, setAttempt] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [errorDetails, setErrorDetails] = useState(null);
  const [resumed, setResumed] = useState(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [flaggedIds, setFlaggedIds] = useState([]);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [clockSkewMs, setClockSkewMs] = useState(0);
  const [paletteSection, setPaletteSection] = useState('all');
  const [result, setResult] = useState(null);

  const [saveState, setSaveState] = useState('idle');
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [saveError, setSaveError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const mountedRef = useRef(true);
  const loadingRef = useRef(false);
  const attemptRef = useRef(null);
  const answersRef = useRef({});
  const flaggedRef = useRef([]);
  const currentIndexRef = useRef(0);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const savingPromiseRef = useRef(null);
  const pendingRef = useRef(false);
  const submitInFlightRef = useRef(false);
  const autoSubmitTriedRef = useRef(false);
  const retryTimerRef = useRef(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, []);

  const applySubmitted = useCallback((payload) => {
    attemptRef.current = null;
    dirtyRef.current = false;
    pendingRef.current = false;
    autoSubmitTriedRef.current = false;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setAttempt(null);
    setResult(payload);
    setSecondsLeft(0);
    setSaveState('idle');
    setSaveError('');
    setSubmitting(false);
  }, []);

  const hydrateActive = useCallback((payload) => {
    const questions = Array.isArray(payload.questions) ? payload.questions : [];
    const lastIndex = Math.max(0, questions.length - 1);
    const savedIndex = Number.isInteger(payload.currentIndex)
      ? Math.max(0, Math.min(lastIndex, payload.currentIndex))
      : 0;
    attemptRef.current = payload;
    answersRef.current = payload.answers || {};
    flaggedRef.current = payload.flaggedIds || [];
    currentIndexRef.current = savedIndex;
    dirtyRef.current = false;
    pendingRef.current = false;
    autoSubmitTriedRef.current = false;

    const skew = clockSkewFromServer(payload.serverTime, Date.now());
    setAttempt(payload);
    setAnswers(answersRef.current);
    setFlaggedIds(flaggedRef.current);
    setCurrentIndex(savedIndex);
    setClockSkewMs(skew);
    setSecondsLeft(computeRemainingSeconds(payload.expiresAt, skew));
    setLastSavedAt(payload.lastSavedAt || payload.startedAt || null);
    setSaveState('saved');
    setSaveError('');
    setSubmitError('');
    setResult(null);
  }, []);

  const loadAttempt = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setStatus('loading');
    setError('');
    setErrorDetails(null);
    setResumed(false);
    setSubmitError('');
    setResult(null);
    setAttempt(null);
    attemptRef.current = null;
    dirtyRef.current = false;
    pendingRef.current = false;
    autoSubmitTriedRef.current = false;
    setSaveState('idle');
    setLastSavedAt(null);
    try {
      const res = await startTestAttempt(examType);
      if (!mountedRef.current) return;
      const payload = res.data?.attempt;
      if (!payload) {
        throw new Error(`The server did not return a ${examLabel} attempt. Please try again.`);
      }
      if (payload.status === 'submitted') {
        applySubmitted(payload);
        setStatus('ready');
        return;
      }
      hydrateActive(payload);
      setResumed(Boolean(res.data?.resumed));
      setStatus('ready');
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err?.message || `Could not load ${examLabel} exam.`);
      setErrorDetails(err?.details || null);
      setStatus('error');
    } finally {
      loadingRef.current = false;
    }
  }, [applySubmitted, examLabel, examType, hydrateActive]);

  useEffect(() => {
    loadAttempt();
  }, [loadAttempt]);

  const flushProgress = useCallback(
    ({ keepalive = false } = {}) => {
      const current = attemptRef.current;
      if (!current) return Promise.resolve(null);
      if (savingRef.current) {
        if (dirtyRef.current) pendingRef.current = true;
        return savingPromiseRef.current || Promise.resolve(null);
      }
      if (!dirtyRef.current) return Promise.resolve(null);

      dirtyRef.current = false;
      savingRef.current = true;
      if (mountedRef.current) setSaveState('saving');

      const run = (async () => {
        try {
          const res = await autosaveTestAttempt(
            current.id,
            {
              answers: answersRef.current,
              flaggedIds: flaggedRef.current,
              currentIndex: currentIndexRef.current,
            },
            { keepalive }
          );
          const updated = res.data?.attempt;
          if (!mountedRef.current) return updated;
          if (updated?.status === 'submitted') {
            applySubmitted(updated);
            return updated;
          }
          if (updated) {
            if (updated.serverTime) {
              setClockSkewMs(clockSkewFromServer(updated.serverTime, Date.now()));
            }
            setLastSavedAt(updated.lastSavedAt || new Date().toISOString());
            setSaveState('saved');
            setSaveError('');
          }
          return updated;
        } catch (err) {
          if (err?.code === 'ATTEMPT_NOT_FOUND') {
            dirtyRef.current = false;
            if (mountedRef.current) {
              setSaveState('error');
              setSaveError('This attempt could not be found on the server.');
            }
            return null;
          }
          dirtyRef.current = true;
          if (mountedRef.current) {
            setSaveState('error');
            setSaveError(err?.message || 'Could not autosave. Retrying...');
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
            retryTimerRef.current = setTimeout(() => {
              retryTimerRef.current = null;
              if (dirtyRef.current && attemptRef.current && mountedRef.current) {
                flushProgress({ keepalive: true });
              }
            }, 4000);
          }
          return null;
        } finally {
          savingRef.current = false;
          savingPromiseRef.current = null;
          if (pendingRef.current) {
            pendingRef.current = false;
            if (dirtyRef.current && attemptRef.current && mountedRef.current) {
              flushProgress();
            }
          }
        }
      })();

      savingPromiseRef.current = run;
      return run;
    },
    [applySubmitted]
  );

  const handleSubmit = useCallback(
    async (autoSubmitted = false) => {
      const current = attemptRef.current;
      if (!current || submitInFlightRef.current) return;
      if (autoSubmitted && autoSubmitTriedRef.current) return;
      if (autoSubmitted) autoSubmitTriedRef.current = true;
      submitInFlightRef.current = true;
      setSubmitting(true);
      setSubmitError('');
      try {
        const res = await submitTestAttempt(current.id, {
          answers: answersRef.current,
          flaggedIds: flaggedRef.current,
          currentIndex: currentIndexRef.current,
        });
        const payload = res.data?.attempt;
        if (!payload) {
          throw new Error('The server did not return a result. Please try again.');
        }
        if (!mountedRef.current) return;
        applySubmitted(payload);
      } catch (err) {
        if (!mountedRef.current) return;
        setSubmitting(false);
        setSubmitError(
          err?.message || `Could not submit ${examLabel}. Your progress is saved on the server.`
        );
      } finally {
        submitInFlightRef.current = false;
      }
    },
    [applySubmitted, examLabel]
  );

  // Server-clock countdown and automatic submit at expiry.
  useEffect(() => {
    if (status !== 'ready' || result || !attempt) return undefined;
    const tick = () => {
      const remaining = computeRemainingSeconds(attempt.expiresAt, clockSkewMs);
      setSecondsLeft(remaining);
      if (remaining <= 0) handleSubmit(true);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [status, result, attempt, clockSkewMs, handleSubmit]);

  // Debounced server-side autosave.
  useEffect(() => {
    if (status !== 'ready' || result || !attempt || !dirtyRef.current) return undefined;
    const timer = setTimeout(() => {
      flushProgress();
    }, 800);
    return () => clearTimeout(timer);
  }, [status, result, attempt, answers, flaggedIds, currentIndex, flushProgress]);

  // Best-effort flush when the tab is hidden, reloaded, or closed.
  useEffect(() => {
    if (status !== 'ready' || result || !attempt) return undefined;
    const flushOnHide = () => {
      if (dirtyRef.current) flushProgress({ keepalive: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushOnHide();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushOnHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushOnHide);
    };
  }, [status, result, attempt, flushProgress]);

  const paletteQuestions = useMemo(() => {
    if (!attempt) return [];
    if (paletteSection === 'all') return attempt.questions;
    return attempt.questions.filter((q) => q.sectionId === paletteSection);
  }, [attempt, paletteSection]);

  const handleExit = async () => {
    for (let round = 0; round < 2 && attemptRef.current; round += 1) {
      if (savingRef.current && savingPromiseRef.current) {
        await savingPromiseRef.current;
      }
      if (!attemptRef.current || !dirtyRef.current) break;
      const savePromise = flushProgress({ keepalive: true });
      if (savePromise) await savePromise;
      if (!savingRef.current && dirtyRef.current) break;
    }
    if (savingRef.current && savingPromiseRef.current) {
      await savingPromiseRef.current;
    }
    onExit();
  };

  if (status === 'loading') {
    return (
      <StateView
        status="loading"
        title={isGrand ? 'Preparing Grand Test...' : 'Preparing 200-MCQ MPT Simulator...'}
      />
    );
  }

  if (status === 'error') {
    const shortages = Array.isArray(errorDetails?.shortages) ? errorDetails.shortages : [];
    return (
      <div className={styles.errorWrap}>
        <StateView
          status="error"
          title={`Could not start ${examLabel}`}
          message={error}
          onRetry={loadAttempt}
          actionLabel="Try again"
        />
        {shortages.length > 0 && (
          <Card className={styles.shortageCard}>
            <h2 className={styles.sectionHeading}>Approved Questions Needed</h2>
            <p className={styles.weakNote}>
              Questions are never repeated to fill a paper. Add and approve more MCQs in the
              Admin Console, then try again.
            </p>
            <ul className={styles.weakList}>
              {shortages.map((item) => (
                <li key={item.sectionId}>
                  <strong>{item.sectionName}</strong>: {item.available} approved available,{' '}
                  {item.required} required.
                </li>
              ))}
            </ul>
          </Card>
        )}
        <div className={styles.errorActions}>
          <Button variant="secondary" size="sm" onClick={onExit}>
            <ArrowLeft size={15} aria-hidden="true" />
            Back to Tests
          </Button>
        </div>
      </div>
    );
  }

  if (result) {
    const res = result.result || {};
    const resultRules = result.rules || {};
    const sections = Array.isArray(res.sections) ? res.sections : [];
    const weakAreas = Array.isArray(res.weakAreas) ? res.weakAreas : [];
    const threshold = resultRules.weakAreaThresholdPercent ?? 0;
    const totalQuestions =
      result.totalQuestions || sections.reduce((sum, sec) => sum + (sec.total || 0), 0);

    return (
      <div className={styles.resultWrap}>
        <Card accent={res.passed ? 'teal' : 'coral'} className={styles.resultCard}>
          <div className={styles.resultTop}>
            <div>
              <Badge tone={res.passed ? 'teal' : 'coral'}>
                {res.passed
                  ? isGrand
                    ? 'Passed Grand Test'
                    : 'Passed MPT Threshold'
                  : isGrand
                    ? 'Below Grand Test Pass Mark'
                    : 'Below Pass Mark'}
              </Badge>
              <h1 className={styles.resultTitle}>
                Score: {res.totalScore} / {res.totalPossible}
              </h1>
              <p className={styles.resultSub}>
                Pass mark: {res.passMark} • Attempted: {res.totalAttempted} / {totalQuestions} •
                Correct: {res.totalCorrect} • Wrong: {res.totalWrong}
                {res.autoSubmitted ? ' • Auto-submitted when timer ended' : ''}
              </p>
            </div>
            <div className={styles.resultActions}>
              <Button variant="secondary" size="sm" onClick={loadAttempt}>
                <RotateCcw size={15} aria-hidden="true" />
                Take Another {examLabel}
              </Button>
              <Button variant="ghost" size="sm" onClick={onExit}>
                Back to Tests
              </Button>
            </div>
          </div>

          <h2 className={styles.sectionHeading}>Section Breakdown</h2>
          <div className={styles.sectionGrid}>
            {sections.map((sec) => (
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
                      sec.percent < threshold ? styles.secWeak : ''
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
              <h2 className={styles.sectionHeading}>Weak Areas ({weakAreas.length})</h2>
            </div>
            {weakAreas.length === 0 ? (
              <p className={styles.weakNote}>
                All sections met the {threshold}% threshold. Keep drilling timed sets to widen your
                margin.
              </p>
            ) : (
              <ul className={styles.weakList}>
                {weakAreas.map((sec) => (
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

  if (!attempt) {
    return (
      <StateView
        status="error"
        title={`Could not open ${examLabel}`}
        message="The attempt data was missing. Please go back and try again."
        onRetry={loadAttempt}
      />
    );
  }

  const questions = attempt.questions || [];
  const totalQuestions = questions.length;
  const currentQuestion = questions[currentIndex];
  if (!currentQuestion) {
    return (
      <StateView
        status="error"
        title={`Could not open ${examLabel}`}
        message="This attempt has no questions. Please go back and try again."
        onRetry={loadAttempt}
      />
    );
  }

  const answeredCount = Object.keys(answers).length;
  const isFlagged = flaggedIds.includes(currentQuestion.id);
  const timeLocked = secondsLeft <= 0;
  const editsDisabled = submitting || timeLocked;

  const handleSelectOption = (optionIdx) => {
    if (editsDisabled) return;
    const next = { ...answersRef.current, [currentQuestion.id]: optionIdx };
    answersRef.current = next;
    dirtyRef.current = true;
    setAnswers(next);
  };

  const handleToggleFlag = () => {
    if (editsDisabled) return;
    const next = flaggedRef.current.includes(currentQuestion.id)
      ? flaggedRef.current.filter((id) => id !== currentQuestion.id)
      : [...flaggedRef.current, currentQuestion.id];
    flaggedRef.current = next;
    dirtyRef.current = true;
    setFlaggedIds(next);
  };

  const goToIndex = (index) => {
    if (editsDisabled) return;
    const clamped = Math.max(0, Math.min(totalQuestions - 1, index));
    currentIndexRef.current = clamped;
    dirtyRef.current = true;
    setCurrentIndex(clamped);
  };

  return (
    <div className={styles.runnerLayout}>
      {/* Top Status Bar */}
      <div className={styles.statusBar}>
        <div className={styles.statusLeft}>
          <Button variant="ghost" size="sm" onClick={handleExit}>
            <ArrowLeft size={15} aria-hidden="true" />
            Exit
          </Button>
          <span className={styles.examTitle}>{attempt.rules?.title || examLabel}</span>
          {resumed && <Badge tone="teal">Resumed</Badge>}
        </div>

        <div className={styles.statusRight}>
          {saveState === 'saving' && (
            <span className={styles.autosaveBadge}>
              <Save size={14} aria-hidden="true" />
              Saving...
            </span>
          )}
          {saveState === 'saved' && lastSavedAt && (
            <span className={styles.autosaveBadge}>
              <Save size={14} aria-hidden="true" />
              Saved {formatSavedTime(lastSavedAt)} (server)
            </span>
          )}
          {saveState === 'error' && (
            <span className={`${styles.autosaveBadge} ${styles.autosaveError}`} title={saveError}>
              <Save size={14} aria-hidden="true" />
              Save failed — retrying
            </span>
          )}
          <span
            className={`${styles.timerPill} ${secondsLeft < 600 ? styles.timerUrgent : ''}`}
            aria-live="off"
          >
            <Clock size={15} aria-hidden="true" />
            {formatTimer(secondsLeft)}
          </span>
          <Button
            variant="primary"
            size="sm"
            disabled={submitting}
            onClick={() => handleSubmit(false)}
          >
            <CheckCircle2 size={15} aria-hidden="true" />
            {submitting ? 'Submitting...' : `Submit (${answeredCount}/${totalQuestions})`}
          </Button>
        </div>
      </div>

      {submitError && (
        <div className={styles.submitError} role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{submitError}</span>
          <Button
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={() => handleSubmit(false)}
          >
            Retry Submit
          </Button>
        </div>
      )}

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
              disabled={editsDisabled}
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
                  key={`${currentQuestion.id}-${idx}`}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={editsDisabled}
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
              disabled={currentIndex === 0 || editsDisabled}
              onClick={() => goToIndex(currentIndex - 1)}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Previous
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={currentIndex === totalQuestions - 1 || editsDisabled}
              onClick={() => goToIndex(currentIndex + 1)}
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
              {(attempt.rules?.sections || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.count})
                </option>
              ))}
            </select>
          </div>

          <div className={styles.legend}>
            <span>
              <i className={`${styles.dot} ${styles.dotAnswered}`} /> Answered ({answeredCount})
            </span>
            <span>
              <i className={`${styles.dot} ${styles.dotFlagged}`} /> Flagged ({flaggedIds.length})
            </span>
            <span>
              <i className={styles.dot} /> Unanswered
            </span>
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
                  disabled={editsDisabled}
                  onClick={() => goToIndex(qIdx)}
                  aria-label={`Question ${q.number}${isAns ? ', answered' : ''}${
                    isFlag ? ', flagged' : ''
                  }`}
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
