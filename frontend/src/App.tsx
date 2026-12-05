import React from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { AnalyticsEvaluationPage } from './pages/AnalyticsEvaluationPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { ClinicalRulesPage } from './pages/ClinicalRulesPage';
import { DashboardPage } from './pages/DashboardPage';
import { EmergencyAlertsPage } from './pages/EmergencyAlertsPage';
import { LiveQueuePage } from './pages/LiveQueuePage';
import { LoginPage } from './pages/LoginPage';
import { PatientRecordsPage } from './pages/PatientRecordsPage';
import { PatientRegistrationPage } from './pages/PatientRegistrationPage';
import { SettingsPage } from './pages/SettingsPage';
import { TriageAssessmentPage } from './pages/TriageAssessmentPage';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Verifying clinical session...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

export function App() {
  const useHash = import.meta.env.VITE_PORTABLE_MODE === 'true' || window.location.protocol === 'file:';
  const Router = useHash ? HashRouter : BrowserRouter;

  return (
    <LanguageProvider>
      <AuthProvider>
        <Router>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="register" element={<PatientRegistrationPage />} />
              <Route path="triage" element={<TriageAssessmentPage />} />
              <Route path="triage/:patientId" element={<TriageAssessmentPage />} />
              <Route path="queue" element={<LiveQueuePage />} />
              <Route path="records" element={<PatientRecordsPage />} />
              <Route path="records/:patientId" element={<PatientRecordsPage />} />
              <Route path="analytics" element={<AnalyticsEvaluationPage />} />
              <Route path="alerts" element={<EmergencyAlertsPage />} />
              <Route path="rules" element={<ClinicalRulesPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="audit-logs" element={<AuditLogsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Router>
      </AuthProvider>
    </LanguageProvider>
  );
}

export default App;
