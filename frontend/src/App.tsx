import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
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
import { LoginPage, RegisterPage, ForgotPasswordPage, ResetPasswordPage, ChangePasswordPage } from './pages/AuthPages';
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
import { ProviderBookingsPage } from './pages/ProviderBookingsPage';
import { ClinicBookingsPage } from './pages/ClinicBookingsPage';
import { LabBookingsPage } from './pages/LabBookingsPage';
import { CustomerPaymentsPage } from './pages/CustomerPaymentsPage';
import { ProviderEarningsPage } from './pages/ProviderEarningsPage';
import { ProviderMyProfilePage } from './pages/ProviderMyProfilePage';
import { ProviderComplaintsPage } from './pages/ProviderComplaintsPage';
import { ProviderHelpSupportPage } from './pages/ProviderHelpSupportPage';
import { ProviderSafetyPage } from './pages/ProviderSafetyPage';
import { ProviderNotificationsPage } from './pages/ProviderNotificationsPage';
import { ProviderSettingsPage } from './pages/ProviderSettingsPage';
import { ProtectedRoute } from './components/ProtectedRoute';
import { MobileBottomNav } from './components/MobileBottomNav';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { DeleteAccountPage } from './pages/DeleteAccountPage';

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="app-container">
          <Navbar />
          <PWAInstallBanner />
          <main className="main-content">
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<HomePage />} />
              <Route path="/services" element={<ServicesPage />} />
              <Route path="/services/:categorySlug" element={<ServiceDetailsPage />} />
              <Route path="/providers" element={<ProvidersPage />} />
              <Route path="/providers/:providerId" element={<ProviderProfilePage />} />
              <Route path="/clinics" element={<ClinicsPage />} />
              <Route path="/clinics/:clinicId" element={<ClinicProfilePage />} />
              <Route path="/labs" element={<LabsPage />} />
              <Route path="/labs/:labId" element={<LabProfilePage />} />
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

              {/* Authenticated Generic Routes */}
              <Route
                path="/auth/change-password"
                element={
                  <ProtectedRoute>
                    <ChangePasswordPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/change-password"
                element={
                  <ProtectedRoute>
                    <ChangePasswordPage />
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
                path="/notifications"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <NotificationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}>
                    <CustomerSettingsPage />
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
                path="/provider/settings"
                element={
                  <ProtectedRoute allowedRoles={['PROVIDER', 'ADMIN']}>
                    <ProviderSettingsPage />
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
                path="/lab/bookings"
                element={
                  <ProtectedRoute allowedRoles={['LAB', 'ADMIN']}>
                    <LabBookingsPage />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </main>
          <Footer />
          <MobileBottomNav />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
