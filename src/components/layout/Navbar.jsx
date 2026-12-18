import { NavLink } from 'react-router-dom';
import { BookOpen, ClipboardCheck, Home, Sparkles, User } from 'lucide-react';
import { Logo } from '../ui/Logo';
import styles from './Navbar.module.css';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/prepare', label: 'Prepare', icon: BookOpen },
  { to: '/tests', label: 'Tests', icon: ClipboardCheck },
  { to: '/ask-ai', label: 'Ask AI', icon: Sparkles },
  { to: '/profile', label: 'Profile', icon: User },
];

export function Navbar() {
  return (
    <>
      <header className={styles.header}>
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <div className={`container ${styles.inner}`}>
          <NavLink to="/" className={styles.brand} aria-label="CSS Rehbar Home">
            <Logo size={36} showText subtitle="CSS Prep" />
          </NavLink>

          <nav className={styles.desktopNav} aria-label="Primary navigation">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `${styles.navLink} ${isActive ? styles.activeLink : ''}`
                }
              >
                <Icon size={16} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <nav className={styles.bottomBar} aria-label="Mobile navigation">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `${styles.bottomLink} ${isActive ? styles.activeBottomLink : ''}`
            }
          >
            <Icon size={20} strokeWidth={2} aria-hidden="true" />
            <span className={styles.bottomLabel}>{label}</span>
          </NavLink>
        ))}
      </nav>
    </>
  );
}
