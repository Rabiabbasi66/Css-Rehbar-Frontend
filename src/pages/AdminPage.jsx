import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, FileUp, PlusCircle, ShieldCheck, UploadCloud, X } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { StateView } from '../components/ui/StateView';
import {
  ADMIN_SUBJECTS,
  ADMIN_YEARS,
  MAX_PDF_LABEL,
  createPendingMcq,
  formatFileSize,
  getAdminData,
  reviewPendingMcq,
  uploadPastPaperPdf,
  validatePdfFile,
} from '../services/adminService';
import styles from './AdminPage.module.css';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const EMPTY_OPTIONS = ['', '', '', ''];

export function AdminPage() {
  const [pdfs, setPdfs] = useState([]);
  const [mcqs, setMcqs] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');

  // Upload form
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState(ADMIN_SUBJECTS[0]);
  const [year, setYear] = useState(ADMIN_YEARS[1]);
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);

  // Create MCQ form
  const [mcqSubject, setMcqSubject] = useState(ADMIN_SUBJECTS[0]);
  const [mcqYear, setMcqYear] = useState(ADMIN_YEARS[1]);
  const [mcqPrompt, setMcqPrompt] = useState('');
  const [mcqOptions, setMcqOptions] = useState(EMPTY_OPTIONS);
  const [mcqCorrect, setMcqCorrect] = useState(0);
  const [mcqError, setMcqError] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [mcqSuccess, setMcqSuccess] = useState('');
  const [mcqSubmitting, setMcqSubmitting] = useState(false);

  const loadData = async () => {
    setStatus('loading');
    setError('');
    try {
      const res = await getAdminData();
      setPdfs(res.data.pdfs);
      setMcqs(res.data.mcqs);
      setStatus('ready');
    } catch (err) {
      setError(err.message || 'Could not load admin data.');
      setStatus('error');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleChooseFile = (file) => {
    setUploadError('');
    setUploadSuccess('');
    if (!file) return;
    const check = validatePdfFile(file);
    if (!check.valid) {
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setUploadError(check.error);
      return;
    }
    setSelectedFile(file);
    if (!title) {
      setTitle(file.name.replace(/\.pdf$/i, ''));
    }
  };

  const handleFileChange = (e) => {
    handleChooseFile(e.target.files?.[0]);
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setUploadError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (uploading) return;
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (uploading) return;
    const file = e.dataTransfer?.files?.[0];
    if (file) handleChooseFile(file);
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (uploading) return;
    setUploadError('');
    setUploadSuccess('');
    if (!selectedFile) {
      setUploadError('Choose a PDF file first.');
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    try {
      const res = await uploadPastPaperPdf({
        file: selectedFile,
        subject,
        year,
        title,
        onProgress: (value) => setUploadProgress(value),
      });
      setPdfs(res.data);
      setUploadSuccess(
        `"${title.trim()}" was uploaded and is now listed in Past Papers (${subject}, ${year}).`
      );
      setSelectedFile(null);
      setTitle('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setUploadError(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  const handleMcqDecision = async (mcqId, decision) => {
    setReviewError('');
    setMcqSuccess('');
    try {
      const res = await reviewPendingMcq(mcqId, decision);
      setMcqs(res.data);
    } catch (err) {
      setReviewError(err.message || 'Could not update MCQ status.');
    }
  };

  const handleOptionChange = (idx, value) => {
    setMcqOptions((prev) => prev.map((opt, i) => (i === idx ? value : opt)));
  };

  const handleCreateMcq = async (e) => {
    e.preventDefault();
    if (mcqSubmitting) return;
    setMcqError('');
    setMcqSuccess('');
    setMcqSubmitting(true);
    try {
      const res = await createPendingMcq({
        subject: mcqSubject,
        year: mcqYear,
        prompt: mcqPrompt,
        options: mcqOptions,
        correctIndex: Number(mcqCorrect),
      });
      setMcqs(res.data);
      setMcqPrompt('');
      setMcqOptions(EMPTY_OPTIONS);
      setMcqCorrect(0);
      setMcqSuccess('Pending MCQ created. It stays hidden from students until you approve it.');
    } catch (err) {
      setMcqError(err.message || 'Could not create the MCQ.');
    } finally {
      setMcqSubmitting(false);
    }
  };

  if (status === 'loading') {
    return (
      <div className="container">
        <StateView status="loading" title="Loading Admin Console..." />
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

  const pendingCount = mcqs.filter((m) => m.status === 'pending').length;
  const approvedCount = mcqs.filter((m) => m.status === 'approved').length;
  const rejectedCount = mcqs.filter((m) => m.status === 'rejected').length;

  return (
    <div className="container">
      <div className={styles.header}>
        <div>
          <div className={styles.titleRow}>
            <ShieldCheck size={22} color="#B83D19" aria-hidden="true" />
            <Badge tone="coral">Admin Role Only • Backend Enforced in Production</Badge>
          </div>
          <h1 className={styles.title}>Admin Content Console</h1>
          <p className={styles.subtitle}>
            Upload and tag past paper PDFs by subject &amp; year, create MCQs, and review pending
            questions before publishing.
          </p>
        </div>
        <Button as={Link} to="/profile" variant="secondary" size="sm">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to Profile
        </Button>
      </div>

      <div className={styles.grid}>
        {/* Upload PDFs */}
        <Card accent="teal" className={styles.panelCard}>
          <h2 className={styles.panelTitle}>Upload Past Paper PDF</h2>
          <form onSubmit={handleUploadSubmit} className={styles.uploadForm}>
            <div
              className={`${styles.dropzone} ${isDragging ? styles.dropzoneActive : ''} ${
                uploadError ? styles.dropzoneError : ''
              }`}
              role="group"
              aria-label="PDF upload drop area"
              aria-busy={uploading}
              data-testid="pdf-dropzone"
              onDragOver={handleDragOver}
              onDragEnter={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <UploadCloud size={30} className={styles.dropIcon} aria-hidden="true" />
              <p className={styles.dropTitle}>Drag and drop a PDF here</p>
              <p className={styles.dropOr}>or</p>
              <label htmlFor="pdf-file" className={styles.pickLabel}>
                Choose PDF
              </label>
              <input
                ref={fileInputRef}
                id="pdf-file"
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleFileChange}
                disabled={uploading}
                className={styles.srOnly}
              />
              <p className={styles.dropHint}>
                PDF only • Up to {MAX_PDF_LABEL} • Stored in this browser
              </p>

              {selectedFile && (
                <div className={styles.selectedFile}>
                  <span className={styles.selectedName}>
                    {selectedFile.name} ({formatFileSize(selectedFile.size)})
                  </span>
                  <button
                    type="button"
                    onClick={handleRemoveFile}
                    disabled={uploading}
                    className={styles.removeFileBtn}
                    aria-label={`Remove ${selectedFile.name}`}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            {uploadError && (
              <p className={styles.errorText} role="alert">
                {uploadError}
              </p>
            )}

            {uploading && uploadProgress !== null && (
              <div className={styles.progressWrap}>
                <div
                  className={styles.progressTrack}
                  role="progressbar"
                  aria-label="PDF upload progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={uploadProgress}
                >
                  <div
                    className={styles.progressFill}
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p className={styles.progressText} role="status">
                  {uploadProgress < 25
                    ? 'Checking PDF...'
                    : uploadProgress < 70
                      ? 'Saving PDF file in browser storage...'
                      : uploadProgress < 100
                        ? 'Publishing to Past Papers...'
                        : 'Done'}{' '}
                  {uploadProgress}%
                </p>
              </div>
            )}

            {uploadSuccess && (
              <p className={styles.successText} role="status">
                {uploadSuccess}
              </p>
            )}

            <Input
              label="Paper title"
              placeholder="e.g. Pakistan Affairs FPSC Paper 2024"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={uploading}
            />

            <div className={styles.rowTwo}>
              <div className={styles.field}>
                <label htmlFor="pdf-subject" className={styles.label}>
                  Subject
                </label>
                <select
                  id="pdf-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  disabled={uploading}
                  className={styles.select}
                >
                  {ADMIN_SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.field}>
                <label htmlFor="pdf-year" className={styles.label}>
                  Year
                </label>
                <select
                  id="pdf-year"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  disabled={uploading}
                  className={styles.select}
                >
                  {ADMIN_YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <Button type="submit" variant="primary" size="md" disabled={uploading}>
              <FileUp size={16} aria-hidden="true" />
              {uploading ? `Uploading... ${uploadProgress ?? 0}%` : 'Tag & Upload PDF'}
            </Button>
          </form>

          <div className={styles.pdfList}>
            {pdfs.length === 0 ? (
              <StateView
                status="empty"
                title="No uploaded PDFs yet"
                message="Select a PDF above and tag its subject and year."
              />
            ) : (
              pdfs.map((p) => (
                <div key={p.id} className={styles.pdfItem}>
                  <div className={styles.pdfItemBody}>
                    <strong className={styles.pdfTitle}>{p.title}</strong>
                    <p className={styles.pdfMeta}>
                      {p.fileName} • {p.subject} • {p.year}
                      {p.fileSize ? ` • ${formatFileSize(p.fileSize)}` : ''}
                    </p>
                  </div>
                  <Badge tone="teal">In Past Papers</Badge>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Approve MCQs */}
        <Card accent="marigold" className={styles.panelCard}>
          <div className={styles.panelHead}>
            <h2 className={styles.panelTitle}>Review MCQs</h2>
            <span className={styles.queueSummary}>
              Pending {pendingCount} • Approved {approvedCount} • Rejected {rejectedCount}
            </span>
          </div>

          <p className={styles.panelNote}>
            Pending and rejected questions are never shown to students. Approved questions appear
            in lesson quizzes, the MPT and the Grand Test.
          </p>

          {reviewError && (
            <p className={styles.errorText} role="alert">
              {reviewError}
            </p>
          )}

          <div className={styles.mcqList}>
            {mcqs.length === 0 && (
              <StateView
                status="empty"
                title="No MCQs in the review queue"
                message="Use the create form below to add a pending MCQ."
              />
            )}
            {mcqs.map((m) => (
              <div key={m.id} className={styles.mcqItem}>
                <div className={styles.mcqTop}>
                  <Badge tone="neutral">
                    {m.subject} • {m.year}
                  </Badge>
                  <Badge
                    tone={
                      m.status === 'approved'
                        ? 'teal'
                        : m.status === 'rejected'
                          ? 'coral'
                          : 'marigold'
                    }
                  >
                    {m.status}
                  </Badge>
                </div>

                <p className={styles.mcqPrompt}>{m.prompt}</p>
                <ol className={styles.mcqOptions}>
                  {m.options.map((opt, idx) => (
                    <li
                      key={`${m.id}-${idx}`}
                      className={idx === m.correctIndex ? styles.correctOpt : ''}
                    >
                      {opt}
                    </li>
                  ))}
                </ol>

                {m.status === 'pending' ? (
                  <div className={styles.mcqActions}>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => handleMcqDecision(m.id, 'approved')}
                    >
                      <Check size={15} aria-hidden="true" />
                      Approve
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleMcqDecision(m.id, 'rejected')}
                    >
                      <X size={15} aria-hidden="true" />
                      Reject
                    </Button>
                  </div>
                ) : (
                  <p className={styles.decisionNote}>
                    {m.status === 'approved'
                      ? 'Approved — live for students in quizzes and tests.'
                      : 'Rejected — hidden from students.'}
                  </p>
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Create Pending MCQ */}
      <Card accent="coral" className={`${styles.panelCard} ${styles.createCard}`}>
        <div className={styles.panelHead}>
          <h2 className={styles.panelTitle}>Create Pending MCQ</h2>
          <Badge tone="marigold">Needs Review</Badge>
        </div>
        <p className={styles.panelNote}>
          New questions are saved as pending. They will not appear to students until you approve
          them.
        </p>

        <form onSubmit={handleCreateMcq} className={styles.mcqForm} noValidate>
          {mcqError && (
            <p className={styles.errorText} role="alert">
              {mcqError}
            </p>
          )}
          {mcqSuccess && (
            <p className={styles.successText} role="status">
              {mcqSuccess}
            </p>
          )}

          <div className={styles.rowTwo}>
            <div className={styles.field}>
              <label htmlFor="mcq-subject" className={styles.label}>
                Subject
              </label>
              <select
                id="mcq-subject"
                value={mcqSubject}
                onChange={(e) => setMcqSubject(e.target.value)}
                disabled={mcqSubmitting}
                className={styles.select}
              >
                {ADMIN_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor="mcq-year" className={styles.label}>
                Year
              </label>
              <select
                id="mcq-year"
                value={mcqYear}
                onChange={(e) => setMcqYear(e.target.value)}
                disabled={mcqSubmitting}
                className={styles.select}
              >
                {ADMIN_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className={styles.field}>
            <label htmlFor="mcq-prompt" className={styles.label}>
              Question prompt
            </label>
            <textarea
              id="mcq-prompt"
              value={mcqPrompt}
              onChange={(e) => setMcqPrompt(e.target.value)}
              placeholder="Type the MCQ question here..."
              rows={3}
              disabled={mcqSubmitting}
              className={styles.textarea}
            />
          </div>

          <div className={styles.optionsGrid}>
            {OPTION_LETTERS.map((letter, idx) => (
              <div key={letter} className={styles.field}>
                <label htmlFor={`mcq-option-${idx}`} className={styles.label}>
                  Option {letter}
                </label>
                <input
                  id={`mcq-option-${idx}`}
                  type="text"
                  value={mcqOptions[idx]}
                  onChange={(e) => handleOptionChange(idx, e.target.value)}
                  placeholder={`Answer choice ${letter}`}
                  disabled={mcqSubmitting}
                  className={styles.textInput}
                />
              </div>
            ))}
          </div>

          <div className={styles.createFooter}>
            <div className={styles.field}>
              <label htmlFor="mcq-correct" className={styles.label}>
                Correct option
              </label>
              <select
                id="mcq-correct"
                value={mcqCorrect}
                onChange={(e) => setMcqCorrect(Number(e.target.value))}
                disabled={mcqSubmitting}
                className={styles.select}
              >
                {OPTION_LETTERS.map((letter, idx) => (
                  <option key={letter} value={idx}>
                    Option {letter}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" variant="primary" size="md" disabled={mcqSubmitting}>
              <PlusCircle size={16} aria-hidden="true" />
              {mcqSubmitting ? 'Saving pending MCQ...' : 'Add Pending MCQ'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
