import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Flame,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import {
  MAX_COMPULSORY_MARKS,
  calculateOptionalMarks,
  findOptionalSubjectById,
} from '../../config/fpscSubjects';
import { getTodayTaskSummary } from '../../services/studyPlanService';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import styles from './StudyDashboard.module.css';

function computeDaysUntil(dateStr) {
  const target = new Date(`${dateStr}T00:00:00`);
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = target.getTime() - todayMidnight.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export function StudyDashboard({
  plan,
  onToggleTodayTask,
  onUpdateExamDate,
  onEditSubjects,
  onRetakeLevelTest,
}) {
  const optionalMarks = calculateOptionalMarks(plan.selectedOptionalIds);
  const totalMarks = MAX_COMPULSORY_MARKS + optionalMarks;
  const daysUntilExam = computeDaysUntil(plan.targetExamDate);
  const progressPercent = Math.round(
    (plan.completedUnits / Math.max(1, plan.totalPlannedUnits)) * 100
  );
  const todayTask = getTodayTaskSummary(plan.selectedOptionalIds);
  const selectedOptionals = plan.selectedOptionalIds
    .map(findOptionalSubjectById)
    .filter(Boolean);

  return (
    <div className={styles.dashboard}>
      <div className={styles.header}>
        <div>
          <Badge tone="teal">
            {totalMarks} / 1200 Marks Configured
          </Badge>
          <h1 className={styles.title}>Your CSS Study Dashboard</h1>
          <p className={styles.subtitle}>
            {plan.levelTestResult?.skipped
              ? 'Baseline level check skipped — you can take it anytime.'
              : plan.levelTestResult
                ? `Baseline level: ${plan.levelTestResult.level} (${plan.levelTestResult.score}/${plan.levelTestResult.total})`
                : 'Ready for today’s session.'}
          </p>
        </div>

        <div className={styles.headerActions}>
          <Button variant="secondary" size="sm" onClick={onEditSubjects}>
            <SlidersHorizontal size={15} aria-hidden="true" />
            Edit Subjects
          </Button>
          <Button variant="ghost" size="sm" onClick={onRetakeLevelTest}>
            Level Check
          </Button>
        </div>
      </div>

      {/* Primary Focus: Today's Task + Countdown */}
      <div className={styles.topRow}>
        <Card accent="teal" className={styles.todayCard}>
          <div className={styles.cardEyebrowRow}>
            <span className={styles.eyebrow}>Today&apos;s Task</span>
            <Badge tone={plan.todayTaskDone ? 'teal' : 'marigold'}>
              {plan.todayTaskDone ? 'Completed' : 'Due Today'}
            </Badge>
          </div>
          <p className={styles.todayText}>{todayTask}</p>
          <div className={styles.todayFooter}>
            <Button
              type="button"
              variant={plan.todayTaskDone ? 'secondary' : 'primary'}
              size="md"
              onClick={() => onToggleTodayTask(!plan.todayTaskDone)}
            >
              {plan.todayTaskDone ? (
                <>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  Marked Done (Undo)
                </>
              ) : (
                <>
                  <Circle size={18} aria-hidden="true" />
                  Mark Today&apos;s Task Done
                </>
              )}
            </Button>
          </div>
        </Card>

        <Card accent="marigold" className={styles.countdownCard}>
          <div className={styles.cardEyebrowRow}>
            <span className={styles.eyebrow}>Days Until Exam</span>
            <Calendar size={18} color="#B37B00" aria-hidden="true" />
          </div>
          <p className={styles.bigNumber}>{daysUntilExam}</p>
          <p className={styles.mutedSmall}>days remaining until target attempt</p>
          <label className={styles.dateLabel}>
            <span>Target exam date</span>
            <input
              type="date"
              value={plan.targetExamDate}
              onChange={(e) => e.target.value && onUpdateExamDate(e.target.value)}
              className={styles.dateInput}
            />
          </label>
        </Card>
      </div>

      {/* Secondary Row: Progress, Streak, Next Test */}
      <div className={styles.metricsRow}>
        <Card className={styles.metricCard}>
          <div className={styles.cardEyebrowRow}>
            <span className={styles.eyebrow}>Progress</span>
            <Target size={18} color="#0F4C5C" aria-hidden="true" />
          </div>
          <p className={styles.metricValue}>
            {plan.completedUnits} / {plan.totalPlannedUnits} units ({progressPercent}%)
          </p>
          <div
            className={styles.progressTrack}
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Study plan progress"
          >
            <div className={styles.progressFill} style={{ width: `${progressPercent}%` }} />
          </div>
        </Card>

        <Card className={styles.metricCard}>
          <div className={styles.cardEyebrowRow}>
            <span className={styles.eyebrow}>Streak</span>
            <Flame size={18} color="#E4572E" aria-hidden="true" />
          </div>
          <p className={styles.metricValue}>
            {plan.streakDays} {plan.streakDays === 1 ? 'day' : 'days'}
          </p>
          <p className={styles.mutedSmall}>
            Complete today&apos;s task to build your daily study streak.
          </p>
        </Card>

        <Card accent="coral" className={styles.nextTestCard}>
          <div className={styles.cardEyebrowRow}>
            <span className={styles.eyebrow}>Next Test</span>
            <ClipboardCheck size={18} color="#B83D19" aria-hidden="true" />
          </div>
          <p className={styles.metricValue}>{plan.nextTestTitle}</p>
          <Link to="/tests" className={styles.testLink}>
            Open Tests <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </Card>
      </div>

      {/* Configured Optional Subjects Summary */}
      <Card className={styles.subjectsSummary}>
        <h2 className={styles.summaryTitle}>
          Active Optional Papers ({optionalMarks} / 600 marks)
        </h2>
        {selectedOptionals.length === 0 ? (
          <p className={styles.mutedSmall}>No optional subjects selected yet.</p>
        ) : (
          <div className={styles.pillWrap}>
            {selectedOptionals.map((subj) => (
              <span key={subj.id} className={styles.subjectChip}>
                <span>{subj.title}</span>
                <span className={styles.chipMarks}>{subj.marks}</span>
              </span>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
