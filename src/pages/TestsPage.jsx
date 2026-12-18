import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CalendarClock, Lock, Play, Sliders, Unlock } from 'lucide-react';
import { MptRunner } from '../components/tests/MptRunner';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import {
  EXAM_UNLOCK_RULES,
  GRAND_TEST_RULES,
  MPT_RULES,
} from '../config/examRules';
import { validateOptionalSelection } from '../config/fpscSubjects';
import { useAuth } from '../context/AuthContext';
import { getStudyPlan } from '../services/studyPlanService';
import {
  getDevLockOverride,
  getExamEligibility,
  loadAutosavedExam,
  setDevLockOverride,
} from '../services/testService';
import styles from './TestsPage.module.css';

const IS_DEV = import.meta.env.DEV;
const EMPTY_IDS = [];

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export function TestsPage() {
  const { user } = useAuth();
  const [devOverride, setDevOverride] = useState(() => (IS_DEV ? getDevLockOverride() : 'auto'));
  const [activeMode, setActiveMode] = useState(null); // null | 'mpt' | 'grand'
  const [plan, setPlan] = useState(null);
  const [hasSavedMpt, setHasSavedMpt] = useState(false);
  const [hasSavedGrand, setHasSavedGrand] = useState(false);

  useEffect(() => {
    let active = true;
    getStudyPlan()
      .then((res) => {
        if (active) setPlan(res.data);
      })
      .catch(() => {
        if (active) setPlan(null);
      });
    setHasSavedMpt(Boolean(loadAutosavedExam('mpt')));
    setHasSavedGrand(Boolean(loadAutosavedExam('grand')));
    return () => {
      active = false;
    };
  }, []);

  const selectedOptionalIds = plan?.selectedOptionalIds || EMPTY_IDS;
  const selectionCheck = useMemo(
    () => validateOptionalSelection(selectedOptionalIds),
    [selectedOptionalIds]
  );
  const grandReady = selectionCheck.valid;

  const effectiveOverride = IS_DEV ? devOverride : 'auto';
  const eligibility = getExamEligibility({
    createdAt: user?.createdAt,
    lockOverride: effectiveOverride,
  });
  const { daysSinceJoined, mockTestUnlocked, grandTestUnlocked } = eligibility;

  const handleOverrideChange = (mode) => {
    if (!IS_DEV) return;
    setDevOverride(mode);
    setDevLockOverride(mode);
  };

  if (activeMode === 'mpt' || activeMode === 'grand') {
    return (
      <div className="container">
        <MptRunner
          examType={activeMode}
          selectedOptionalIds={selectedOptionalIds}
          onExit={() => {
            setHasSavedMpt(Boolean(loadAutosavedExam('mpt')));
            setHasSavedGrand(Boolean(loadAutosavedExam('grand')));
            setActiveMode(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="container">
      <div className={styles.headerRow}>
        <div>
          <Badge tone="teal">Assessment Center</Badge>
          <h1 className={styles.title}>Mock Tests, MPT &amp; Grand Test</h1>
          <p className={styles.subtitle}>
            Joined {daysSinceJoined} {daysSinceJoined === 1 ? 'day' : 'days'} ago. Weekly mock tests
            unlock after {EXAM_UNLOCK_RULES.mockTestUnlockDays} days (next:{' '}
            {formatDate(eligibility.nextMockUnlockDate)}); the Grand Test unlocks after{' '}
            {EXAM_UNLOCK_RULES.grandTestUnlockDays} days ({formatDate(eligibility.grandTestUnlockDate)}).
            Marking rules are configured in <code>src/config/examRules.js</code>.
          </p>
        </div>

        {IS_DEV && (
          <Card className={styles.devCard}>
            <div className={styles.devHead}>
              <Sliders size={15} aria-hidden="true" />
              <span>Developer Lock Switch</span>
            </div>
            <div className={styles.devBtns} role="group" aria-label="Developer lock state override">
              <button
                type="button"
                onClick={() => handleOverrideChange('auto')}
                className={`${styles.devBtn} ${devOverride === 'auto' ? styles.devBtnActive : ''}`}
              >
                Auto (Day {daysSinceJoined})
              </button>
              <button
                type="button"
                onClick={() => handleOverrideChange('force-locked')}
                className={`${styles.devBtn} ${devOverride === 'force-locked' ? styles.devBtnActive : ''}`}
              >
                Lock All
              </button>
              <button
                type="button"
                onClick={() => handleOverrideChange('force-unlocked')}
                className={`${styles.devBtn} ${devOverride === 'force-unlocked' ? styles.devBtnActive : ''}`}
              >
                Unlock All
              </button>
            </div>
          </Card>
        )}
      </div>

      <div className={styles.cardsGrid}>
        {/* Weekly Mock / MPT Card */}
        <Card accent="teal" className={styles.examCard}>
          <div className={styles.cardTop}>
            <Badge tone={mockTestUnlocked ? 'teal' : 'marigold'}>
              {mockTestUnlocked ? (
                <>
                  <Unlock size={13} aria-hidden="true" /> Unlocked
                </>
              ) : (
                <>
                  <Lock size={13} aria-hidden="true" /> Unlocks Day {EXAM_UNLOCK_RULES.mockTestUnlockDays}
                </>
              )}
            </Badge>
            <span className={styles.ruleTag}>
              Then every {EXAM_UNLOCK_RULES.mockTestIntervalDays} days
            </span>
          </div>

          <h2 className={styles.cardTitle}>{MPT_RULES.title}</h2>
          <p className={styles.cardDesc}>
            {MPT_RULES.totalQuestions} MCQs • {MPT_RULES.durationMinutes} minutes • Pass mark:{' '}
            <strong>{MPT_RULES.passMark}</strong> (Negative marking: {MPT_RULES.negativeMarking})
          </p>

          <ul className={styles.sectionList}>
            {MPT_RULES.sections.map((s) => (
              <li key={s.id}>
                <span>{s.name}</span>
                <strong>{s.count} MCQs</strong>
              </li>
            ))}
          </ul>

          {mockTestUnlocked ? (
            <Button variant="primary" size="lg" onClick={() => setActiveMode('mpt')}>
              <Play size={17} aria-hidden="true" />
              {hasSavedMpt ? 'Resume Autosaved MPT' : 'Start 200-MCQ MPT'}
            </Button>
          ) : (
            <div className={styles.lockedBox}>
              <CalendarClock size={18} aria-hidden="true" />
              <span>
                Locked: weekly mock tests unlock after {EXAM_UNLOCK_RULES.mockTestUnlockDays} days
                from your signup date ({Math.max(0, EXAM_UNLOCK_RULES.mockTestUnlockDays - daysSinceJoined)}{' '}
                days remaining).
                {IS_DEV && ' Use the Developer Switch above to preview unlocked mode.'}
              </span>
            </div>
          )}
        </Card>

        {/* Grand Test Card */}
        <Card accent="coral" className={styles.examCard}>
          <div className={styles.cardTop}>
            <Badge tone={grandTestUnlocked ? 'teal' : 'coral'}>
              {grandTestUnlocked ? (
                <>
                  <Unlock size={13} aria-hidden="true" /> Unlocked
                </>
              ) : (
                <>
                  <Lock size={13} aria-hidden="true" /> Unlocks after 3 Months (90 days)
                </>
              )}
            </Badge>
          </div>

          <h2 className={styles.cardTitle}>{GRAND_TEST_RULES.title}</h2>
          <p className={styles.cardDesc}>
            {GRAND_TEST_RULES.totalQuestions} MCQs • {GRAND_TEST_RULES.durationMinutes} minutes •{' '}
            {GRAND_TEST_RULES.totalMarks} marks • Pass mark {GRAND_TEST_RULES.passMark}. Questions
            cover all 6 compulsory papers plus your chosen optional subjects; weak subjects receive{' '}
            {GRAND_TEST_RULES.weakSubjectWeight}× more questions.
          </p>

          <div className={styles.grandSelection}>
            {grandReady ? (
              <span>
                Subject set ready: 6 compulsory + {selectedOptionalIds.length} optional (
                {selectionCheck.marks} marks).
              </span>
            ) : (
              <span>
                Choose optional subjects totaling exactly 600 marks before starting the Grand Test.
              </span>
            )}
          </div>

          {!grandTestUnlocked ? (
            <div className={styles.lockedBox}>
              <Lock size={18} aria-hidden="true" />
              <span>
                Locked until Month 3 (Day {EXAM_UNLOCK_RULES.grandTestUnlockDays} —{' '}
                {Math.max(0, EXAM_UNLOCK_RULES.grandTestUnlockDays - daysSinceJoined)} days
                remaining from your signup date).
                {IS_DEV && ' Toggle Unlock All in the Developer Switch to test.'}
              </span>
            </div>
          ) : !grandReady ? (
            <div className={styles.unlockedGrand}>
              <div className={styles.grandReadyBanner}>
                <Award size={18} color="#0F4C5C" aria-hidden="true" />
                <span>{selectionCheck.errors[0] || 'Complete your optional subject selection first.'}</span>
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
                {hasSavedGrand ? 'Resume Autosaved Grand Test' : 'Start Grand Test'}
              </Button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
