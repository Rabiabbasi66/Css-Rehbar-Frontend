import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import { AuthProvider } from './context/AuthContext';
import { AdminPage } from './pages/AdminPage';
import { AskAiPage } from './pages/AskAiPage';
import { OverviewPage } from './pages/OverviewPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { PreparePage } from './pages/PreparePage';
import { ProfilePage } from './pages/ProfilePage';
import { TestsPage } from './pages/TestsPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';
import { ROLES } from './services/authService';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<OverviewPage />} />

            {/* Public Auth Routes */}
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
            <Route path="forgot-password" element={<ForgotPasswordPage />} />
            <Route path="verify-email" element={<VerifyEmailPage />} />

            {/* Login-required Routes (Backend enforces token, verification & role) */}
            <Route
              path="prepare"
              element={
                <ProtectedRoute allowedRoles={[ROLES.STUDENT, ROLES.ADMIN]} requireVerified>
                  <PreparePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="tests"
              element={
                <ProtectedRoute allowedRoles={[ROLES.STUDENT, ROLES.ADMIN]} requireVerified>
                  <TestsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="ask-ai"
              element={
                <ProtectedRoute allowedRoles={[ROLES.STUDENT, ROLES.ADMIN]} requireVerified>
                  <AskAiPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="profile"
              element={
                <ProtectedRoute
                  allowedRoles={[ROLES.STUDENT, ROLES.ADMIN]}
                  requireVerified
                >
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="admin"
              element={
                <ProtectedRoute allowedRoles={[ROLES.ADMIN]} requireVerified>
                  <AdminPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="*"
              element={
                <PlaceholderPage
                  title="Page Not Found"
                  description="The route you requested does not exist in this preview."
                  stepLabel="404"
                />
              }
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
