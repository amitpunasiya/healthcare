import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { Button } from './Button';

export interface OfflineBannerProps {
  isOffline?: boolean;
  onRetry?: () => void;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({ isOffline: forcedOffline, onRetry }) => {
  const [browserOffline, setBrowserOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOffline = () => setBrowserOffline(true);
    const onOnline = () => setBrowserOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (!(forcedOffline ?? browserOffline)) return null;

  return (
    <div role="status" aria-live="polite" className="ui-offline-banner">
      <WifiOff size={16} strokeWidth={2} aria-hidden="true" />
      <span>You are offline. Check your internet connection to load or submit updates.</span>
      {onRetry ? (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
};
