import React from 'react';
import { X } from 'lucide-react';

export default function ModalShell({
  onClose,
  maxWidth = 640,
  padding = '1.75rem',
  zIndex = 120,
  hideDefaultClose = false,
  children,
}) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(11, 19, 43, 0.66)',
        backdropFilter: 'blur(4px)',
        zIndex,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        className="card animate-slide-up"
        style={{
          width: '100%',
          maxWidth,
          maxHeight: '90vh',
          overflowY: 'auto',
          padding,
          position: 'relative',
        }}
      >
        {!hideDefaultClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            style={{
              position: 'absolute',
              top: 16,
              right: 16,
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: '#64748B',
              zIndex: 2,
            }}
          >
            <X size={20} />
          </button>
        )}
        {children}
      </div>
    </div>
  );
}
