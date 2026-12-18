import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../context/AuthContext';
import { validateEmail } from '../../utils/validation';
import styles from './AuthLayout.module.css';

export function ForgotPasswordPage() {
  const { requestReset } = useAuth();
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [formError, setFormError] = useState('');
  const [sentEmail, setSentEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validateEmail(email);
    setFieldError(err);
    if (err) return;

    setFormError('');
    setSubmitting(true);
    try {
      const res = await requestReset(email);
      setSentEmail(res.email);
    } catch (error) {
      setFormError(error.message || 'Could not send reset email.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={`container ${styles.wrapper}`}>
      <Card accent="coral" className={styles.card}>
        <div className={styles.header}>
          <Badge tone="coral">Account Recovery</Badge>
          <h1 className={styles.title}>Reset your password</h1>
          <p className={styles.subtitle}>
            Enter your email address and we will send a password reset link.
          </p>
        </div>

        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          {formError && (
            <div className={styles.alertError} role="alert">
              {formError}
            </div>
          )}

          {sentEmail && (
            <div className={styles.alertSuccess} role="status">
              If an account exists for <strong>{sentEmail}</strong>, a password reset link is on its
              way. Check your inbox and spam folder.
            </div>
          )}

          <Input
            label="Registered email"
            type="email"
            autoComplete="email"
            placeholder="aspirant@example.com"
            icon={Mail}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldError}
            required
          />

          <Button type="submit" variant="primary" size="lg" disabled={submitting}>
            {submitting ? 'Sending link...' : 'Send reset link'}
          </Button>
        </form>

        <p className={styles.footerText}>
          <Link to="/login" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <ArrowLeft size={15} aria-hidden="true" />
            Back to Log in
          </Link>
        </p>
      </Card>
    </div>
  );
}
