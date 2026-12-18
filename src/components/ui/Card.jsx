import styles from './Card.module.css';

export function Card({
  children,
  accent,
  interactive = false,
  className = '',
  as: Component = 'div',
  ...props
}) {
  const accentClass = accent ? styles[`accent-${accent}`] : '';
  const interactiveClass = interactive ? styles.interactive : '';
  return (
    <Component
      className={`${styles.card} ${accentClass} ${interactiveClass} ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}
