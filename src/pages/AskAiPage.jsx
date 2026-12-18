import { useState } from 'react';
import { AlertTriangle, BookOpen, FileEdit, Flag, Send, Sparkles } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import {
  askSampleAi,
  evaluateSampleWriting,
  reportWrongAiAnswer,
} from '../services/aiSampleService';
import styles from './AskAiPage.module.css';

const QUICK_PROMPTS = [
  'Explain the 18th Amendment & NFC Award',
  'Summarize the Indus Waters Treaty (1960)',
  'What are the core rules for a CSS Precis?',
];

export function AskAiPage() {
  const [activeTab, setActiveTab] = useState('chat'); // 'chat' | 'writing'

  // Chat state
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome-1',
      role: 'ai',
      text: 'Ask a CSS syllabus question to see a sample response with cited sources. All replies here are offline sample responses—no API keys are used.',
      sources: ['CSS Rehbar Sample Knowledge Base'],
      reported: false,
    },
  ]);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState('');
  const [reportingId, setReportingId] = useState(null);
  const [reportReason, setReportReason] = useState('');

  // Writing practice state
  const [writingMode, setWritingMode] = useState('essay'); // 'essay' | 'precis'
  const [draftText, setDraftText] = useState('');
  const [writingFeedback, setWritingFeedback] = useState(null);
  const [writingBusy, setWritingBusy] = useState(false);
  const [writingError, setWritingError] = useState('');

  const handleSendQuestion = async (promptText) => {
    const text = (promptText ?? question).trim();
    if (!text) return;

    setChatError('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text }]);
    if (!promptText) setQuestion('');
    setChatBusy(true);

    try {
      const res = await askSampleAi(text);
      setMessages((prev) => [
        ...prev,
        {
          id: res.data.id,
          role: 'ai',
          text: res.data.answer,
          sources: res.data.sources,
          reported: false,
        },
      ]);
    } catch (err) {
      setChatError(err.message || 'Could not get sample response.');
    } finally {
      setChatBusy(false);
    }
  };

  const handleSubmitReport = async (messageId) => {
    await reportWrongAiAnswer({ messageId, reason: reportReason });
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, reported: true } : m))
    );
    setReportingId(null);
    setReportReason('');
  };

  const handleEvaluateWriting = async (e) => {
    e.preventDefault();
    setWritingError('');
    setWritingBusy(true);
    try {
      const res = await evaluateSampleWriting({ mode: writingMode, text: draftText });
      setWritingFeedback(res.data);
    } catch (err) {
      setWritingError(err.message || 'Could not evaluate draft.');
    } finally {
      setWritingBusy(false);
    }
  };

  return (
    <div className="container">
      <div className={styles.header}>
        <div>
          <Badge tone="teal">Sample Responses Only • No API Keys</Badge>
          <h1 className={styles.title}>Ask AI &amp; Writing Practice</h1>
          <p className={styles.subtitle}>
            Explore cited CSS study Q&amp;A or practice Essay &amp; Precis drafts with instant
            sample feedback.
          </p>
        </div>

        <div className={styles.tabSwitch} role="tablist" aria-label="Ask AI modes">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'chat'}
            className={`${styles.tabBtn} ${activeTab === 'chat' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('chat')}
          >
            <Sparkles size={16} aria-hidden="true" />
            Ask AI Chat
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'writing'}
            className={`${styles.tabBtn} ${activeTab === 'writing' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('writing')}
          >
            <FileEdit size={16} aria-hidden="true" />
            Essay &amp; Precis Practice
          </button>
        </div>
      </div>

      {activeTab === 'chat' && (
        <div className={styles.chatLayout}>
          <Card accent="teal" className={styles.chatCard}>
            <div className={styles.quickRow}>
              <span className={styles.quickLabel}>Try sample questions:</span>
              <div className={styles.quickBtns}>
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    className={styles.quickChip}
                    onClick={() => handleSendQuestion(qp)}
                    disabled={chatBusy}
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.messagesList} aria-live="polite">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`${styles.msgBubble} ${
                    msg.role === 'user' ? styles.userMsg : styles.aiMsg
                  }`}
                >
                  <p className={styles.msgText}>{msg.text}</p>

                  {msg.role === 'ai' && msg.sources && (
                    <div className={styles.sourcesBlock}>
                      <span className={styles.sourcesHeading}>
                        <BookOpen size={13} aria-hidden="true" /> Sources:
                      </span>
                      <ul className={styles.sourcesList}>
                        {msg.sources.map((src) => (
                          <li key={src}>{src}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {msg.role === 'ai' && (
                    <div className={styles.reportRow}>
                      {msg.reported ? (
                        <Badge tone="coral">Reported for review</Badge>
                      ) : reportingId === msg.id ? (
                        <div className={styles.reportForm}>
                          <input
                            type="text"
                            placeholder="What seems inaccurate? (optional)"
                            value={reportReason}
                            onChange={(e) => setReportReason(e.target.value)}
                            className={styles.reportInput}
                          />
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleSubmitReport(msg.id)}
                          >
                            Submit Report
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setReportingId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className={styles.reportBtn}
                          onClick={() => setReportingId(msg.id)}
                        >
                          <Flag size={13} aria-hidden="true" />
                          Report wrong answer
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {chatError && (
              <p className={styles.errorText} role="alert">
                {chatError}
              </p>
            )}

            <form
              className={styles.inputRow}
              onSubmit={(e) => {
                e.preventDefault();
                handleSendQuestion();
              }}
            >
              <div className={styles.inputGrow}>
                <Input
                  label="Ask a CSS question"
                  placeholder="e.g. How does the 18th Amendment affect NFC?"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                />
              </div>
              <Button type="submit" variant="primary" size="md" disabled={chatBusy}>
                <Send size={16} aria-hidden="true" />
                {chatBusy ? 'Thinking...' : 'Ask'}
              </Button>
            </form>
          </Card>
        </div>
      )}

      {activeTab === 'writing' && (
        <div className={styles.writingGrid}>
          <Card accent="marigold" className={styles.writingCard}>
            <div className={styles.modeRow} role="group" aria-label="Writing practice mode">
              <Button
                variant={writingMode === 'essay' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => {
                  setWritingMode('essay');
                  setWritingFeedback(null);
                }}
              >
                Essay Paragraph / Outline
              </Button>
              <Button
                variant={writingMode === 'precis' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => {
                  setWritingMode('precis');
                  setWritingFeedback(null);
                }}
              >
                Precis Condensation
              </Button>
            </div>

            <form onSubmit={handleEvaluateWriting} className={styles.writingForm}>
              <label htmlFor="draft-textarea" className={styles.textareaLabel}>
                {writingMode === 'essay'
                  ? 'Draft an essay introduction or analytical paragraph (min 15 words)'
                  : 'Write your one-third precis draft (min 15 words)'}
              </label>
              <textarea
                id="draft-textarea"
                rows={8}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder="Paste or type your practice draft here..."
                className={styles.textarea}
              />

              {writingError && (
                <p className={styles.errorText} role="alert">
                  {writingError}
                </p>
              )}

              <Button type="submit" variant="primary" size="lg" disabled={writingBusy}>
                {writingBusy ? 'Reviewing...' : 'Get Sample Feedback'}
              </Button>
            </form>
          </Card>

          <Card accent="coral" className={styles.feedbackCard}>
            <div className={styles.disclaimerBanner}>
              <AlertTriangle size={16} aria-hidden="true" />
              <span>Practice Feedback Only — Not an official FPSC score</span>
            </div>

            {!writingFeedback ? (
              <p className={styles.emptyFeedback}>
                Submit a draft on the left to see structured sample feedback on word count, clarity,
                and CSS exam alignment.
              </p>
            ) : (
              <div className={styles.feedbackBody}>
                <div className={styles.feedbackHeader}>
                  <Badge tone="marigold">{writingFeedback.indicativeBand}</Badge>
                  <span className={styles.wordCount}>{writingFeedback.wordCount} words</span>
                </div>

                <h2 className={styles.fbHeading}>Strengths</h2>
                <ul className={styles.fbList}>
                  {writingFeedback.strengths.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>

                <h2 className={styles.fbHeading}>Suggested Improvements</h2>
                <ul className={styles.fbList}>
                  {writingFeedback.improvements.map((imp) => (
                    <li key={imp}>{imp}</li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
