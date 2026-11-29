import React from 'react';
import Navbar from '../Navbar';

export default function LoadingSpinner({ withNavbar = false, fullScreen = false, label = '' }) {
  const spinner = (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: '4rem' }}>
      <div
        style={{
          width: 38,
          height: 38,
          border: '3px solid var(--gold)',
          borderTopColor: 'transparent',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
        }}
      />
      {label && <p style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>{label}</p>}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        {spinner}
      </div>
    );
  }

  if (withNavbar) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--canvas)' }}>
        <Navbar />
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
          {spinner}
        </div>
      </div>
    );
  }

  return spinner;
}
