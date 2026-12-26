import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Download, X, Smartphone, Share2, PlusSquare } from 'lucide-react';
import { Button, Modal } from './ui';

export const PWAInstallBanner: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const lastDismissed =
      localStorage.getItem('vitlojas_pwa_dismissed') ||
      localStorage.getItem('carepulse_pwa_dismissed');
    if (lastDismissed && Date.now() - Number(lastDismissed) < 24 * 60 * 60 * 1000) {
      return;
    }

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;

    if (isStandalone) {
      return;
    }

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIosDevice);

    const handleBeforeInstall = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsVisible(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    if (isIosDevice && !isStandalone) {
      const timer = setTimeout(() => {
        setIsVisible(true);
      }, 3500);
      return () => clearTimeout(timer);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleInstallClick = async () => {
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }
    if (!deferredPrompt) return;

    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    setIsVisible(false);
  };

  const handleDismiss = () => {
    setIsVisible(false);
    setShowIOSGuide(false);
    const ts = Date.now().toString();
    localStorage.setItem('vitlojas_pwa_dismissed', ts);
    localStorage.setItem('carepulse_pwa_dismissed', ts);
  };

  const suppressOnFlowRoutes =
    location.pathname.startsWith('/auth') ||
    location.pathname.startsWith('/book') ||
    location.pathname.startsWith('/cart');

  if (!isVisible || suppressOnFlowRoutes) return null;

  return (
    <>
      <aside
        className="pwa-install-banner"
        aria-label="Install Vitlojas App"
        style={{
          position: 'fixed',
          bottom: 'calc(76px + env(safe-area-inset-bottom, 0px))',
          left: 'var(--space-3)',
          right: 'var(--space-3)',
          maxWidth: '460px',
          margin: '0 auto',
          backgroundColor: 'var(--color-surface)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-md)',
          border: '1px solid var(--color-border-strong)',
          padding: 'var(--space-3) var(--space-4)',
          zIndex: 998,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-3)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flex: 1, minWidth: 0 }}>
          <div
            style={{
              width: 'var(--touch-min)',
              height: 'var(--touch-min)',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--color-primary)',
              color: 'var(--color-text-inverse)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Smartphone size={20} strokeWidth={2} aria-hidden="true" />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--color-text)', lineHeight: 1.3 }}>
              Install Vitlojas App
            </div>
            <div
              style={{
                fontSize: 'var(--text-xs)',
                color: 'var(--color-text-muted)',
                marginTop: '2px',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {isIOS ? 'Add to Home Screen for quick access' : 'Add Vitlojas to your device'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexShrink: 0 }}>
          <Button
            size="sm"
            variant="primary"
            onClick={handleInstallClick}
            leftIcon={<Download size={14} strokeWidth={2} />}
          >
            Install
          </Button>
          <button
            type="button"
            onClick={handleDismiss}
            className="ui-icon-btn"
            aria-label="Dismiss install banner"
            title="Dismiss install banner"
          >
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </aside>

      <Modal
        open={showIOSGuide}
        onClose={() => setShowIOSGuide(false)}
        title="Install on iPhone / iPad"
        size="sm"
        footer={
          <Button variant="primary" fullWidth onClick={() => setShowIOSGuide(false)}>
            Done
          </Button>
        }
      >
        <ol
          style={{
            paddingLeft: 'var(--space-4)',
            fontSize: 'var(--text-sm)',
            color: 'var(--color-text-secondary)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-3)',
          }}
        >
          <li style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <Share2 size={18} strokeWidth={2} color="var(--color-primary)" aria-hidden="true" />
            <span>
              Tap the <strong>Share</strong> button in Safari.
            </span>
          </li>
          <li style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <PlusSquare size={18} strokeWidth={2} color="var(--color-primary)" aria-hidden="true" />
            <span>
              Scroll down and tap <strong>Add to Home Screen</strong>.
            </span>
          </li>
          <li>
            Tap <strong>Add</strong> in the top-right corner to install Vitlojas.
          </li>
        </ol>
      </Modal>
    </>
  );
};
