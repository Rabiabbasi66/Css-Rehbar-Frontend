import { Bookmark, Trash2 } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { StateView } from '../ui/StateView';
import styles from './NotebookView.module.css';

export function NotebookView({
  mistakes = [],
  bookmarks = [],
  onRemoveMistake,
  onRemoveBookmark,
}) {
  return (
    <div className={styles.grid}>
      <section aria-labelledby="mistakes-heading" className={styles.column}>
        <div className={styles.colHeader}>
          <h2 id="mistakes-heading" className={styles.colTitle}>
            Mistake Notebook ({mistakes.length})
          </h2>
          <p className={styles.colSub}>
            Wrong answers from Lesson Quizzes and Current Affairs MCQs appear here automatically.
          </p>
        </div>

        {mistakes.length === 0 ? (
          <StateView
            status="empty"
            title="No mistakes logged yet"
            message="Any incorrect answer in a Lesson Quiz or Current Affairs MCQ will be saved here for revision."
          />
        ) : (
          <div className={styles.stack}>
            {mistakes.map((m) => (
              <Card key={m.id} accent="coral" className={styles.itemCard}>
                <div className={styles.itemTop}>
                  <Badge tone="coral">{m.sourceLabel}</Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onRemoveMistake(m.id)}
                    aria-label="Remove mistake from notebook"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    Reviewed
                  </Button>
                </div>
                <p className={styles.prompt}>{m.prompt}</p>
                <p className={styles.wrongLine}>
                  <strong>Your answer:</strong> {m.chosenOption}
                </p>
                <p className={styles.correctLine}>
                  <strong>Correct answer:</strong> {m.correctOption}
                </p>
                <p className={styles.explain}>{m.explanation}</p>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="bookmarks-heading" className={styles.column}>
        <div className={styles.colHeader}>
          <h2 id="bookmarks-heading" className={styles.colTitle}>
            Bookmarks ({bookmarks.length})
          </h2>
          <p className={styles.colSub}>
            Saved lessons, past papers, and current affairs briefings for quick revision.
          </p>
        </div>

        {bookmarks.length === 0 ? (
          <StateView
            status="empty"
            title="No bookmarks yet"
            message="Use the Bookmark button on any lesson, past paper, or current affairs brief."
          />
        ) : (
          <div className={styles.stack}>
            {bookmarks.map((b) => (
              <Card key={b.id} accent="marigold" className={styles.itemCard}>
                <div className={styles.itemTop}>
                  <Badge tone="marigold">{b.type}</Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onRemoveBookmark(b)}
                    aria-label={`Remove bookmark ${b.title}`}
                  >
                    <Bookmark size={15} fill="currentColor" aria-hidden="true" />
                    Remove
                  </Button>
                </div>
                <h3 className={styles.bookmarkTitle}>{b.title}</h3>
                {b.subtitle && <p className={styles.explain}>{b.subtitle}</p>}
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
