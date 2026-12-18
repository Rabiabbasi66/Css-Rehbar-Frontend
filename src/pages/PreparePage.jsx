import { useEffect, useState } from 'react';
import { BookMarked, BookOpen, FileText, Globe, LayoutDashboard } from 'lucide-react';
import { CurriculumBrowser } from '../components/prepare/CurriculumBrowser';
import { CurrentAffairsView } from '../components/prepare/CurrentAffairsView';
import { LevelTest } from '../components/prepare/LevelTest';
import { NotebookView } from '../components/prepare/NotebookView';
import { PastPapersView } from '../components/prepare/PastPapersView';
import { StudyDashboard } from '../components/prepare/StudyDashboard';
import { SubjectSelector } from '../components/prepare/SubjectSelector';
import { StateView } from '../components/ui/StateView';
import {
  getBookmarks,
  getMistakes,
  recordMistake,
  removeMistake,
  toggleBookmark,
} from '../services/studyLibraryService';
import {
  getStudyPlan,
  saveSubjectSelection,
  skipLevelTest,
  submitLevelTest,
  toggleTodayTask,
  updateTargetExamDate,
} from '../services/studyPlanService';
import styles from './PreparePage.module.css';

export function PreparePage() {
  const [plan, setPlan] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  const [activeTab, setActiveTab] = useState('dashboard'); // 'dashboard' | 'curriculum' | 'past-papers' | 'current-affairs' | 'notebook'
  const [activeStepOverride, setActiveStepOverride] = useState(null);

  const [mistakes, setMistakes] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);

  const loadData = async () => {
    setStatus('loading');
    setError('');
    try {
      const [planRes, mistakesRes, bookmarksRes] = await Promise.all([
        getStudyPlan(),
        getMistakes(),
        getBookmarks(),
      ]);
      setPlan(planRes.data);
      setMistakes(mistakesRes.data);
      setBookmarks(bookmarksRes.data);
      setStatus('ready');
    } catch (err) {
      setError(err.message || 'Failed to load study workspace.');
      setStatus('error');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveSubjects = async (selectedIds) => {
    setBusy(true);
    setActionError('');
    try {
      const res = await saveSubjectSelection(selectedIds);
      setPlan(res.data);
      setActiveStepOverride(null);
    } catch (err) {
      setActionError(err.message || 'Could not save your subjects.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitLevelTest = async (answers) => {
    setBusy(true);
    setActionError('');
    try {
      const res = await submitLevelTest(answers);
      setPlan(res.data);
      setActiveStepOverride(null);
    } catch (err) {
      setActionError(err.message || 'Could not submit the level test.');
    } finally {
      setBusy(false);
    }
  };

  const handleSkipLevelTest = async () => {
    setBusy(true);
    setActionError('');
    try {
      const res = await skipLevelTest();
      setPlan(res.data);
      setActiveStepOverride(null);
    } catch (err) {
      setActionError(err.message || 'Could not skip the level test.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTask = async (done) => {
    setActionError('');
    try {
      const res = await toggleTodayTask(done);
      setPlan(res.data);
    } catch (err) {
      setActionError(err.message || 'Could not update today’s task.');
    }
  };

  const handleUpdateExamDate = async (dateStr) => {
    setActionError('');
    try {
      const res = await updateTargetExamDate(dateStr);
      setPlan(res.data);
    } catch (err) {
      setActionError(err.message || 'Could not update the target exam date.');
    }
  };

  const handleRecordMistake = async (mistake) => {
    setActionError('');
    try {
      const res = await recordMistake(mistake);
      setMistakes(res.data);
    } catch (err) {
      setActionError(err.message || 'Could not save this mistake.');
    }
  };

  const handleRemoveMistake = async (mistakeId) => {
    setActionError('');
    try {
      const res = await removeMistake(mistakeId);
      setMistakes(res.data);
    } catch (err) {
      setActionError(err.message || 'Could not remove this mistake.');
    }
  };

  const handleToggleBookmark = async (item) => {
    setActionError('');
    try {
      const res = await toggleBookmark(item);
      setBookmarks(res.data);
    } catch (err) {
      setActionError(err.message || 'Could not update this bookmark.');
    }
  };

  if (status === 'loading') {
    return (
      <div className="container">
        <StateView status="loading" title="Loading your preparation workspace..." />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="container">
        <StateView status="error" message={error} onRetry={loadData} />
      </div>
    );
  }

  const currentStep = activeStepOverride || plan.onboardingStep;
  const bookmarkedIds = bookmarks.map((b) => b.id);
  const notebookCount = mistakes.length + bookmarks.length;

  return (
    <div className="container">
      {actionError && (
        <div className={styles.actionError} role="alert">
          <span>{actionError}</span>
          <button
            type="button"
            className={styles.actionErrorDismiss}
            onClick={() => setActionError('')}
          >
            Dismiss
          </button>
        </div>
      )}
      <div className={styles.subNav} role="tablist" aria-label="Prepare sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'dashboard'}
          className={`${styles.tabBtn} ${activeTab === 'dashboard' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('dashboard')}
        >
          <LayoutDashboard size={16} aria-hidden="true" />
          <span>Dashboard</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'curriculum'}
          className={`${styles.tabBtn} ${activeTab === 'curriculum' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('curriculum')}
        >
          <BookOpen size={16} aria-hidden="true" />
          <span>Subjects &amp; Lessons</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'past-papers'}
          className={`${styles.tabBtn} ${activeTab === 'past-papers' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('past-papers')}
        >
          <FileText size={16} aria-hidden="true" />
          <span>Past Papers</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'current-affairs'}
          className={`${styles.tabBtn} ${activeTab === 'current-affairs' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('current-affairs')}
        >
          <Globe size={16} aria-hidden="true" />
          <span>Current Affairs</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'notebook'}
          className={`${styles.tabBtn} ${activeTab === 'notebook' ? styles.tabActive : ''}`}
          onClick={() => setActiveTab('notebook')}
        >
          <BookMarked size={16} aria-hidden="true" />
          <span>Notebook &amp; Bookmarks</span>
          {notebookCount > 0 && <span className={styles.countPill}>{notebookCount}</span>}
        </button>
      </div>

      {activeTab === 'dashboard' && (
        <>
          {currentStep === 'subjects' && (
            <SubjectSelector
              initialSelectedIds={plan.selectedOptionalIds}
              onSave={handleSaveSubjects}
              saving={busy}
            />
          )}

          {currentStep === 'level-test' && (
            <LevelTest
              onSubmit={handleSubmitLevelTest}
              onSkip={handleSkipLevelTest}
              busy={busy}
            />
          )}

          {currentStep === 'dashboard' && (
            <StudyDashboard
              plan={plan}
              onToggleTodayTask={handleToggleTask}
              onUpdateExamDate={handleUpdateExamDate}
              onEditSubjects={() => setActiveStepOverride('subjects')}
              onRetakeLevelTest={() => setActiveStepOverride('level-test')}
            />
          )}
        </>
      )}

      {activeTab === 'curriculum' && (
        <CurriculumBrowser
          bookmarkedIds={bookmarkedIds}
          onToggleBookmark={handleToggleBookmark}
          onRecordMistake={handleRecordMistake}
        />
      )}

      {activeTab === 'past-papers' && (
        <PastPapersView
          bookmarkedIds={bookmarkedIds}
          onToggleBookmark={handleToggleBookmark}
        />
      )}

      {activeTab === 'current-affairs' && (
        <CurrentAffairsView
          bookmarkedIds={bookmarkedIds}
          onToggleBookmark={handleToggleBookmark}
          onRecordMistake={handleRecordMistake}
        />
      )}

      {activeTab === 'notebook' && (
        <NotebookView
          mistakes={mistakes}
          bookmarks={bookmarks}
          onRemoveMistake={handleRemoveMistake}
          onRemoveBookmark={handleToggleBookmark}
        />
      )}
    </div>
  );
}
