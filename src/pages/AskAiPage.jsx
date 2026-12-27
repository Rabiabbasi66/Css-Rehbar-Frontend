import { useState } from 'react';
import { BookOpen, FileEdit, Search, Sparkles } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { StateView } from '../components/ui/StateView';
import { searchSources } from '../services/ragService';
import styles from './AskAiPage.module.css';

const QUICK_PROMPTS = [
  'Explain the 18th Amendment & NFC Award',
  'Summarize the Indus Waters Treaty (1960)',
  'What are the core rules for a CSS Precis?',
];

const KIND_LABELS = {
  syllabus: 'Syllabus',
  mpt: 'MPT syllabus',
  past_question: 'Past paper question',
  source: 'Source document',
  lesson: 'AI draft lesson',
};

function passageLabel(passage) {
  const parts = [];
  if (passage.sourceTitle) parts.push(passage.sourceTitle);
  if (passage.page != null) parts.push(`p. ${passage.page}`);
  if (passage.year) parts.push(String(passage.year));
  return parts.join(' • ') || KIND_LABELS[passage.kind] || passage.kind || 'Source';
}

export function AskAiPage() {
  const [activeTab, setActiveTab] = useState('chat'); // 'chat' | 'writing'

  // Chat state — real retrieval over the app's own source library.
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome-1',
      role: 'ai',
      text: 'Search the app\u2019s own source library for CSS questions. You will see the real source passages that were found — generated AI answers are not available yet.',
      passages: [],
    },
  ]);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState('');

  const handleSendQuestion = async (promptText) => {
    const text = (promptText ?? question).trim();
    if (!text) return;

    setChatError('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text }]);
    if (!promptText) setQuestion('');
    setChatBusy(true);

    try {
      const res = await searchSources(text);
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          role: 'ai',
          text:
            res.results.length === 0
              ? 'No matching source passages found in the app library.'
              : `${res.results.length} source passage${res.results.length === 1 ? '' : 's'} found.`,
          passages: res.results,
        },
      ]);
    } catch (err) {
      setChatError(err.message || 'Could not search the source library.');
    } finally {
      setChatBusy(false);
    }
  };

  return (
    <div className="container">
      <div className={styles.header}>
        <div>
          <Badge tone="teal">Source Library Search • Real Data Only</Badge>
          <h1 className={styles.title}>Ask AI &amp; Writing Practice</h1>
          <p className={styles.subtitle}>
            Search real source passages from the app library, or practice Essay &amp; Precis
            drafts.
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
            Source Search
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
              <span className={styles.quickLabel}>Try questions:</span>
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

                  {msg.role === 'ai' && Array.isArray(msg.passages) && msg.passages.length > 0 && (
                    <div className={styles.sourcesBlock}>
                      <span className={styles.sourcesHeading}>
                        <BookOpen size={13} aria-hidden="true" /> Passages:
                      </span>
                      <ul className={styles.sourcesList}>
                        {msg.passages.map((passage, index) => (
                          <li key={index} className={styles.passageItem}>
                            <span className={styles.passageKind}>
                              {KIND_LABELS[passage.kind] || passage.kind || 'Source'}
                              {passage.subject ? ` • ${passage.subject}` : ''}
                            </span>
                            <span className={styles.passageText}>{passage.text}</span>
                            <span className={styles.passageMeta}>{passageLabel(passage)}</span>
                          </li>
                        ))}
                      </ul>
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
                  label="Search the source library"
                  placeholder="e.g. How does the 18th Amendment affect NFC?"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                />
              </div>
              <Button type="submit" variant="primary" size="md" disabled={chatBusy}>
                <Search size={16} aria-hidden="true" />
                {chatBusy ? 'Searching...' : 'Search'}
              </Button>
            </form>
          </Card>
        </div>
      )}

      {activeTab === 'writing' && (
        <StateView
          status="empty"
          title="Essay & precis feedback is not available yet"
          message="AI writing feedback will be added with the AI features phase. Nothing is scored or made up here."
        />
      )}
    </div>
  );
}
