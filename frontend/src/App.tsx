import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';

const ScrollToTop: React.FC = () => {
  const { pathname, search, hash } = useLocation();
  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  useEffect(() => {
    if (hash) return;
    const resetToTop = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };
    resetToTop();
    const raf = window.requestAnimationFrame(() => {
      resetToTop();
      const mainEl = document.getElementById('main-content');
      if (mainEl && document.activeElement !== mainEl) {
        mainEl.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [pathname, search, hash]);

  return null;
};
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { ServicesPage } from './pages/ServicesPage';
import { ServiceDetailsPage } from './pages/ServiceDetailsPage';
import { ProvidersPage } from './pages/ProvidersPage';
import { ProviderProfilePage } from './pages/ProviderProfilePage';
import { ClinicsPage, ClinicProfilePage } from './pages/ClinicsPage';
import { LabsPage, LabProfilePage } from './pages/LabsPage';
import { BookingWizardPage } from './pages/BookingWizardPage';
import { BookingSuccessPage } from './pages/BookingSuccessPage';
import { BookingLiveStatusPage } from './pages/BookingLiveStatusPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { BookingDetailsPage } from './pages/BookingDetailsPage';
import { CartPage } from './pages/CartPage';
import { MyLabReportsPage } from './pages/MyLabReportsPage';
import { LoginPage, RegisterPage, ForgotPasswordPage, ResetPasswordPage } from './pages/AuthPages';
import { CustomerDashboard } from './pages/CustomerDashboard';
import { CustomerProfilePage } from './pages/CustomerProfilePage';
import { CustomerCurrentBookingsPage } from './pages/CustomerCurrentBookingsPage';
import { CustomerBookingHistoryPage } from './pages/CustomerBookingHistoryPage';
import { HelpSupportPage } from './pages/HelpSupportPage';
import { SafetyPage } from './pages/SafetyPage';
import { ComplaintsPage } from './pages/ComplaintsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { CustomerSettingsPage } from './pages/CustomerSettingsPage';
import { ProviderDashboard } from './pages/ProviderDashboard';
import { ClinicDashboard } from './pages/ClinicDashboard';
import { LabDashboard } from './pages/LabDashboard';
import { LabReportsPage } from './pages/LabReportsPage';
import { ProviderBookingsPage } from './pages/ProviderBookingsPage';
import { ClinicBookingsPage } from './pages/ClinicBookingsPage';
import { LabBookingsPage } from './pages/LabBookingsPage';
import { LabEmployeePortal } from './pages/LabEmployeePortal';
import { CustomerPaymentsPage } from './pages/CustomerPaymentsPage';
import { ProviderEarningsPage } from './pages/ProviderEarningsPage';
import { ProviderMyProfilePage } from './pages/ProviderMyProfilePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProviderComplaintsPage } from './pages/ProviderComplaintsPage';
import { ProviderHelpSupportPage } from './pages/ProviderHelpSupportPage';
import { ProviderSafetyPage } from './pages/ProviderSafetyPage';
import { ProviderNotificationsPage } from './pages/ProviderNotificationsPage';
import { ProviderSettingsPage } from './pages/ProviderSettingsPage';
import { RegistrationCompletionDashboard } from './pages/RegistrationCompletionDashboard';
import { CustomerProfileMenuPage } from './pages/CustomerProfileMenuPage';
import { ProviderProfileMenuPage } from './pages/ProviderProfileMenuPage';
import { LabOwnerProfileMenuPage } from './pages/LabOwnerProfileMenuPage';
import { LabOwnerProfilePage } from './pages/LabOwnerProfilePage';
import { ProviderTeamPage } from './pages/ProviderTeamPage';
import { EmployeeProfileMenuPage } from './pages/EmployeeProfileMenuPage';
import { EmployeeProfilePage } from './pages/EmployeeProfilePage';
import { MyRatingsPage } from './pages/MyRatingsPage';
import { ReferEarnPage } from './pages/ReferEarnPage';
import { ProtectedRoute } from './components/ProtectedRoute';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineBanner, ToastProvider } from './components/ui';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { PoliciesPage } from './pages/PoliciesPage';
import { DeleteAccountPage } from './pages/DeleteAccountPage';
import { useAuth } from './context/AuthContext';

const RoleHomeRoute: React.FC = () => {
  const { user, token, loading } = useAuth();
  if (loading && token) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '65vh', gap: '1rem' }}>
        <div style={{ width: '40px', height: '40px', border: '3px solid #e2e8f0', borderTopColor: '#0284c7', borderRadius: '50%', animation: 'vitlojas-spin 0.8s linear infinite' }} />
        <p style={{ color: '#64748b', fontSize: '0.9rem', fontWeight: 600 }}>Loading your Vitlojas workspace...</p>
        <style>{`@keyframes vitlojas-spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }
  const role = String(user?.role || '').toUpperCase().trim();
  if (token && user) {
    if (role === 'PROVIDER') return <Navigate to="/provider/dashboard" replace />;
    if (role === 'LAB') return <Navigate to="/lab/dashboard" replace />;
    if (role === 'LAB_EMPLOYEE') return <Navigate to="/employee/portal" replace />;
    if (role === 'CLINIC') return <Navigate to="/clinic/dashboard" replace />;
  }
  return <HomePage />;
};

const RoleProfileRedirect: React.FC = () => {
  const { user } = useAuth();
  const role = String(user?.role || '').toUpperCase().trim();
  if (role === 'PROVIDER') return <ProviderMyProfilePage />;
  if (role === 'LAB') return <LabDashboard />;
  if (role === 'LAB_EMPLOYEE') return <LabEmployeePortal />;
  if (role === 'CLINIC') return <ClinicDashboard />;
  return <CustomerProfilePage />;
};

const RoleSettingsRedirect: React.FC = () => {
  const { user } = useAuth();
  const role = String(user?.role || '').toUpperCase().trim();
  if (role === 'PROVIDER' || role === 'LAB' || role === 'LAB_EMPLOYEE') return <ProviderSettingsPage />;
  return <CustomerSettingsPage />;
};

export const App: React.FC = () => {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <ScrollToTop />
          <div className="app-container">
            <OfflineBanner />
            <Navbar />
          <PWAInstallBanner />
          <main id="main-content" className="main-content" tabIndex={-1} style={{ outline: 'none' }}>
            <Routes>
              {/* Public & Role-Aware Entry Route */}
              <Route path="/" element={<RoleHomeRoute />} />
              <Route path="/services" element={<ServicesPage />} />
              <Route path="/services/:categorySlug" element={<ServiceDetailsPage />} />
              <Route path="/providers" element={<ProvidersPage />} />
              <Route path="/providers/:providerId" element={<ProviderProfilePage />} />
              <Route path="/clinics" element={<ClinicsPage />} />
              <Route path="/clinics/:clinicId" element={<ClinicProfilePage />} />
              <Route path="/labs" element={<LabsPage />} />
              <Route path="/labs/:labId" element={<LabProfilePage />} />
              <Route
                path="/cart"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'PROVIDER', 'LAB', 'LAB_EMPLOYEE', 'CLINIC', 'ADMIN']}>
                    <CartPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/my-reports"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'PROVIDER', 'LAB', 'LAB_EMPLOYEE', 'CLINIC', 'ADMIN']}>
                    <MyLabReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/book" element={<BookingWizardPage />} />
              <Route path="/book/*" element={<BookingWizardPage />} />
              <Route path="/book/:serviceId" element={<BookingWizardPage />} />
              <Route path="/booking-success/:bookingId" element={<BookingSuccessPage />} />
              <Route path="/booking-live/:bookingId" element={<BookingLiveStatusPage />} />
              <Route path="/auth/login" element={<LoginPage />} />
              <Route path="/auth/register" element={<RegisterPage />} />
              <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/auth/reset-password/:token" element={<ResetPasswordPage />} />
              <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
              <Route path="/privacy" element={<PrivacyPolicyPage />} />
              <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
              <Route path="/delete-account" element={<DeleteAccountPage />} />
              <Route path="/account-deletion" element={<DeleteAccountPage />} />

              {/* Authenticated Generic Routes - Deprecated Change Password Redirects to OTP-Secured Settings */}
              <Route
                path="/auth/change-password"
                element={
                  <ProtectedRoute>
                    <Navigate to="/settings" replace />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/change-password"
                element={
                  <ProtectedRoute>
                    <Navigate to="/settings" replace />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bookings"
                element={
                  <ProtectedRoute>
                    <MyBookingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/my-bookings"
                element={
                  <ProtectedRoute>
                    <MyBookingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bookings/:bookingId"
                element={
                  <ProtectedRoute>
                    <BookingDetailsPage />
                  </ProtectedRoute>
                }
              />

              {/* Customer Protected Profile & Account Management Routes */}
              <Route
                path="/customer/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <CustomerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/profile"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <CustomerProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/menu"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <CustomerProfileMenuPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/ratings"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <MyRatingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/refer-earn"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <ReferEarnPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <RoleProfileRedirect />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute>
                    <RoleSettingsRedirect />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/bookings/current"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <CustomerCurrentBookingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bookings/current"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <CustomerCurrentBookingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/bookings/history"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <CustomerBookingHistoryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bookings/history"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <CustomerBookingHistoryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/help-support"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <HelpSupportPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/support"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <HelpSupportPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/safety"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <SafetyPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/complaints"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <ComplaintsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/policies"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <PoliciesPage audience="PATIENT" />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/notifications"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <NotificationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/payments"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <CustomerPaymentsPage />
                  </ProtectedRoute>
                }
              />

              {/* Provider Protected Routes */}
              <Route
                path="/provider"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <ProviderDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <ProviderDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/profile"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <ProviderMyProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/bookings"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <ProviderBookingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/earnings"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <ProviderEarningsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/earnings"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <ProviderEarningsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/complaints"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <ProviderComplaintsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/help-support"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <ProviderHelpSupportPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/safety"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <ProviderSafetyPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/notifications"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <ProviderNotificationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/policies"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <PoliciesPage audience="PROVIDER" />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/settings"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <ProviderSettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/complete-registration"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <RegistrationCompletionDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/registration-dashboard"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <RegistrationCompletionDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/menu"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <ProviderProfileMenuPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/ratings"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <MyRatingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/provider/team"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'CLINIC', 'ADMIN']}>
                    <ProviderTeamPage />
                  </ProtectedRoute>
                }
              />

              {/* Clinic Protected Routes */}
              <Route
                path="/clinic/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['CLINIC', 'ADMIN']}>
                    <ClinicDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/clinic/bookings"
                element={
                  <ProtectedRoute allowedRoles={['CLINIC', 'ADMIN']}>
                    <ClinicBookingsPage />
                  </ProtectedRoute>
                }
              />

              {/* Lab Protected Routes */}
              <Route
                path="/lab/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['LAB', 'ADMIN']}>
                    <LabDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lab/menu"
                element={
                  <ProtectedRoute allowedRoles={['LAB', 'ADMIN']}>
                    <LabOwnerProfileMenuPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lab/profile"
                element={
                  <ProtectedRoute allowedRoles={['LAB', 'ADMIN']}>
                    <LabOwnerProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lab/bookings"
                element={
                  <ProtectedRoute allowedRoles={['LAB', 'ADMIN']}>
                    <LabBookingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lab/reports"
                element={
                  <ProtectedRoute allowedRoles={['LAB', 'ADMIN']}>
                    <LabReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lab/ratings"
                element={
                  <ProtectedRoute allowedRoles={['LAB', 'ADMIN']}>
                    <MyRatingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lab/help-support"
                element={
                  <ProtectedRoute allowedRoles={['LAB', 'ADMIN']}>
                    <ProviderHelpSupportPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lab/notifications"
                element={
                  <ProtectedRoute allowedRoles={['LAB', 'ADMIN']}>
                    <ProviderNotificationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lab/complaints"
                element={
                  <ProtectedRoute allowedRoles={['LAB', 'ADMIN']}>
                    <ProviderComplaintsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lab/settings"
                element={
                  <ProtectedRoute allowedRoles={['LAB', 'ADMIN']}>
                    <ProviderSettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lab/policies"
                element={
                  <ProtectedRoute allowedRoles={['LAB', 'ADMIN']}>
                    <PoliciesPage audience="LAB" />
                  </ProtectedRoute>
                }
              />

              {/* Lab Employee Protected Routes */}
              <Route
                path="/employee/portal"
                element={
                  <ProtectedRoute allowedRoles={['LAB_EMPLOYEE', 'LAB', 'ADMIN']}>
                    <LabEmployeePortal />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/employee/menu"
                element={
                  <ProtectedRoute allowedRoles={['LAB_EMPLOYEE', 'ADMIN']}>
                    <EmployeeProfileMenuPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/employee/profile"
                element={
                  <ProtectedRoute allowedRoles={['LAB_EMPLOYEE', 'ADMIN']}>
                    <EmployeeProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/employee/notifications"
                element={
                  <ProtectedRoute allowedRoles={['LAB_EMPLOYEE', 'ADMIN']}>
                    <ProviderNotificationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/employee/help-support"
                element={
                  <ProtectedRoute allowedRoles={['LAB_EMPLOYEE', 'ADMIN']}>
                    <ProviderHelpSupportPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/employee/safety"
                element={
                  <ProtectedRoute allowedRoles={['LAB_EMPLOYEE', 'ADMIN']}>
                    <ProviderSafetyPage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </main>
          <Footer />
          <MobileBottomNav />
        </div>
      </BrowserRouter>
    </AuthProvider>
    </ToastProvider>
  );
};

export default App;
