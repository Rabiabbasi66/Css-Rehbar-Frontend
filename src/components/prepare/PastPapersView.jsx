import { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Download, FileText, X } from 'lucide-react';
import { ADMIN_SUBJECTS, formatFileSize } from '../../services/adminService';
import {
  getPastPaperObjectUrl,
  getPastPaperQuestions,
  getPastPapers,
} from '../../services/studyLibraryService';
import { getStudyPlan } from '../../services/studyPlanService';
import { COMPULSORY_SUBJECTS, findOptionalSubjectById } from '../../config/fpscSubjects';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { StateView } from '../ui/StateView';
import styles from './PastPapersView.module.css';

const MY_SUBJECTS = 'mine';

function yearLabel(year) {
  return year === 'All' ? '' : ` in ${year}`;
}

export function PastPapersView({ bookmarkedIds = [], onToggleBookmark }) {
  const [subject, setSubject] = useState(MY_SUBJECTS);
  const [year, setYear] = useState('All');
  const [papers, setPapers] = useState([]);
  const [mySubjectTitles, setMySubjectTitles] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [activePaper, setActivePaper] = useState(null);
  const [objectUrl, setObjectUrl] = useState(null);
  const [viewerStatus, setViewerStatus] = useState('idle');
  const [viewerError, setViewerError] = useState('');
  const [questionsByPaper, setQuestionsByPaper] = useState({});
  const objectUrlRef = useRef(null);

  const revokeObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setObjectUrl(null);
  };

  const loadPapers = async () => {
    setStatus('loading');
    setError('');
    try {
      const [papersRes, planRes] = await Promise.all([
        getPastPapers({ subject: 'All', year: 'All' }),
        getStudyPlan().catch(() => null),
      ]);
      setPapers(papersRes.data);
      const selectedIds = Array.isArray(planRes?.data?.selectedOptionalIds)
        ? planRes.data.selectedOptionalIds
        : [];
      const titles = new Set(COMPULSORY_SUBJECTS.map((s) => s.title));
      for (const id of selectedIds) {
        const optional = findOptionalSubjectById(id);
        if (optional?.title) titles.add(optional.title);
      }
      setMySubjectTitles(titles);
      setStatus('ready');
    } catch (err) {
      setError(err.message || 'Could not load past papers.');
      setStatus('error');
    }
  };

  useEffect(() => {
    loadPapers();
  }, []);

  const years = useMemo(() => {
    const found = [...new Set(papers.map((p) => String(p.year)))].sort(
      (a, b) => Number(b) - Number(a)
    );
    return ['All', ...found];
  }, [papers]);

  const mySubjects = useMemo(() => {
    if (!mySubjectTitles) return new Set();
    return mySubjectTitles;
  }, [mySubjectTitles]);

  const subjectsWithNoPapers = useMemo(() => {
    if (!mySubjects.size) return [];
    const covered = new Set(papers.map((p) => p.subject));
    return [...mySubjects].filter((title) => !covered.has(title));
  }, [mySubjects, papers]);

  const visiblePapers = useMemo(() => {
    return papers.filter((paper) => {
      if (subject === MY_SUBJECTS) {
        if (mySubjects.size && !mySubjects.has(paper.subject)) return false;
      } else if (subject !== 'All' && paper.subject !== subject) {
        return false;
      }
      if (year !== 'All' && String(paper.year) !== String(year)) return false;
      return true;
    });
  }, [papers, subject, year, mySubjects]);

  useEffect(() => {
    if (!activePaper) {
      revokeObjectUrl();
      setViewerStatus('idle');
      setViewerError('');
      return;
    }
    let cancelled = false;
    setViewerStatus('loading');
    setViewerError('');
    revokeObjectUrl();
    getPastPaperObjectUrl(activePaper.id)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrlRef.current = url;
        setObjectUrl(url);
        setViewerStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setViewerError(err.message || 'This past paper could not be opened.');
        setViewerStatus('error');
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePaper]);

  useEffect(() => () => revokeObjectUrl(), []);

  const toggleQuestions = async (paper) => {
    const current = questionsByPaper[paper.id];
    if (current?.open) {
      setQuestionsByPaper((prev) => ({
        ...prev,
        [paper.id]: { ...prev[paper.id], open: false },
      }));
      return;
    }
    setQuestionsByPaper((prev) => ({
      ...prev,
      [paper.id]: { ...(prev[paper.id] || {}), open: true, status: 'loading', error: '' },
    }));
    if (current?.status === 'ready') {
      setQuestionsByPaper((prev) => ({
        ...prev,
        [paper.id]: { ...prev[paper.id], open: true },
      }));
      return;
    }
    try {
      const res = await getPastPaperQuestions(paper.id);
      setQuestionsByPaper((prev) => ({
        ...prev,
        [paper.id]: { open: true, status: 'ready', questions: res.questions },
      }));
    } catch (err) {
      setQuestionsByPaper((prev) => ({
        ...prev,
        [paper.id]: {
          open: true,
          status: 'error',
          error: err.message || 'Could not load questions for this paper.',
        },
      }));
    }
  };

  const renderQuestions = (paper) => {
    const state = questionsByPaper[paper.id];
    if (!state?.open) return null;
    return (
      <div className={styles.questionsPanel}>
        {state.status === 'loading' && (
          <p className={styles.questionsNote}>Loading questions...</p>
        )}
        {state.status === 'error' && (
          <p className={styles.questionsNote}>{state.error}</p>
        )}
        {state.status === 'ready' && state.questions.length === 0 && (
          <p className={styles.questionsNote}>
            No questions were extracted from this paper yet.
          </p>
        )}
        {state.status === 'ready' &&
          state.questions.map((q) => (
            <div key={q.id} className={styles.questionItem}>
              <div className={styles.questionHead}>
                <span className={styles.questionNumber}>Q{q.number ?? '—'}</span>
                <Badge tone={q.questionType === 'mcq' ? 'teal' : 'marigold'}>
                  {q.questionType === 'mcq' ? 'MCQ' : 'Descriptive'}
                </Badge>
                {q.section && <span className={styles.questionSection}>{q.section}</span>}
                {q.marks != null && (
                  <span className={styles.questionMarks}>{q.marks} marks</span>
                )}
                {q.topicTitle && (
                  <span className={styles.questionTopic}>{q.topicTitle}</span>
                )}
              </div>
              <p className={styles.questionText}>{q.text}</p>
              {Array.isArray(q.options) && q.options.length > 0 && (
                <ul className={styles.questionOptions}>
                  {q.options.map((option, index) => (
                    <li key={index}>{option}</li>
                  ))}
                </ul>
              )}
              <p className={styles.answerNote}>Answer not available yet</p>
            </div>
          ))}
      </div>
    );
  };

  const emptyMessage = (() => {
    if (subject === MY_SUBJECTS) {
      const base = `No papers yet for your subjects${yearLabel(year)}.`;
      if (subjectsWithNoPapers.length > 0) {
        const shown = subjectsWithNoPapers.slice(0, 4).join(', ');
        const more = subjectsWithNoPapers.length > 4 ? ` and ${subjectsWithNoPapers.length - 4} more` : '';
        return `${base} Still empty: ${shown}${more}.`;
      }
      return base;
    }
    if (subject !== 'All') {
      return `No papers yet for ${subject}${yearLabel(year)}.`;
    }
    return `No papers yet${yearLabel(year)}.`;
  })();

  return (
    <div className={styles.wrapper}>
      <div className={styles.filtersBar}>
        <div className={styles.filterGroup}>
          <label htmlFor="pp-subject" className={styles.filterLabel}>
            Subject
          </label>
          <select
            id="pp-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className={styles.select}
          >
            <option value={MY_SUBJECTS}>My subjects</option>
            <option value="All">All subjects</option>
            {ADMIN_SUBJECTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.filterGroup}>
          <label htmlFor="pp-year" className={styles.filterLabel}>
            Year
          </label>
          <select
            id="pp-year"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className={styles.select}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {status === 'loading' && <StateView status="loading" title="Loading past papers..." />}
      {status === 'error' && <StateView status="error" message={error} onRetry={loadPapers} />}
      {status === 'ready' && visiblePapers.length === 0 && (
        <StateView
          status="empty"
          title="No past papers match these filters"
          message={emptyMessage}
          actionLabel="Show all subjects"
          onRetry={() => {
            setSubject('All');
            setYear('All');
          }}
        />
      )}

      {status === 'ready' && visiblePapers.length > 0 && (
        <div className={styles.grid}>
          {visiblePapers.map((paper) => {
            const isBookmarked = bookmarkedIds.includes(paper.id);
            return (
              <Card key={paper.id} accent="teal" className={styles.paperCard}>
                <div className={styles.cardTop}>
                  <Badge tone="teal">{paper.paperCode}</Badge>
                  <Badge tone="marigold">{paper.year}</Badge>
                </div>
                <h3 className={styles.paperTitle}>{paper.title}</h3>
                <p className={styles.paperMeta}>
                  {paper.subject} • {paper.year}
                  {paper.fileSize ? ` • ${formatFileSize(paper.fileSize)} uploaded PDF` : ' • PDF'}
                  {paper.questionCount > 0 ? ` • ${paper.questionCount} questions` : ''}
                </p>
                <div className={styles.cardActions}>
                  <Button variant="primary" size="sm" onClick={() => setActivePaper(paper)}>
                    <FileText size={15} aria-hidden="true" />
                    Open PDF Viewer
                  </Button>
                  {paper.questionCount > 0 && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => toggleQuestions(paper)}
                      aria-expanded={Boolean(questionsByPaper[paper.id]?.open)}
                    >
                      <FileText size={15} aria-hidden="true" />
                      {questionsByPaper[paper.id]?.open ? 'Hide Questions' : 'Questions'}
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      onToggleBookmark({
                        id: paper.id,
                        type: 'Past Paper',
                        title: paper.title,
                        subtitle: `${paper.subject} • ${paper.year}`,
                      })
                    }
                  >
                    <Bookmark
                      size={15}
                      fill={isBookmarked ? 'currentColor' : 'none'}
                      aria-hidden="true"
                    />
                    {isBookmarked ? 'Saved' : 'Save'}
                  </Button>
                </div>
                {renderQuestions(paper)}
              </Card>
            );
          })}
        </div>
      )}

      {activePaper && (
        <Card accent="marigold" className={styles.viewerCard}>
          <div className={styles.viewerHeader}>
            <div>
              <Badge tone="marigold">PDF Viewer • Past Paper</Badge>
              <h2 className={styles.viewerTitle}>{activePaper.title}</h2>
            </div>
            <div className={styles.viewerControls}>
              {objectUrl && (
                <Button
                  as="a"
                  href={objectUrl}
                  download={activePaper.fileName || `${activePaper.id}.pdf`}
                  variant="secondary"
                  size="sm"
                >
                  <Download size={15} aria-hidden="true" />
                  Download PDF
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={() => setActivePaper(null)}>
                <X size={16} aria-hidden="true" />
                Close
              </Button>
            </div>
          </div>

          {viewerStatus === 'loading' && <StateView status="loading" title="Opening PDF..." />}
          {viewerStatus === 'error' && (
            <StateView
              status="error"
              title="Could not open PDF"
              message={viewerError}
              onRetry={() => setActivePaper({ ...activePaper })}
            />
          )}
          {viewerStatus === 'ready' && objectUrl && (
            <iframe
              title={`${activePaper.title} PDF`}
              src={objectUrl}
              className={styles.pdfFrame}
            />
          )}
        </Card>
      )}
    </div>
  );
}
