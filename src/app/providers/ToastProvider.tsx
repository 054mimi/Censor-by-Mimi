import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

interface ToastContextValue { showToast: (message: string, kind?: 'success' | 'error') => void }
const ToastContext = createContext<ToastContextValue | null>(null);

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

export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast must be used inside ToastProvider');
  return value;
}
