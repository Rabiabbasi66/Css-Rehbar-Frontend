import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { StateView } from '../ui/StateView';

/**
 * Frontend route guard for UX only.
 * The FastAPI backend verifies the Firebase ID token, email verification, and
 * server-side role on every protected request.
 */
export function ProtectedRoute({
  children,
  allowedRoles,
  requireVerified = false,
}) {
  const { user, isInitializing, authError, retrySession } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return (
      <div className="container">
        <StateView status="loading" title="Checking session..." />
      </div>
    );
  }

  if (!user && authError) {
    return (
      <div className="container" style={{ maxWidth: '580px' }}>
        <StateView
          status="error"
          title="Could not load your session"
          message={authError.message}
          onRetry={retrySession}
          actionLabel="Try again"
        />
        <div style={{ textAlign: 'center', marginTop: 'var(--space-4)' }}>
          <Button as={Link} to="/login" variant="primary" size="sm">
            Go to Log in
          </Button>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requireVerified && !user.emailVerified) {
    return <Navigate to="/verify-email" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="container" style={{ maxWidth: '580px' }}>
        <Card accent="coral">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
            <ShieldAlert size={24} color="#B83D19" aria-hidden="true" />
            <h1 style={{ margin: 0, fontSize: 'var(--text-2xl)' }}>Access Restricted</h1>
          </div>
          <p style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-5)' }}>
            Your current role (<strong>{user.role}</strong>) does not have permission to view this
            page. Required role: <strong>{allowedRoles.join(' or ')}</strong>.
          </p>
          <Button as={Link} to="/profile" variant="secondary" size="sm">
            Return to Profile
          </Button>
        </Card>
      </div>
    );
  }

  return children;
}
