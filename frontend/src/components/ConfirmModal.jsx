import React from 'react';
import { AlertTriangle } from 'lucide-react';

export default function ConfirmModal({
  open,
  title = 'Confirm',
  message = 'Are you sure?',
  variant = 'danger',
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  const isDanger = variant === 'danger';
  const iconBg = isDanger ? '#ffe4e6' : '#fef3c7';
  const iconColor = isDanger ? '#e11d48' : '#d97706';
  const btnBg = isDanger
    ? 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)'
    : 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.52)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
        padding: 16,
      }}
      onClick={onCancel}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: 20,
          padding: '22px 24px',
          width: '100%',
          maxWidth: 380,
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.28)',
          border: '1px solid #eef0f4',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              background: iconBg,
              color: iconColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <AlertTriangle size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ fontSize: 15.5, fontWeight: 800, color: '#111827' }}>{title}</h3>
            <p style={{ fontSize: 13, color: '#4b5563', marginTop: 3, lineHeight: 1.4 }}>
              {message}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={onCancel}>
            No
          </button>
          <button
            type="button"
            className="btn btn-sm"
            style={{
              background: btnBg,
              color: '#ffffff',
              minWidth: 70,
              justifyContent: 'center',
              boxShadow: isDanger
                ? '0 4px 12px rgba(225, 29, 72, 0.28)'
                : '0 4px 12px rgba(217, 119, 6, 0.28)',
            }}
            onClick={onConfirm}
          >
            Yes
          </button>
        </div>
      </div>
    </div>
  );
}
