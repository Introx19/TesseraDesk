import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

interface ModalOptions {
  message: string;
  title?: string;
  okText?: string;
  cancelText?: string;
  hideCancel?: boolean;
}

interface QueuedModal {
  options: ModalOptions;
  resolve: (value: boolean) => void;
}

interface ModalContextType {
  confirm: (options: ModalOptions | string) => Promise<boolean>;
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

function getFallbackCancelLabel(): string {
  try {
    const raw = localStorage.getItem('tesseradesk-settings');
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null && (parsed as { language?: unknown }).language === 'ru') {
        return 'Отмена';
      }
    }
  } catch {
    // Ignore storage errors in standalone/test environments
  }
  return 'Cancel';
}

export const ModalProvider = ({ children }: { children: ReactNode }) => {
  const [queue, setQueue] = useState<QueuedModal[]>([]);
  const resolvedRef = useRef<WeakSet<QueuedModal>>(new WeakSet());

  const activeModal = queue[0] ?? null;

  const confirm = useCallback((options: ModalOptions | string): Promise<boolean> => {
    return new Promise((resolve) => {
      const opts = typeof options === 'string' ? { message: options } : options;
      setQueue((prev) => [...prev, { options: opts, resolve }]);
    });
  }, []);

  const handleClose = useCallback((result: boolean) => {
    if (!activeModal || resolvedRef.current.has(activeModal)) return;
    resolvedRef.current.add(activeModal);
    activeModal.resolve(result);
    setQueue((prev) => prev.slice(1));
  }, [activeModal]);

  useEffect(() => {
    if (!activeModal || activeModal.options.hideCancel) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, handleClose]);

  return (
    <ModalContext.Provider value={{ confirm }}>
      {children}
      {activeModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            opacity: 1,
            transition: 'opacity 0.2s ease',
            animation: 'fadeIn 0.2s ease'
          }}
        >
          <div style={{
            background: 'var(--bg-modal)',
            border: '1px solid var(--accent)',
            borderRadius: '12px',
            padding: '20px',
            width: '300px',
            maxWidth: '90%',
            boxShadow: '0 10px 40px rgba(0,0,0,0.5)',
            transform: 'scale(1)',
            transition: 'transform 0.2s ease',
            animation: 'scaleIn 0.2s ease'
          }}>
            <h3 style={{ marginTop: 0, marginBottom: '15px', color: 'var(--text-main)', fontSize: '1.1em' }}>
              {activeModal.options.title || 'TesseraDesk'}
            </h3>
            <p style={{ color: 'var(--text-muted)', marginBottom: '20px', fontSize: '0.9em', whiteSpace: 'pre-line' }}>
              {activeModal.options.message}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              {!activeModal.options.hideCancel && (
                <button className="action-btn outline" onClick={() => handleClose(false)}>
                  {activeModal.options.cancelText || getFallbackCancelLabel()}
                </button>
              )}
              <button className="btn btn-primary" onClick={() => handleClose(true)}>
                {activeModal.options.okText || 'OK'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ModalContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components -- Context file co-exports hook/defaults alongside Provider
export const useModal = () => {
  const context = useContext(ModalContext);
  if (!context) {
    throw new Error('useModal must be used within a ModalProvider');
  }
  return context;
};
