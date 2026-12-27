import { Link } from 'react-router-dom';
import { Logo } from '../ui/Logo';
import styles from './Footer.module.css';

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.inner}`}>
        <div className={styles.brandCol}>
          <Logo size={30} showText subtitle={null} />
          <p className={styles.note}>
            CSS exam preparation workspace for Pakistan. Study content comes from the
            app&apos;s own verified source library.
          </p>
        </div>
        <div className={styles.linksCol} aria-label="Footer navigation">
          <Link to="/" className={styles.link}>Home</Link>
          <Link to="/prepare" className={styles.link}>Prepare</Link>
          <Link to="/tests" className={styles.link}>Tests</Link>
          <Link to="/ask-ai" className={styles.link}>Ask AI</Link>
        </div>
      </div>
    </footer>
  );
}
