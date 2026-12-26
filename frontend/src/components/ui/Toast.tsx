import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastInput {
  type?: ToastType;
  title?: string;
  message: string;
  durationMs?: number;
}

interface ToastItem extends Required<Pick<ToastInput, 'type' | 'message'>> {
  id: string;
  title?: string;
}

interface ToastContextValue {
  showToast: (input: ToastInput) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const ICONS: Record<ToastType, React.ReactNode> = {
  success: <CheckCircle2 size={18} strokeWidth={2} color="var(--color-success)" aria-hidden="true" />,
  error: <AlertCircle size={18} strokeWidth={2} color="var(--color-danger)" aria-hidden="true" />,
  warning: <AlertTriangle size={18} strokeWidth={2} color="var(--color-warning)" aria-hidden="true" />,
  info: <Info size={18} strokeWidth={2} color="var(--color-info)" aria-hidden="true" />,
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    ({ type = 'info', title, message, durationMs = 4500 }: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
      if (durationMs > 0) {
        window.setTimeout(() => dismissToast(id), durationMs);
      }
    },
    [dismissToast]
  );

  const value: ToastContextValue = {
    showToast,
    success: (message, title) => showToast({ type: 'success', message, title }),
    error: (message, title) => showToast({ type: 'error', message, title }),
    warning: (message, title) => showToast({ type: 'warning', message, title }),
    info: (message, title) => showToast({ type: 'info', message, title }),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="ui-toast-region" aria-live="polite" aria-atomic="false">
        {toasts.map((item) => (
          <div key={item.id} role="status" className={`ui-toast ui-toast--${item.type}`}>
            <span style={{ display: 'inline-flex', marginTop: '2px' }}>{ICONS[item.type]}</span>
            <div className="ui-toast__body">
              {item.title ? <div className="ui-toast__title">{item.title}</div> : null}
              <div className="ui-toast__message">{item.message}</div>
            </div>
            <button
              type="button"
              className="ui-icon-btn"
              aria-label="Dismiss notification"
              onClick={() => dismissToast(item.id)}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
