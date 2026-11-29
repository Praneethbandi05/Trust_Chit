import React from 'react';
import { SecureDocPreview } from '../SecureMedia';
import { KYC_DOC_LABELS, KYC_DOC_ORDER } from '../../constants/chitConfig';

export default function KycDocGrid({ documents = [], emptyText = 'Not uploaded', height = 150, compact = false }) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(auto-fit, minmax(${compact ? 95 : 220}px, 1fr))`,
        gap: compact ? 8 : 14,
        marginBottom: compact ? 8 : 16,
      }}
    >
      {KYC_DOC_ORDER.map((docType) => {
        const doc = documents.find((item) => item.doc_type === docType);
        const label = KYC_DOC_LABELS[docType];
        return (
          <div
            key={docType}
            style={{
              background: 'var(--surface-soft)',
              border: '1px solid var(--border)',
              borderRadius: compact ? 10 : 12,
              padding: compact ? 7 : 12,
            }}
          >
            <p style={{ fontWeight: 700, fontSize: compact ? '0.72rem' : '0.82rem', marginBottom: compact ? 5 : 8 }}>{label}</p>
            {doc ? (
              <SecureDocPreview path={`/api/documents/file/${doc.id}`} label={label} height={height} />
            ) : (
              <div
                style={{
                  height,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#E11D48',
                  fontSize: compact ? '0.71rem' : '0.8rem',
                  background: '#FFF1F2',
                  borderRadius: 8,
                }}
              >
                {emptyText}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
