import { useId } from 'react';
import styles from './Input.module.css';

export function Input({
  label,
  hint,
  error,
  id: providedId,
  icon: Icon,
  className = '',
  ...props
}) {
  const generatedId = useId();
  const inputId = providedId || generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`${styles.field} ${className}`}>
      {label && (
        <label htmlFor={inputId} className={styles.label}>
          {label}
        </label>
      )}
      <div className={`${styles.inputWrap} ${error ? styles.hasError : ''}`}>
        {Icon && <Icon size={17} className={styles.icon} aria-hidden="true" />}
        <input
          id={inputId}
          className={`${styles.input} ${Icon ? styles.withIcon : ''}`}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          {...props}
        />
      </div>
      {error && (
        <p id={errorId} className={styles.errorText} role="alert">
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className={styles.hintText}>
          {hint}
        </p>
      )}
    </div>
  );
}
