import React, { useEffect, useState } from 'react';
import { fetchProtectedBlobUrl } from '../utils/api';
import { FileText, ExternalLink, Lock } from 'lucide-react';

export function SecureAvatar({ userId, name, size = 36, refreshKey = 0 }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    let objectUrl = null;
    fetchProtectedBlobUrl(`/api/documents/user/${userId}/profile-pic`)
      .then(({ url }) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setSrc(url);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [userId, refreshKey]);

  if (src) {
    return (
      <img
        src={src}
        alt={name || 'Profile'}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          objectFit: 'cover',
          border: '2px solid rgba(245, 158, 11, 0.55)',
          flexShrink: 0,
        }}
      />
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: 'linear-gradient(135deg, #133B5C 0%, #0E7C66 100%)',
        border: '2px solid rgba(14, 124, 102, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#FFFFFF',
        fontWeight: 700,
        fontSize: Math.max(12, Math.round(size * 0.38)),
        flexShrink: 0,
      }}
    >
      {name?.[0]?.toUpperCase() || '?'}
    </div>
  );
}

export function SecureDocPreview({ path, label, height = 160 }) {
  const [blobInfo, setBlobInfo] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!path) return;
    let active = true;
    let objectUrl = null;
    setError(false);
    setBlobInfo(null);

    fetchProtectedBlobUrl(path)
      .then((info) => {
        if (!active) {
          URL.revokeObjectURL(info.url);
          return;
        }
        objectUrl = info.url;
        setBlobInfo(info);
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);

  if (error) {
    return (
      <div
        style={{
          height,
          borderRadius: 12,
          background: '#F8FAFC',
          border: '1px dashed #CBD5E1',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#64748B',
          fontSize: '0.8rem',
          gap: 6,
        }}
      >
        <Lock size={18} color="#94A3B8" />
        <span>Protected file unavailable</span>
      </div>
    );
  }

  if (!blobInfo) {
    return (
      <div
        style={{
          height,
          borderRadius: 12,
          background: '#F8FAFC',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#64748B',
          fontSize: '0.8rem',
        }}
      >
        Loading securely...
      </div>
    );
  }

  if (blobInfo.mime.includes('pdf')) {
    return (
      <div
        style={{
          height,
          borderRadius: 12,
          background: '#F8FAFC',
          border: '1px solid #E2E8F0',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          padding: 12,
        }}
      >
        <FileText size={28} color="var(--gold)" />
        <p style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--ink)' }}>{label || 'PDF Document'}</p>
        <a
          href={blobInfo.url}
          target="_blank"
          rel="noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            fontSize: '0.78rem',
            fontWeight: 600,
            color: 'var(--gold)',
            textDecoration: 'none',
          }}
        >
          Open Protected PDF <ExternalLink size={13} />
        </a>
      </div>
    );
  }

  return (
    <a href={blobInfo.url} target="_blank" rel="noreferrer" style={{ display: 'block' }}>
      <img
        src={blobInfo.url}
        alt={label || 'Protected Document'}
        style={{
          width: '100%',
          height,
          objectFit: 'cover',
          borderRadius: 12,
          border: '1px solid #E2E8F0',
          background: '#F8FAFC',
        }}
      />
    </a>
  );
}
