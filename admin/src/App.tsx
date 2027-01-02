import React, { useState, useEffect, useRef } from 'react';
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
import { LabReportsManagementPage } from './pages/LabReportsManagementPage';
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
  ChevronDown,
  ChevronRight,
} from 'lucide-react';

const AdminScrollToTop: React.FC = () => {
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
      const mainEl = document.getElementById('admin-main-content');
      if (mainEl) mainEl.scrollTop = 0;
    };
    resetToTop();
    const raf = window.requestAnimationFrame(() => {
      resetToTop();
      const mainEl = document.getElementById('admin-main-content');
      if (mainEl && document.activeElement !== mainEl) {
        mainEl.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [pathname, search, hash]);

  return null;
};

interface NavGroup {
  id: string;
  label: string;
  items: {
    to: string;
    label: string;
    icon: React.ReactNode;
    aliases?: string[];
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: <LayoutDashboard size={18} strokeWidth={2} aria-hidden="true" /> },
      {
        to: '/search-users',
        label: 'Search Users',
        icon: <Search size={18} strokeWidth={2} aria-hidden="true" />,
        aliases: ['/user-search'],
      },
      { to: '/verifications', label: 'Verification Queue', icon: <ShieldCheck size={18} strokeWidth={2} aria-hidden="true" /> },
    ],
  },
  {
    id: 'users-partners',
    label: 'Users & Partners',
    items: [
      { to: '/customers', label: 'Customers', icon: <Users size={18} strokeWidth={2} aria-hidden="true" /> },
      { to: '/providers', label: 'Providers', icon: <Stethoscope size={18} strokeWidth={2} aria-hidden="true" /> },
      { to: '/labs', label: 'Labs', icon: <FlaskConical size={18} strokeWidth={2} aria-hidden="true" /> },
      { to: '/lab-employees', label: 'Lab Employees', icon: <UserCheck size={18} strokeWidth={2} aria-hidden="true" /> },
      { to: '/physiotherapy', label: 'Physiotherapy', icon: <Activity size={18} strokeWidth={2} aria-hidden="true" /> },
      { to: '/occupational-therapy', label: 'Occupational Therapy', icon: <HeartHandshake size={18} strokeWidth={2} aria-hidden="true" /> },
      {
        to: '/elder-care',
        label: 'Elder Care',
        icon: <UserCheck size={18} strokeWidth={2} aria-hidden="true" />,
      },
    ],
  },
  {
    id: 'catalog-pricing',
    label: 'Services & Pricing',
    items: [
      { to: '/services', label: 'Services & Revenue', icon: <Sliders size={18} strokeWidth={2} aria-hidden="true" /> },
      { to: '/smart-pricing', label: 'Smart Pricing', icon: <DollarSign size={18} strokeWidth={2} aria-hidden="true" /> },
      { to: '/policies', label: 'Policy Management', icon: <FileText size={18} strokeWidth={2} aria-hidden="true" /> },
    ],
  },
  {
    id: 'bookings-ops',
    label: 'Bookings & Dispatch',
    items: [
      { to: '/diagnostic-bookings', label: 'Diagnostic Orders', icon: <FlaskConical size={18} strokeWidth={2} aria-hidden="true" /> },
      { to: '/lab-reports', label: 'Laboratory Reports', icon: <FileText size={18} strokeWidth={2} aria-hidden="true" /> },
      { to: '/bookings', label: 'Master Ledger', icon: <CalendarCheck size={18} strokeWidth={2} aria-hidden="true" /> },
      { to: '/manual-booking', label: 'Manual Booking Desk', icon: <PlusCircle size={18} strokeWidth={2} aria-hidden="true" /> },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    items: [
      { to: '/payments', label: 'Payment Ledger', icon: <CreditCard size={18} strokeWidth={2} aria-hidden="true" /> },
      { to: '/refunds', label: 'Refund Console', icon: <RotateCcw size={18} strokeWidth={2} aria-hidden="true" /> },
      { to: '/settlements', label: 'Partner Settlements', icon: <Landmark size={18} strokeWidth={2} aria-hidden="true" /> },
    ],
  },
  {
    id: 'support-alerts',
    label: 'Support & Alerts',
    items: [
      { to: '/notifications', label: 'Notifications', icon: <Bell size={18} strokeWidth={2} aria-hidden="true" /> },
      { to: '/complaints-support', label: 'Complaints & Support', icon: <LifeBuoy size={18} strokeWidth={2} aria-hidden="true" /> },
    ],
  },
];

interface SidebarLinksProps {
  onLogout: () => void;
  onNavigate?: () => void;
}

const SidebarLinks: React.FC<SidebarLinksProps> = ({ onLogout, onNavigate }) => {
  const location = useLocation();
  const isItemActive = (to: string, aliases?: string[]) =>
    location.pathname === to || Boolean(aliases?.includes(location.pathname));

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    NAV_GROUPS.forEach((group) => {
      initial[group.id] = true;
    });
    return initial;
  });

  useEffect(() => {
    const activeGroup = NAV_GROUPS.find((g) =>
      g.items.some((item) => isItemActive(item.to, item.aliases))
    );
    if (activeGroup) {
      setExpandedGroups((prev) => (prev[activeGroup.id] ? prev : { ...prev, [activeGroup.id]: true }));
    }
  }, [location.pathname]);

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <>
      <nav aria-label="Admin Portal Navigation" className="admin-sidebar__nav">
        {NAV_GROUPS.map((group) => {
          const isOpen = expandedGroups[group.id] ?? true;
          const groupPanelId = `nav-group-${group.id}`;
          return (
            <div key={group.id} className="sidebar-section">
              <button
                type="button"
                className="sidebar-section-btn"
                aria-expanded={isOpen}
                aria-controls={groupPanelId}
                onClick={() => toggleGroup(group.id)}
              >
                <span>{group.label}</span>
                {isOpen ? (
                  <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <ChevronRight size={14} strokeWidth={2} aria-hidden="true" />
                )}
              </button>
              {isOpen ? (
                <div id={groupPanelId} className="sidebar-section-links">
                  {group.items.map((item) => {
                    const active = isItemActive(item.to, item.aliases);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onNavigate}
                        aria-current={active ? 'page' : undefined}
                        className={`sidebar-link ${active ? 'active' : ''}`}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>

      <div className="admin-sidebar__footer">
        <button type="button" onClick={onLogout} className="sidebar-logout-btn">
          <LogOut size={18} strokeWidth={2} aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </>
  );
};

export const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return !!localStorage.getItem('admin_token');
  });
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const handleUnauthorized = () => {
      setIsAuthenticated(false);
    };

    window.addEventListener('admin_unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('admin_unauthorized', handleUnauthorized);
    };
  }, []);

  useEffect(() => {
    if (!mobileDrawerOpen) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        toggleBtnRef.current?.focus();
      }
      return;
    }

    wasOpenRef.current = true;
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileDrawerOpen]);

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
        <AdminScrollToTop />
        <div className="admin-layout">
          <header className="admin-mobile-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
              <button
                ref={toggleBtnRef}
                type="button"
                onClick={() => setMobileDrawerOpen((prev) => !prev)}
                className="admin-menu-toggle-btn"
                aria-label="Toggle Navigation Drawer"
                aria-expanded={mobileDrawerOpen}
                aria-controls="admin-sidebar-nav"
              >
                {mobileDrawerOpen ? <X size={20} strokeWidth={2} /> : <Menu size={20} strokeWidth={2} />}
              </button>
              <VitlojasLogo size="sm" variant="full" theme="light" />
            </div>
          </header>

          {mobileDrawerOpen ? (
            <div
              className="admin-drawer-backdrop"
              aria-hidden="true"
              onClick={() => setMobileDrawerOpen(false)}
            />
          ) : null}

          <aside
            id="admin-sidebar-nav"
            className={`admin-sidebar ${mobileDrawerOpen ? 'mobile-open' : ''}`}
          >
            <div className="admin-sidebar__brand">
              <VitlojasLogo size="sm" variant="full" theme="dark" />
              <button
                ref={closeBtnRef}
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="admin-drawer-close-btn"
                aria-label="Close navigation menu"
              >
                <X size={20} strokeWidth={2} />
              </button>
            </div>

            <SidebarLinks onLogout={handleLogout} onNavigate={() => setMobileDrawerOpen(false)} />
          </aside>

          <main id="admin-main-content" className="admin-main" tabIndex={-1} style={{ outline: 'none' }}>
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

              <Route path="/services" element={<ServiceManagementPage />} />
              <Route path="/smart-pricing" element={<SmartPricingPage />} />
              <Route path="/policies" element={<PolicyManagementPage />} />
              <Route path="/diagnostic-bookings" element={<DiagnosticBookingsPage />} />
              <Route path="/lab-reports" element={<LabReportsManagementPage />} />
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
