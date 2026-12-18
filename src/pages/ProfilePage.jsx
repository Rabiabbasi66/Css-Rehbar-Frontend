import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Settings, ShieldCheck, Trash2, UserCheck } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../services/authService';
import styles from './ProfilePage.module.css';

export function ProfilePage() {
  const { user, logout, updateSettings, deleteAccount } = useAuth();
  const navigate = useNavigate();

  const [attemptYear, setAttemptYear] = useState(user?.settings?.attemptYear || '2027');
  const [dailyHours, setDailyHours] = useState(user?.settings?.dailyHours || '4');
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsError, setSettingsError] = useState('');

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deletePhrase, setDeletePhrase] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleteRetryable, setDeleteRetryable] = useState(false);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleLogout = async () => {
    setActionError('');
    setBusy(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      setActionError(err.message || 'Could not log out. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSettingsSaved(false);
    setSettingsError('');
    setBusy(true);
    try {
      await updateSettings({ attemptYear, dailyHours });
      setSettingsSaved(true);
    } catch (err) {
      setSettingsError(err.message || 'Could not save settings. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deletePhrase.trim().toUpperCase() !== 'DELETE') return;
    setDeleteError('');
    setBusy(true);
    try {
      await deleteAccount();
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteError(err.message || 'Your account could not be deleted. Please try again.');
      setDeleteRetryable(Boolean(err.details?.retryable));
    } finally {
      setBusy(false);
    }
  };

  const handleCancelDelete = () => {
    setConfirmingDelete(false);
    setDeletePhrase('');
    setDeleteError('');
    setDeleteRetryable(false);
  };

  return (
    <div className="container">
      <div className={styles.stack}>
        <Card accent="teal">
          <div className={styles.cardHeader}>
            <div className={styles.titleRow}>
              <UserCheck size={24} color="#0F4C5C" aria-hidden="true" />
              <h1 className={styles.title}>Candidate Profile</h1>
            </div>
            <Badge tone={user?.role === ROLES.ADMIN ? 'coral' : 'teal'}>
              Role: {user?.role}
            </Badge>
          </div>

          <dl className={styles.detailsList}>
            <div className={styles.detailRow}>
              <dt>Name</dt>
              <dd>{user?.name}</dd>
            </div>
            <div className={styles.detailRow}>
              <dt>Email</dt>
              <dd>{user?.email}</dd>
            </div>
            <div className={styles.detailRow}>
              <dt>Email Verification</dt>
              <dd>{user?.emailVerified ? 'Verified' : 'Pending'}</dd>
            </div>
          </dl>

          {actionError && (
            <div className={styles.errorNotice} role="alert" style={{ marginBottom: 'var(--space-3)' }}>
              {actionError}
            </div>
          )}

          <div className={styles.actionsRow}>
            {user?.role === ROLES.ADMIN && (
              <Button as={Link} to="/admin" variant="secondary" size="md">
                <ShieldCheck size={17} aria-hidden="true" />
                Open Admin Console
              </Button>
            )}
            <Button variant="primary" size="md" onClick={handleLogout} disabled={busy}>
              <LogOut size={17} aria-hidden="true" />
              Log out
            </Button>
          </div>
        </Card>

        {/* Settings */}
        <Card accent="marigold">
          <div className={styles.titleRow} style={{ marginBottom: 'var(--space-3)' }}>
            <Settings size={20} color="#B37B00" aria-hidden="true" />
            <h2 className={styles.sectionTitle} style={{ margin: 0 }}>
              Study Settings
            </h2>
          </div>

          <form onSubmit={handleSaveSettings} className={styles.settingsForm}>
            <Input
              label="Target CSS Attempt Year"
              type="text"
              value={attemptYear}
              onChange={(e) => setAttemptYear(e.target.value)}
            />
            <Input
              label="Daily Study Target (Hours)"
              type="number"
              min="1"
              max="16"
              value={dailyHours}
              onChange={(e) => setDailyHours(e.target.value)}
            />
            {settingsSaved && (
              <p className={styles.savedNotice} role="status">
                Settings saved to your profile.
              </p>
            )}
            {settingsError && (
              <p className={styles.errorNotice} role="alert">
                {settingsError}
              </p>
            )}
            <div>
              <Button type="submit" variant="secondary" size="md" disabled={busy}>
                Save Settings
              </Button>
            </div>
          </form>
        </Card>

        {/* Delete Account */}
        <Card accent="coral">
          <h2 className={styles.sectionTitle}>Delete Account</h2>
          <p className={styles.dangerText}>
            Deleting your account permanently removes your profile, study plan, mistake notebook,
            bookmarks and sign-in account from CSS Rehbar. This cannot be undone.
          </p>

          {!confirmingDelete ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setConfirmingDelete(true)}
            >
              <Trash2 size={15} aria-hidden="true" />
              Delete Account
            </Button>
          ) : (
            <div className={styles.deleteConfirmBox}>
              {deleteError && (
                <div className={styles.errorNotice} role="alert">
                  {deleteError}
                </div>
              )}
              <Input
                label="Type DELETE to confirm account removal"
                placeholder="DELETE"
                value={deletePhrase}
                onChange={(e) => setDeletePhrase(e.target.value)}
              />
              <div className={styles.actionsRow}>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={busy || deletePhrase.trim().toUpperCase() !== 'DELETE'}
                  onClick={handleDeleteAccount}
                >
                  {deleteError && deleteRetryable
                    ? 'Retry Delete Account'
                    : 'Confirm Delete Account'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCancelDelete}
                  disabled={busy}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
