import { useEffect, useState } from 'react';
import { Bookmark, Download, FileText, X } from 'lucide-react';
import { ADMIN_SUBJECTS, ADMIN_YEARS, formatFileSize } from '../../services/adminService';
import { getPastPapers } from '../../services/studyLibraryService';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { StateView } from '../ui/StateView';
import styles from './PastPapersView.module.css';

const SUBJECT_FILTERS = ['All', ...ADMIN_SUBJECTS];
const YEAR_FILTERS = ['All', ...ADMIN_YEARS];

export function PastPapersView({ bookmarkedIds = [], onToggleBookmark }) {
  const [subject, setSubject] = useState('All');
  const [year, setYear] = useState('All');
  const [papers, setPapers] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [activePaper, setActivePaper] = useState(null);
  const [pdfUrl, setPdfUrl] = useState(null);
  const [viewerStatus, setViewerStatus] = useState('idle');
  const [viewerError, setViewerError] = useState('');
  const [viewerNonce, setViewerNonce] = useState(0);

  const loadPapers = async () => {
    setStatus('loading');
    setError('');
    try {
      const res = await getPastPapers({ subject, year });
      setPapers(res.data);
      setStatus(res.data.length === 0 ? 'empty' : 'ready');
    } catch (err) {
      setError(err.message || 'Could not load past papers.');
      setStatus('error');
    }
  };

  useEffect(() => {
    loadPapers();
  }, [subject, year]);

  useEffect(() => {
    if (!activePaper) {
      setPdfUrl(null);
      setViewerStatus('idle');
      setViewerError('');
      return;
    }
    if (!activePaper.pdfUrl) {
      setPdfUrl(null);
      setViewerError('This past paper does not have a PDF file attached.');
      setViewerStatus('error');
      return;
    }
    setViewerError('');
    setPdfUrl(activePaper.pdfUrl);
    setViewerStatus('ready');
  }, [activePaper, viewerNonce]);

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
            {SUBJECT_FILTERS.map((s) => (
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
            {YEAR_FILTERS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {status === 'loading' && <StateView status="loading" title="Loading past papers..." />}
      {status === 'error' && <StateView status="error" message={error} onRetry={loadPapers} />}
      {status === 'empty' && (
        <StateView
          status="empty"
          title="No past papers match these filters"
          message="Try clearing the subject or year filter."
          actionLabel="Reset filters"
          onRetry={() => {
            setSubject('All');
            setYear('All');
          }}
        />
      )}

      {status === 'ready' && (
        <div className={styles.grid}>
          {papers.map((paper) => {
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
                </p>
                <div className={styles.cardActions}>
                  <Button variant="primary" size="sm" onClick={() => setActivePaper(paper)}>
                    <FileText size={15} aria-hidden="true" />
                    Open PDF Viewer
                  </Button>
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
              {pdfUrl && (
                <Button
                  as="a"
                  href={`${pdfUrl}${pdfUrl.includes('?') ? '&' : '?'}download=1`}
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
              onRetry={() => setViewerNonce((n) => n + 1)}
            />
          )}
          {viewerStatus === 'ready' && pdfUrl && (
            <iframe
              key={`${activePaper.id}-${viewerNonce}`}
              title={`${activePaper.title} PDF`}
              src={pdfUrl}
              className={styles.pdfFrame}
            />
          )}
        </Card>
      )}
    </div>
  );
}
