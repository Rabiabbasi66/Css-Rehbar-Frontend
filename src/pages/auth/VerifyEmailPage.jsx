import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, MailCheck, Send } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useAuth } from '../../context/AuthContext';
import styles from './AuthLayout.module.css';

export function VerifyEmailPage() {
  const { user, resendVerification, verifyEmail } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const verificationEmailSent = location.state?.verificationEmailSent !== false;

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const handleResend = async () => {
    setErrorMessage('');
    setStatusMessage('');
    setBusy(true);
    try {
      const res = await resendVerification();
      if (res?.alreadyVerified) {
        setStatusMessage('Your email is already verified. You can continue to your profile.');
      } else {
        setStatusMessage(`Verification email re-sent to ${res?.email || user?.email}.`);
      }
    } catch (err) {
      setErrorMessage(err.message || 'Could not resend verification email.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    setErrorMessage('');
    setStatusMessage('');
    setBusy(true);
    try {
      const profile = await verifyEmail();
      if (profile.emailVerified) {
        setStatusMessage('Email verified. Opening your profile...');
        navigate('/profile', { replace: true });
      } else {
        setErrorMessage(
          'Your email is not verified yet. Open the link in your inbox, then tap this button again.'
        );
      }
    } catch (err) {
      setErrorMessage(err.message || 'Verification check failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`container ${styles.wrapper}`}>
      <Card accent="teal" className={styles.card}>
        <div className={styles.header}>
          <Badge tone={user?.emailVerified ? 'teal' : 'marigold'}>
            {user?.emailVerified ? 'Verified' : 'Verification Pending'}
          </Badge>
          <h1 className={styles.title}>Verify your email address</h1>
          <p className={styles.subtitle}>
            {user
              ? `We sent a verification link to ${user.email}. Open it, then confirm below to unlock your study workspace.`
              : 'Please log in or register first so we can verify your email address.'}
          </p>
        </div>

        {errorMessage && (
          <div className={styles.alertError} role="alert" style={{ marginBottom: 'var(--space-4)' }}>
            {errorMessage}
          </div>
        )}

        {statusMessage && (
          <div className={styles.alertSuccess} role="status" style={{ marginBottom: 'var(--space-4)' }}>
            {statusMessage}
          </div>
        )}

        {user && !user.emailVerified && verificationEmailSent === false && !errorMessage && !statusMessage && (
          <div className={styles.alertError} role="alert" style={{ marginBottom: 'var(--space-4)' }}>
            Your account was created, but the verification email could not be sent. Tap
            &ldquo;Resend verification email&rdquo; to try again.
          </div>
        )}

        {user ? (
          <div className={styles.form}>
            {!user.emailVerified ? (
              <>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  onClick={handleCheckVerification}
                  disabled={busy}
                >
                  <CheckCircle2 size={18} aria-hidden="true" />
                  {busy ? 'Checking...' : "I've verified my email"}
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={handleResend}
                  disabled={busy}
                >
                  <Send size={16} aria-hidden="true" />
                  Resend verification email
                </Button>
              </>
            ) : (
              <Button as={Link} to="/profile" variant="primary" size="lg" style={{ width: '100%' }}>
                <MailCheck size={18} aria-hidden="true" />
                Continue to Profile
              </Button>
            )}
          </div>
        ) : (
          <div className={styles.form}>
            <Button as={Link} to="/login" variant="primary" size="lg" style={{ width: '100%' }}>
              Go to Log in
            </Button>
          </div>
        )}

        <p className={styles.hintNote}>
          After opening the link in your email, return to this page and tap &ldquo;I&rsquo;ve
          verified my email&rdquo;.
        </p>
      </Card>
    </div>
  );
}
