import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Lock, Mail } from 'lucide-react';
import { GoogleButton } from '../../components/auth/GoogleButton';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../context/AuthContext';
import { validateEmail, validatePassword } from '../../utils/validation';
import styles from './AuthLayout.module.css';

export function LoginPage() {
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/profile';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {
      email: validateEmail(email),
      password: validatePassword(password),
    };
    setFieldErrors(errors);
    if (errors.email || errors.password) return;

    setFormError('');
    setSubmitting(true);
    try {
      await login({ email, password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setFormError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setFormError('');
    setSubmitting(true);
    try {
      await loginWithGoogle();
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setFormError(err.message || 'Google sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={`container ${styles.wrapper}`}>
      <Card accent="teal" className={styles.card}>
        <div className={styles.header}>
          <Badge tone="teal">Secure Sign-in</Badge>
          <h1 className={styles.title}>Log in to CSS Rehbar</h1>
          <p className={styles.subtitle}>
            Continue your CSS preparation across subjects, practice drills, and notes.
          </p>
        </div>

        <GoogleButton
          onClick={handleGoogleSignIn}
          disabled={submitting}
          label="Log in with Google"
        />

        <div className={styles.divider}>or with email</div>

        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          {formError && (
            <div className={styles.alertError} role="alert">
              {formError}
            </div>
          )}

          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="aspirant@example.com"
            icon={Mail}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
            required
          />

          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            placeholder="Minimum 8 characters"
            icon={Lock}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            required
          />

          <div className={styles.rowBetween}>
            <Link to="/forgot-password">Forgot password?</Link>
          </div>

          <Button type="submit" variant="primary" size="lg" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Log in'}
          </Button>
        </form>

        <p className={styles.footerText}>
          New to CSS Rehbar? <Link to="/register">Create an account</Link>
        </p>
      </Card>
    </div>
  );
}
