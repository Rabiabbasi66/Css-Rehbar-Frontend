import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import styles from './AppLayout.module.css';

const PUBLIC_FOOTER_ROUTES = new Set(['/', '/prepare', '/tests', '/ask-ai']);

export function AppLayout() {
  const { pathname } = useLocation();
  const showFooter = PUBLIC_FOOTER_ROUTES.has(pathname);

  return (
    <div className={styles.shell}>
      <Navbar />
      <main id="main-content" className={styles.main} tabIndex={-1}>
        <Outlet />
      </main>
      {showFooter && <Footer />}
    </div>
  );
}
