import styles from './Logo.module.css';

export function Logo({ size = 36, showText = true, subtitle = 'CSS Prep' }) {
  return (
    <span className={styles.logo}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={styles.mark}
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="10" fill="#0F4C5C" />
        {/* Open book left & right pages */}
        <path
          d="M7 27.5C7 26.3954 7.89543 25.5 9 25.5H19.5V31.5C16.5 30.2 12.5 29.8 7.8 30.6C7.35 30.68 7 30.33 7 29.87V27.5Z"
          fill="#F7F9FB"
        />
        <path
          d="M33 27.5C33 26.3954 32.1046 25.5 31 25.5H20.5V31.5C23.5 30.2 27.5 29.8 32.2 30.6C32.65 30.68 33 30.33 33 29.87V27.5Z"
          fill="#E3EFF2"
        />
        {/* Book spine */}
        <line x1="20" y1="25" x2="20" y2="32" stroke="#0F4C5C" strokeWidth="1.5" />
        {/* Upward steps rising from the open book */}
        <path
          d="M12 22.5H17.5V17.5H23V12.5H29"
          stroke="#F2A900"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Upward arrow tip */}
        <path
          d="M26 9.5L29.5 12.5L26 15.5"
          stroke="#E4572E"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showText && (
        <span className={styles.wordmark}>
          <span className={styles.name}>CSS Rehbar</span>
          {subtitle && <span className={styles.tag}>{subtitle}</span>}
        </span>
      )}
    </span>
  );
}
