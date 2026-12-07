/* Censor by Mimi source guide: Application-wide React context provider consumed by dashboard routes and components. */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

interface ToastContextValue { showToast: (message: string, kind?: 'success' | 'error') => void }
const ToastContext = createContext<ToastContextValue | null>(null);

/** Application context provider ToastProvider; composes shared state/services with the dashboard UI for its feature area. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; kind: 'success' | 'error'; key: number } | null>(null);
  const showToast = useCallback((message: string, kind: 'success' | 'error' = 'success') => {
    const key=Date.now();
    setToast({ message, kind, key });
    window.setTimeout(() => setToast(current => current?.key === key ? null : current), 2800);
  }, []);
  const value = useMemo(() => ({ showToast }), [showToast]);
  return <ToastContext.Provider value={value}>{children}{toast && <div key={toast.key} className={`app-toast ${toast.kind}`} role="status" aria-live="polite">{toast.message}</div>}</ToastContext.Provider>;
}

/** Shared React hook useToast; composes shared state/services with the dashboard UI for its feature area. */
export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast must be used inside ToastProvider');
  return value;
}
