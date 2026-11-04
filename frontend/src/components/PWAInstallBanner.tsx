import React, { useState, useEffect } from 'react';
import { Download, X, Smartphone, Share2, PlusSquare } from 'lucide-react';

export const PWAInstallBanner: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    // Check if dismissed previously within 24 hours
    const lastDismissed = localStorage.getItem('carepulse_pwa_dismissed');
    if (lastDismissed && Date.now() - Number(lastDismissed) < 24 * 60 * 60 * 1000) {
      return;
    }

    // Check if already in standalone mode (already installed)
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;

    if (isStandalone) {
      return;
    }

    // iOS detection
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIosDevice);

    const handleBeforeInstall = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsVisible(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    // If on iOS and not standalone, show banner after a short delay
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
    const { outcome } = await deferredPrompt.userChoice;
    console.log('[CarePulse PWA] User install choice:', outcome);
    setDeferredPrompt(null);
    setIsVisible(false);
  };

  const handleDismiss = () => {
    setIsVisible(false);
    setShowIOSGuide(false);
    localStorage.setItem('carepulse_pwa_dismissed', Date.now().toString());
  };

  if (!isVisible) return null;

  return (
    <aside
      className="pwa-install-banner"
      aria-label="Install Vitlojas App"
      style={{
        position: 'fixed',
        bottom: 'calc(76px + env(safe-area-inset-bottom, 0px))',
        left: '12px',
        right: '12px',
        maxWidth: '460px',
        margin: '0 auto',
        backgroundColor: '#ffffff',
        borderRadius: '18px',
        boxShadow: '0 12px 30px -5px rgba(2, 132, 199, 0.25), 0 4px 10px rgba(0,0,0,0.06)',
        border: '1px solid #e0f2fe',
        padding: '0.85rem 1rem',
        zIndex: 998,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        animation: 'pwaSlideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, minWidth: 0 }}>
        <div
          style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #0284c7 0%, #0d9488 100%)',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            boxShadow: '0 4px 10px rgba(2, 132, 199, 0.3)',
          }}
        >
          <Smartphone size={22} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>
            Install Vitlojas App
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {isIOS ? 'Add to Home Screen for native experience' : 'Fast access & instant booking from your phone'}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
        <button
          onClick={handleInstallClick}
          style={{
            backgroundColor: '#0284c7',
            color: '#ffffff',
            padding: '0.45rem 0.85rem',
            borderRadius: '999px',
            fontSize: '0.785rem',
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            border: 'none',
            cursor: 'pointer',
            boxShadow: '0 3px 8px rgba(2, 132, 199, 0.35)',
          }}
        >
          <Download size={14} /> Install
        </button>
        <button
          onClick={handleDismiss}
          style={{
            backgroundColor: 'transparent',
            border: 'none',
            color: '#94a3b8',
            padding: '0.35rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
          aria-label="Dismiss banner"
        >
          <X size={18} />
        </button>
      </div>

      {showIOSGuide && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 1001,
          }}
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            style={{
              backgroundColor: 'white',
              width: '100%',
              maxWidth: '420px',
              borderRadius: '24px',
              padding: '1.5rem',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800 }}>Install on iPhone / iPad</h3>
              <button onClick={() => setShowIOSGuide(false)} style={{ background: 'none', border: 'none', color: '#64748b' }}>
                <X size={20} />
              </button>
            </div>
            <ol style={{ paddingLeft: '1.25rem', fontSize: '0.9rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                1. Tap the <Share2 size={18} color="#0284c7" /> <strong>Share</strong> button in Safari toolbar.
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                2. Scroll down and tap <PlusSquare size={18} color="#0284c7" /> <strong>Add to Home Screen</strong>.
              </li>
              <li>3. Tap <strong>Add</strong> in the top-right corner. Enjoy the native Vitlojas app!</li>
            </ol>
            <button
              onClick={() => setShowIOSGuide(false)}
              className="btn btn-primary"
              style={{ width: '100%', marginTop: '1.25rem', borderRadius: '12px', justifyContent: 'center' }}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
