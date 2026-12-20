import { useEffect, type ReactNode } from 'react';

interface ModalProps {
  title: string;
  onClose(): void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}

export function Modal({ title, onClose, children, footer, wide }: ModalProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="ord-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className={`ord-modal${wide ? ' ord-modal-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="ord-modal-head">
          <h2>{title}</h2>
          <button type="button" className="ord-btn ord-btn-ghost ord-icon" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="ord-modal-body">{children}</div>
        {footer && <div className="ord-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}
