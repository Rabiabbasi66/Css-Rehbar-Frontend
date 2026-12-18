import { AlertTriangle, Inbox, Loader2, RotateCcw } from 'lucide-react';
import { Button } from './Button';
import styles from './StateView.module.css';

export function StateView({
  status,
  title,
  message,
  onRetry,
  actionLabel = 'Try again',
}) {
  if (status === 'loading') {
    return (
      <div className={styles.stateBox} role="status" aria-live="polite">
        <Loader2 className={`${styles.icon} ${styles.spinner}`} size={28} aria-hidden="true" />
        <p className={styles.title}>{title || 'Loading...'}</p>
        {message && <p className={styles.message}>{message}</p>}
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className={`${styles.stateBox} ${styles.errorBox}`} role="alert">
        <AlertTriangle className={`${styles.icon} ${styles.errorIcon}`} size={28} aria-hidden="true" />
        <p className={styles.title}>{title || 'Something went wrong'}</p>
        <p className={styles.message}>{message || 'Unable to load this section right now.'}</p>
        {onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            <RotateCcw size={16} aria-hidden="true" />
            {actionLabel}
          </Button>
        )}
      </div>
    );
  }

  if (status === 'empty') {
    return (
      <div className={styles.stateBox}>
        <Inbox className={styles.icon} size={28} aria-hidden="true" />
        <p className={styles.title}>{title || 'Nothing to show yet'}</p>
        <p className={styles.message}>{message || 'Try adjusting your filters or search query.'}</p>
        {onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            {actionLabel}
          </Button>
        )}
      </div>
    );
  }

  return null;
}
