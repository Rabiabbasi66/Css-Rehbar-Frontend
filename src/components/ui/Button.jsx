import styles from './Button.module.css';

export function Button({
  as: Component = 'button',
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  ...props
}) {
  const isNativeButton = Component === 'button';
  return (
    <Component
      {...(isNativeButton ? { type } : {})}
      className={`${styles.button} ${styles[variant]} ${styles[size]} ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}
