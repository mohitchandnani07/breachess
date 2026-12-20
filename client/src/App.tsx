import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { AuthProvider } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';

import { Landing } from './pages/Landing';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from './pages/AuthPages';
import { Dashboard } from './pages/Dashboard';
import { SecurityScore } from './pages/SecurityScore';
import { BreachChecker } from './pages/BreachChecker';
import { PasswordLab } from './pages/PasswordLab';
import { PhishingDetector } from './pages/PhishingDetector';
import { UrlScanner } from './pages/UrlScanner';
import { WebsiteScanner } from './pages/WebsiteScanner';
import { SslChecker } from './pages/SslChecker';
import { DnsChecker } from './pages/DnsChecker';
import { IpChecker } from './pages/IpChecker';
import { FileScanner } from './pages/FileScanner';
import { QrScanner } from './pages/QrScanner';
import { TwoFactorGuide } from './pages/TwoFactorGuide';
import { QuizPage } from './pages/QuizPage';
import { NewsPage } from './pages/NewsPage';
import { ReportsPage } from './pages/ReportsPage';
import { HistoryPage } from './pages/HistoryPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminPage } from './pages/AdminPage';

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />

              {/* Authenticated Routes */}
              <Route element={<ProtectedRoute />}>
                <Route element={<Layout />}>
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/score" element={<SecurityScore />} />
                  <Route path="/breach-checker" element={<BreachChecker />} />
                  <Route path="/passwords" element={<PasswordLab />} />
                  <Route path="/phishing" element={<PhishingDetector />} />
                  <Route path="/url-scanner" element={<UrlScanner />} />
                  <Route path="/website-scanner" element={<WebsiteScanner />} />
                  <Route path="/ssl-checker" element={<SslChecker />} />
                  <Route path="/dns-checker" element={<DnsChecker />} />
                  <Route path="/ip-checker" element={<IpChecker />} />
                  <Route path="/file-scanner" element={<FileScanner />} />
                  <Route path="/qr-scanner" element={<QrScanner />} />
                  <Route path="/2fa-guide" element={<TwoFactorGuide />} />
                  <Route path="/quiz" element={<QuizPage />} />
                  <Route path="/news" element={<NewsPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/history" element={<HistoryPage />} />
                  <Route path="/notifications" element={<NotificationsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />

                  {/* Strictly RBAC-protected Admin Route */}
                  <Route element={<ProtectedRoute adminOnly />}>
                    <Route path="/admin" element={<AdminPage />} />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
