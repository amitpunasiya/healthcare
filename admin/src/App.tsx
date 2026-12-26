import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import { AdminDashboard } from './pages/AdminDashboard';
import { VerificationQueuePage } from './pages/VerificationQueuePage';
import { CustomerManagementPage } from './pages/CustomerManagementPage';
import { ProviderManagementPage } from './pages/ProviderManagementPage';
import { LabManagementPage } from './pages/LabManagementPage';
import { LabEmployeeManagementPage } from './pages/LabEmployeeManagementPage';
import { ServiceProvidersPage } from './pages/ServiceProvidersPage';
import { ServiceManagementPage } from './pages/ServiceManagementPage';
import { BookingLedgerPage } from './pages/BookingLedgerPage';
import { ManualBookingDeskPage } from './pages/ManualBookingDeskPage';
import { AdminPaymentLedgerPage } from './pages/AdminPaymentLedgerPage';
import { AdminRefundManagementPage } from './pages/AdminRefundManagementPage';
import { AdminSettlementManagementPage } from './pages/AdminSettlementManagementPage';
import { ComplaintsSupportPage } from './pages/ComplaintsSupportPage';
import { GlobalUserSearchPage } from './pages/GlobalUserSearchPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { NotificationManagementPage } from './pages/NotificationManagementPage';
import { SmartPricingPage } from './pages/SmartPricingPage';
import { DiagnosticBookingsPage } from './pages/DiagnosticBookingsPage';
import { PolicyManagementPage } from './pages/PolicyManagementPage';
import { VitlojasLogo } from './components/VitlojasLogo';
import { OfflineBanner, ToastProvider } from './components/ui';

import {
  LayoutDashboard,
  ShieldCheck,
  Search,
  Users,
  Stethoscope,
  FlaskConical,
  Activity,
  HeartHandshake,
  UserCheck,
  Sliders,
  DollarSign,
  FileText,
  CalendarCheck,
  PlusCircle,
  CreditCard,
  RotateCcw,
  Landmark,
  LifeBuoy,
  Bell,
  LogOut,
  Menu,
  X,
} from 'lucide-react';

interface SidebarLinksProps {
  onLogout: () => void;
  onNavigate?: () => void;
}

const SidebarLinks: React.FC<SidebarLinksProps> = ({ onLogout, onNavigate }) => {
  const location = useLocation();
  const isActive = (path: string) => location.pathname === path;

  const handleLinkClick = () => {
    if (onNavigate) onNavigate();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginTop: '1.25rem', height: 'calc(100% - 60px)', justifyContent: 'space-between', overflowY: 'auto' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
        <Link to="/" onClick={handleLinkClick} className={`sidebar-link ${isActive('/') ? 'active' : ''}`}>
          <LayoutDashboard size={18} /> Dashboard
        </Link>
        <Link to="/search-users" onClick={handleLinkClick} className={`sidebar-link ${isActive('/search-users') ? 'active' : ''}`}>
          <Search size={18} /> Search Users (ID/Name)
        </Link>
        <Link to="/verifications" onClick={handleLinkClick} className={`sidebar-link ${isActive('/verifications') ? 'active' : ''}`}>
          <ShieldCheck size={18} /> Verification Queue
        </Link>
        <Link to="/customers" onClick={handleLinkClick} className={`sidebar-link ${isActive('/customers') ? 'active' : ''}`}>
          <Users size={18} /> Customers
        </Link>
        <Link to="/providers" onClick={handleLinkClick} className={`sidebar-link ${isActive('/providers') ? 'active' : ''}`}>
          <Stethoscope size={18} /> Providers
        </Link>
        <Link to="/labs" onClick={handleLinkClick} className={`sidebar-link ${isActive('/labs') ? 'active' : ''}`}>
          <FlaskConical size={18} /> Labs
        </Link>
        <Link to="/lab-employees" onClick={handleLinkClick} className={`sidebar-link ${isActive('/lab-employees') ? 'active' : ''}`}>
          <UserCheck size={18} /> Lab Employees
        </Link>

        {/* Specialized Service Providers */}
        <Link to="/physiotherapy" onClick={handleLinkClick} className={`sidebar-link ${isActive('/physiotherapy') ? 'active' : ''}`}>
          <Activity size={18} /> Physiotherapy
        </Link>
        <Link to="/occupational-therapy" onClick={handleLinkClick} className={`sidebar-link ${isActive('/occupational-therapy') ? 'active' : ''}`}>
          <HeartHandshake size={18} /> Occupational Therapy
        </Link>
        <Link to="/elder-care" onClick={handleLinkClick} className={`sidebar-link ${isActive('/elder-care') || isActive('/adult-care') ? 'active' : ''}`}>
          <UserCheck size={18} /> Elder Care
        </Link>

        <Link to="/services" onClick={handleLinkClick} className={`sidebar-link ${isActive('/services') ? 'active' : ''}`}>
          <Sliders size={18} /> Service & Revenue Management
        </Link>
        <Link to="/smart-pricing" onClick={handleLinkClick} className={`sidebar-link ${isActive('/smart-pricing') ? 'active' : ''}`}>
          <DollarSign size={18} /> Smart Pricing & Calculator
        </Link>
        <Link to="/policies" onClick={handleLinkClick} className={`sidebar-link ${isActive('/policies') ? 'active' : ''}`}>
          <FileText size={18} /> Policy Management
        </Link>
        <Link to="/diagnostic-bookings" onClick={handleLinkClick} className={`sidebar-link ${isActive('/diagnostic-bookings') ? 'active' : ''}`}>
          <FlaskConical size={18} /> Diagnostic Orders & Reports
        </Link>
        <Link to="/bookings" onClick={handleLinkClick} className={`sidebar-link ${isActive('/bookings') ? 'active' : ''}`}>
          <CalendarCheck size={18} /> Master Ledger
        </Link>
        <Link to="/manual-booking" onClick={handleLinkClick} className={`sidebar-link ${isActive('/manual-booking') ? 'active' : ''}`}>
          <PlusCircle size={18} /> Manual Booking Desk
        </Link>
        <Link to="/payments" onClick={handleLinkClick} className={`sidebar-link ${isActive('/payments') ? 'active' : ''}`}>
          <CreditCard size={18} /> Payment Ledger
        </Link>
        <Link to="/refunds" onClick={handleLinkClick} className={`sidebar-link ${isActive('/refunds') ? 'active' : ''}`}>
          <RotateCcw size={18} /> Refund Console
        </Link>
        <Link to="/settlements" onClick={handleLinkClick} className={`sidebar-link ${isActive('/settlements') ? 'active' : ''}`}>
          <Landmark size={18} /> Partner Settlements
        </Link>
        <Link to="/notifications" onClick={handleLinkClick} className={`sidebar-link ${isActive('/notifications') ? 'active' : ''}`}>
          <Bell size={18} /> Notifications
        </Link>
        <Link to="/complaints-support" onClick={handleLinkClick} className={`sidebar-link ${isActive('/complaints-support') ? 'active' : ''}`}>
          <LifeBuoy size={18} /> Complaints & Support
        </Link>
      </div>

      <div style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid #334155' }}>
        <button
          onClick={onLogout}
          className="sidebar-link"
          style={{ width: '100%', background: 'transparent', border: 'none', color: '#f87171', cursor: 'pointer', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <LogOut size={18} /> Sign Out
        </button>
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return !!localStorage.getItem('admin_token');
  });
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  useEffect(() => {
    const handleUnauthorized = () => {
      setIsAuthenticated(false);
    };

    window.addEventListener('admin_unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('admin_unauthorized', handleUnauthorized);
    };
  }, []);

  const handleLoginSuccess = () => {
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    localStorage.removeItem('admin_token');
    setIsAuthenticated(false);
  };

  if (!isAuthenticated) {
    return (
      <ToastProvider>
        <OfflineBanner />
        <AdminLoginPage onLoginSuccess={handleLoginSuccess} />
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
      <BrowserRouter>
        <div className="admin-layout">
        {/* Mobile Header Bar */}
        <header className="admin-mobile-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(!mobileDrawerOpen)}
              className="admin-menu-toggle-btn"
              aria-label="Toggle Navigation Drawer"
            >
              {mobileDrawerOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <VitlojasLogo size="sm" variant="icon" theme="light" />
              <div style={{ display: 'flex', alignItems: 'baseline', fontSize: '1rem', fontWeight: 900 }}>
                <span style={{ color: '#0f172a' }}>VITL</span>
                <span style={{ color: '#ca8a04' }}>OJAS</span>
                <span style={{ fontSize: '0.7rem', color: '#64748b', marginLeft: '4px', fontWeight: 700 }}>ADMIN</span>
              </div>
            </div>
          </div>
        </header>

        {/* Backdrop for Mobile Drawer */}
        {mobileDrawerOpen && (
          <div
            className="admin-drawer-backdrop"
            onClick={() => setMobileDrawerOpen(false)}
          />
        )}

        {/* Sidebar (Desktop fixed, Mobile sliding drawer) */}
        <aside className={`admin-sidebar ${mobileDrawerOpen ? 'mobile-open' : ''}`}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'white' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <VitlojasLogo size="sm" variant="icon" theme="dark" />
              <div>
                <div style={{ display: 'flex', alignItems: 'baseline', fontSize: '1.1rem', fontWeight: 900 }}>
                  <span style={{ color: '#ffffff' }}>VITL</span>
                  <span style={{ color: '#EFF76E', textShadow: '0 0 10px rgba(239, 247, 110, 0.4)' }}>OJAS</span>
                </div>
                <span style={{ fontSize: '0.65rem', display: 'block', color: '#ccff00', fontWeight: 800, letterSpacing: '0.1em' }}>ADMIN COMMAND CENTER</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              className="admin-drawer-close-btn"
              aria-label="Close Drawer"
            >
              <X size={20} />
            </button>
          </div>

          <SidebarLinks onLogout={handleLogout} onNavigate={() => setMobileDrawerOpen(false)} />
        </aside>

        <main className="admin-main">
          <OfflineBanner />
          <Routes>
            <Route path="/" element={<AdminDashboard />} />
            <Route path="/search-users" element={<GlobalUserSearchPage />} />
            <Route path="/user-search" element={<GlobalUserSearchPage />} />
            <Route path="/verifications" element={<VerificationQueuePage />} />
            <Route path="/customers" element={<CustomerManagementPage />} />
            <Route path="/providers" element={<ProviderManagementPage />} />
            <Route path="/labs" element={<LabManagementPage />} />
            <Route path="/lab-employees" element={<LabEmployeeManagementPage />} />

            <Route
              path="/physiotherapy"
              element={
                <ServiceProvidersPage
                  categorySlug="physiotherapy"
                  title="Physiotherapy Specialists"
                  subtitle="Manage registered physiotherapists, orthopedic rehab specialists, and home-visit therapists"
                />
              }
            />
            <Route
              path="/occupational-therapy"
              element={
                <ServiceProvidersPage
                  categorySlug="occupational-therapy"
                  title="Occupational Therapy Specialists"
                  subtitle="Manage pediatric and adult occupational therapists for functional recovery and independence"
                />
              }
            />
            <Route
              path="/elder-care"
              element={
                <ServiceProvidersPage
                  categorySlug="elder-care"
                  title="Elder Care Specialists"
                  subtitle="Manage senior companions, geriatric nurses, and daily living assistance providers"
                />
              }
            />
            <Route
              path="/adult-care"
              element={
                <ServiceProvidersPage
                  categorySlug="elder-care"
                  title="Elder Care Specialists"
                  subtitle="Manage senior companions, geriatric nurses, and daily living assistance providers"
                />
              }
            />

            <Route path="/services" element={<ServiceManagementPage />} />
            <Route path="/smart-pricing" element={<SmartPricingPage />} />
            <Route path="/policies" element={<PolicyManagementPage />} />
            <Route path="/diagnostic-bookings" element={<DiagnosticBookingsPage />} />
            <Route path="/bookings" element={<BookingLedgerPage />} />
            <Route path="/manual-booking" element={<ManualBookingDeskPage />} />
            <Route path="/payments" element={<AdminPaymentLedgerPage />} />
            <Route path="/refunds" element={<AdminRefundManagementPage />} />
            <Route path="/settlements" element={<AdminSettlementManagementPage />} />
            <Route path="/complaints-support" element={<ComplaintsSupportPage />} />
            <Route path="/notifications" element={<NotificationManagementPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
    </ToastProvider>
  );
};

export default App;
