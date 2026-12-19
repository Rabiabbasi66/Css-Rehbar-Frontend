import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CalendarClock, Lock, Play, Sliders, Unlock } from 'lucide-react';
import { MptRunner } from '../components/tests/MptRunner';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { StateView } from '../components/ui/StateView';
import { COMPULSORY_SUBJECTS, findOptionalSubjectById } from '../config/fpscSubjects';
import {
  getTestHistory,
  getTestsOverview,
  setDevLockOverride,
} from '../services/testService';
import styles from './TestsPage.module.css';

const EMPTY_IDS = [];

function formatDate(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDateTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function dayWord(count) {
  return count === 1 ? 'day' : 'days';
}

function mockLockMessage(eligibility, unlock) {
  const reason = eligibility.mockLockReason;
  if (reason === 'cooldown') {
    const until = eligibility.mockCooldownUntil || eligibility.nextMockUnlockDate;
    const remaining = eligibility.mockDaysRemaining ?? 0;
    return `Locked: weekly cooldown active. Your next MPT unlocks on ${formatDate(until)} (${remaining} ${dayWord(remaining)} remaining).`;
  }
  if (reason === 'dev-locked') {
    return 'Locked by the developer override. Switch the override to Auto or Unlock All above to test.';
  }
  const remaining = eligibility.mockDaysRemaining ?? 0;
  return `Locked: weekly mock tests unlock ${unlock.mockTestUnlockDays} days after signup (${remaining} ${dayWord(remaining)} remaining). Unlocks ${formatDate(eligibility.nextMockUnlockDate)}.`;
}

function grandLockMessage(eligibility, unlock) {
  if (eligibility.grandLockReason === 'dev-locked') {
    return 'Locked by the developer override. Switch the override to Auto or Unlock All above to test.';
  }
  const remaining = eligibility.grandDaysRemaining ?? 0;
  return `Locked until ${formatDate(eligibility.grandTestUnlockDate)} (${remaining} ${dayWord(remaining)} remaining from your signup date; unlocks after ${unlock.grandTestUnlockDays} days).`;
}

export function TestsPage() {
  const [overview, setOverview] = useState(null);
  const [history, setHistory] = useState([]);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [devUpdating, setDevUpdating] = useState(false);
  const [activeMode, setActiveMode] = useState(null);

  const mountedRef = useRef(true);

  const loadData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setStatus('loading');
    setLoadError('');
    try {
      const [overviewRes, historyRes] = await Promise.all([
        getTestsOverview(),
        getTestHistory().catch(() => ({ data: { attempts: [] } })),
      ]);
      if (!mountedRef.current) return;
      setOverview(overviewRes.data);
      setHistory(Array.isArray(historyRes.data?.attempts) ? historyRes.data.attempts : []);
      setStatus('ready');
    } catch (err) {
      if (!mountedRef.current) return;
      if (silent) {
        setActionError(err?.message || 'Could not refresh test status.');
      } else {
        setLoadError(err?.message || 'Could not load tests.');
        setStatus('error');
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    loadData();
    return () => {
      mountedRef.current = false;
    };
  }, [loadData]);

  const handleOverrideChange = async (mode) => {
    if (devUpdating) return;
    setDevUpdating(true);
    setActionError('');
    try {
      const res = await setDevLockOverride(mode);
      if (mountedRef.current) setOverview(res.data);
    } catch (err) {
      if (mountedRef.current) {
        setActionError(err?.message || 'Could not update the developer override.');
      }
    } finally {
      if (mountedRef.current) setDevUpdating(false);
    }
  };

  const handleRunnerExit = () => {
    setActiveMode(null);
    loadData({ silent: true });
  };

  const mptConfig = overview?.config?.mpt || {};
  const grandConfig = overview?.config?.grand || {};
  const unlock = overview?.unlock || {};
  const eligibility = overview?.eligibility || {};
  const activeAttempts = overview?.activeAttempts || {};
  const grandSelection = overview?.grandSelection || {};
  const selectedOptionalIds = grandSelection.selectedOptionalIds || EMPTY_IDS;

  const labelForId = useMemo(() => {
    const sectionNames = Object.fromEntries(
      (mptConfig.sections || []).map((section) => [section.id, section.name])
    );
    return (id) => {
      if (sectionNames[id]) return sectionNames[id];
      const compulsory = COMPULSORY_SUBJECTS.find((subject) => subject.id === id);
      if (compulsory) return compulsory.title;
      const optional = findOptionalSubjectById(id);
      return optional ? optional.title : id;
    };
  }, [mptConfig.sections]);

  if (activeMode === 'mpt' || activeMode === 'grand') {
    return (
      <div className="container">
        <MptRunner examType={activeMode} onExit={handleRunnerExit} />
      </div>
    );
  }

  if (status === 'loading') {
    return (
      <div className="container">
        <StateView status="loading" title="Loading tests..." />
      </div>
    );
  }

  if (status === 'error' || !overview) {
    return (
      <div className="container">
        <StateView
          status="error"
          title="Could not load tests"
          message={loadError}
          onRetry={() => loadData()}
        />
      </div>
    );
  }

  const daysSinceJoined = eligibility.daysSinceJoined ?? 0;
  const mockTestUnlocked = Boolean(eligibility.mockTestUnlocked);
  const grandTestUnlocked = Boolean(eligibility.grandTestUnlocked);
  const devOverrideEnabled = Boolean(eligibility.devOverrideEnabled);
  const devOverride = eligibility.devOverride || 'auto';
  const mockActive = activeAttempts.mpt || null;
  const grandActive = activeAttempts.grand || null;
  const grandReady = Boolean(grandSelection.valid);

  const weakSectionNames = Array.from(
    new Set((overview.weakAreas?.sectionIds || []).map(labelForId))
  );
  const weakSubjectNames = Array.from(
    new Set((overview.weakAreas?.effectiveWeakSubjectIds || []).map(labelForId))
  );

  return (
    <div className="container">
      <div className={styles.headerRow}>
        <div>
          <Badge tone="teal">Assessment Center</Badge>
          <h1 className={styles.title}>Mock Tests, MPT &amp; Grand Test</h1>
          <p className={styles.subtitle}>
            Joined {daysSinceJoined} {dayWord(daysSinceJoined)} ago. Weekly mock tests unlock after{' '}
            {unlock.mockTestUnlockDays} days and repeat every {unlock.mockTestIntervalDays} days;
            the Grand Test unlocks after {unlock.grandTestUnlockDays} days. Questions, timing,
            autosave, pass marks, negative marking and scoring are enforced on the server.
          </p>
        </div>

        {devOverrideEnabled && (
          <Card className={styles.devCard}>
            <div className={styles.devHead}>
              <Sliders size={15} aria-hidden="true" />
              <span>Developer Lock Override (Personal Mode)</span>
            </div>
            <div className={styles.devBtns} role="group" aria-label="Developer lock state override">
              <button
                type="button"
                disabled={devUpdating}
                onClick={() => handleOverrideChange('auto')}
                className={`${styles.devBtn} ${devOverride === 'auto' ? styles.devBtnActive : ''}`}
              >
                Auto (Day {daysSinceJoined})
              </button>
              <button
                type="button"
                disabled={devUpdating}
                onClick={() => handleOverrideChange('force-locked')}
                className={`${styles.devBtn} ${
                  devOverride === 'force-locked' ? styles.devBtnActive : ''
                }`}
              >
                Lock All
              </button>
              <button
                type="button"
                disabled={devUpdating}
                onClick={() => handleOverrideChange('force-unlocked')}
                className={`${styles.devBtn} ${
                  devOverride === 'force-unlocked' ? styles.devBtnActive : ''
                }`}
              >
                Unlock All
              </button>
            </div>
            <p className={styles.devNote}>
              Only available in personal mode. The choice is saved on your server profile.
            </p>
          </Card>
        )}
      </div>

      {actionError && (
        <div className={styles.actionError} role="alert">
          {actionError}
        </div>
      )}

      <div className={styles.cardsGrid}>
        {/* Weekly Mock / MPT Card */}
        <Card accent="teal" className={styles.examCard}>
          <div className={styles.cardTop}>
            {mockActive ? (
              <Badge tone="marigold">
                <Play size={13} aria-hidden="true" /> In Progress
              </Badge>
            ) : mockTestUnlocked ? (
              <Badge tone="teal">
                <Unlock size={13} aria-hidden="true" /> Unlocked
              </Badge>
            ) : (
              <Badge tone="marigold">
                <Lock size={13} aria-hidden="true" /> Locked
              </Badge>
            )}
            <span className={styles.ruleTag}>Then every {unlock.mockTestIntervalDays} days</span>
          </div>

          <h2 className={styles.cardTitle}>{mptConfig.title}</h2>
          <p className={styles.cardDesc}>
            {mptConfig.totalQuestions} MCQs • {mptConfig.durationMinutes} minutes • Pass mark:{' '}
            <strong>{mptConfig.passMark}</strong> • Negative marking: {mptConfig.negativeMarking}
          </p>

          <ul className={styles.sectionList}>
            {(mptConfig.sections || []).map((section) => (
              <li key={section.id}>
                <span>{section.name}</span>
                <strong>{section.count} MCQs</strong>
              </li>
            ))}
          </ul>

          {mockActive ? (
            <>
              <Button variant="primary" size="lg" onClick={() => setActiveMode('mpt')}>
                <Play size={17} aria-hidden="true" />
                Resume MPT ({mockActive.answeredCount} answered)
              </Button>
              <p className={styles.activeNote}>
                In-progress attempt saved on the server ({formatDateTime(mockActive.lastSavedAt)}).
                The timer continues from the server deadline.
              </p>
            </>
          ) : mockTestUnlocked ? (
            <Button variant="primary" size="lg" onClick={() => setActiveMode('mpt')}>
              <Play size={17} aria-hidden="true" />
              Start {mptConfig.totalQuestions}-MCQ MPT
            </Button>
          ) : (
            <div className={styles.lockedBox}>
              <CalendarClock size={18} aria-hidden="true" />
              <span>{mockLockMessage(eligibility, unlock)}</span>
            </div>
          )}
        </Card>

        {/* Grand Test Card */}
        <Card accent="coral" className={styles.examCard}>
          <div className={styles.cardTop}>
            {grandActive ? (
              <Badge tone="marigold">
                <Play size={13} aria-hidden="true" /> In Progress
              </Badge>
            ) : grandTestUnlocked ? (
              <Badge tone="teal">
                <Unlock size={13} aria-hidden="true" /> Unlocked
              </Badge>
            ) : (
              <Badge tone="coral">
                <Lock size={13} aria-hidden="true" /> Locked
              </Badge>
            )}
          </div>

          <h2 className={styles.cardTitle}>{grandConfig.title}</h2>
          <p className={styles.cardDesc}>
            {grandConfig.totalQuestions} MCQs • {grandConfig.durationMinutes} minutes •{' '}
            {grandConfig.totalMarks} marks • Pass mark {grandConfig.passMark} • Negative marking:{' '}
            {grandConfig.negativeMarking}. Questions cover all 6 compulsory papers plus your chosen
            optional subjects; weak subjects receive {grandConfig.weakSubjectWeight}× more
            questions.
          </p>

          <div className={styles.grandSelection}>
            {grandReady ? (
              <span>
                Subject set ready: 6 compulsory + {selectedOptionalIds.length} optional (
                {grandSelection.marks} marks).
              </span>
            ) : (
              <span>
                Choose optional subjects totaling exactly 600 marks before starting the Grand Test.
              </span>
            )}
          </div>

          {grandActive ? (
            <>
              <Button variant="accent" size="lg" onClick={() => setActiveMode('grand')}>
                <Play size={17} aria-hidden="true" />
                Resume Grand Test ({grandActive.answeredCount} answered)
              </Button>
              <p className={styles.activeNote}>
                In-progress attempt saved on the server ({formatDateTime(grandActive.lastSavedAt)}).
                The timer continues from the server deadline.
              </p>
            </>
          ) : !grandTestUnlocked ? (
            <div className={styles.lockedBox}>
              <Lock size={18} aria-hidden="true" />
              <span>{grandLockMessage(eligibility, unlock)}</span>
            </div>
          ) : !grandReady ? (
            <div className={styles.unlockedGrand}>
              <div className={styles.grandReadyBanner}>
                <Award size={18} color="#0F4C5C" aria-hidden="true" />
                <span>
                  {grandSelection.errors?.[0] || 'Complete your optional subject selection first.'}
                </span>
              </div>
              <Button as={Link} to="/prepare" variant="primary" size="lg">
                Choose Subjects in Prepare
              </Button>
            </div>
          ) : (
            <div className={styles.unlockedGrand}>
              <div className={styles.grandReadyBanner}>
                <Award size={18} color="#0F4C5C" aria-hidden="true" />
                <span>Grand Test unlocked and your subjects are set.</span>
              </div>
              <Button variant="accent" size="lg" onClick={() => setActiveMode('grand')}>
                <Play size={17} aria-hidden="true" />
                Start Grand Test
              </Button>
            </div>
          )}
        </Card>
      </div>

      <div className={styles.insightsGrid}>
        <Card className={styles.panelCard}>
          <h2 className={styles.panelTitle}>Weak Areas</h2>
          {weakSectionNames.length === 0 && weakSubjectNames.length === 0 ? (
            <p className={styles.emptyNote}>
              No weak areas recorded yet. Submit an MPT or Grand Test to see sections scoring below{' '}
              {mptConfig.weakAreaThresholdPercent}%.
            </p>
          ) : (
            <>
              {weakSectionNames.length > 0 && (
                <div className={styles.weakGroup}>
                  <h3 className={styles.panelSubheading}>
                    MPT sections below {mptConfig.weakAreaThresholdPercent}%
                  </h3>
                  <div className={styles.chipRow}>
                    {weakSectionNames.map((name) => (
                      <Badge key={name} tone="coral">
                        {name}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
              {weakSubjectNames.length > 0 && (
                <div className={styles.weakGroup}>
                  <h3 className={styles.panelSubheading}>Weak subjects (Grand Test weighting)</h3>
                  <div className={styles.chipRow}>
                    {weakSubjectNames.map((name) => (
                      <Badge key={name} tone="marigold">
                        {name}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </Card>

        <Card className={styles.panelCard}>
          <h2 className={styles.panelTitle}>Test History</h2>
          {history.length === 0 ? (
            <p className={styles.emptyNote}>
              No test history yet. Submitted MPT and Grand Test results will appear here with
              section scores and weak areas.
            </p>
          ) : (
            <div className={styles.historyList}>
              {history.map((attempt) => {
                const res = attempt.result || {};
                const weakAreas = Array.isArray(res.weakAreas) ? res.weakAreas : [];
                const sections = Array.isArray(res.sections) ? res.sections : [];
                return (
                  <div key={attempt.id} className={styles.historyItem}>
                    <div className={styles.historyTop}>
                      <div>
                        <strong>
                          {attempt.rules?.title ||
                            (attempt.examType === 'grand' ? 'Grand Test' : 'CSS MPT')}
                        </strong>
                        <span className={styles.historyDate}>
                          {formatDateTime(attempt.submittedAt)}
                        </span>
                      </div>
                      <div className={styles.historyBadges}>
                        {attempt.autoSubmitted && <Badge tone="marigold">Auto-submitted</Badge>}
                        <Badge tone={res.passed ? 'teal' : 'coral'}>
                          {res.passed ? 'Passed' : 'Not passed'}
                        </Badge>
                      </div>
                    </div>
                    <p className={styles.historyScore}>
                      Score: <strong>{res.totalScore} / {res.totalPossible}</strong> • Pass mark{' '}
                      {res.passMark} • Attempted {res.totalAttempted} / {attempt.totalQuestions}
                    </p>
                    <p className={styles.historyWeak}>
                      Weak areas:{' '}
                      {weakAreas.length > 0 ? weakAreas.map((area) => area.name).join(', ') : 'None'}
                    </p>
                    {sections.length > 0 && (
                      <details className={styles.historyDetails}>
                        <summary>Section scores</summary>
                        <ul className={styles.historySections}>
                          {sections.map((section) => (
                            <li key={section.id}>
                              <span>{section.name}</span>
                              <strong>
                                {section.score}/{section.total} ({section.percent}%)
                              </strong>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
