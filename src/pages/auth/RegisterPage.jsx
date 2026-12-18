import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, User } from 'lucide-react';
import { GoogleButton } from '../../components/auth/GoogleButton';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../context/AuthContext';
import { validateEmail, validatePassword, validateRequiredName } from '../../utils/validation';
import styles from './AuthLayout.module.css';

export function RegisterPage() {
  const { register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {
      name: validateRequiredName(name),
      email: validateEmail(email),
      password: validatePassword(password),
      confirmPassword:
        confirmPassword !== password ? 'Passwords do not match.' : '',
    };
    setFieldErrors(errors);
    if (Object.values(errors).some(Boolean)) return;

    setFormError('');
    setSubmitting(true);
    try {
      const result = await register({ name, email, password });
      navigate('/verify-email', {
        replace: true,
        state: { verificationEmailSent: result?.verificationEmailSent !== false },
      });
    } catch (err) {
      setFormError(err.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setFormError('');
    setSubmitting(true);
    try {
      await loginWithGoogle();
      navigate('/profile', { replace: true });
    } catch (err) {
      setFormError(err.message || 'Google sign up failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={`container ${styles.wrapper}`}>
      <Card accent="marigold" className={styles.card}>
        <div className={styles.header}>
          <Badge tone="marigold">Candidate Onboarding</Badge>
          <h1 className={styles.title}>Create your CSS Rehbar account</h1>
          <p className={styles.subtitle}>
            Set up your CSS preparation profile and verify your email to continue.
          </p>
        </div>

        <GoogleButton
          onClick={handleGoogleSignUp}
          disabled={submitting}
          label="Sign up with Google"
        />

        <div className={styles.divider}>or register with email</div>

        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          {formError && (
            <div className={styles.alertError} role="alert">
              {formError}
            </div>
          )}

          <Input
            label="Full name"
            type="text"
            autoComplete="name"
            placeholder="e.g. Hamza Tariq"
            icon={User}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldErrors.name}
            required
          />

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
            autoComplete="new-password"
            placeholder="At least 8 characters"
            icon={Lock}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            required
          />

          <Input
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            icon={Lock}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={fieldErrors.confirmPassword}
            required
          />

          <Button type="submit" variant="primary" size="lg" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>

        <p className={styles.footerText}>
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </Card>
    </div>
  );
}
