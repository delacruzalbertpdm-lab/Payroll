import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmModal({
  open,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger', // 'danger' | 'warning'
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
          padding: 24,
          width: '100%',
          maxWidth: 420,
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.28)',
          border: '1px solid #eef0f4',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                background: iconBg,
                color: iconColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AlertTriangle size={22} />
            </div>
            <div>
              <h3 style={{ fontSize: 16.5, fontWeight: 800, color: '#111827' }}>{title}</h3>
              <p style={{ fontSize: 12.5, color: '#6b7280', marginTop: 2 }}>
                Please confirm before continuing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#9ca3af',
              cursor: 'pointer',
              padding: 4,
            }}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div
          style={{
            marginTop: 14,
            padding: '12px 14px',
            borderRadius: 12,
            background: isDanger ? '#fff1f2' : '#fffbeb',
            border: `1px solid ${isDanger ? '#fecdd3' : '#fde68a'}`,
            fontSize: 13,
            color: '#1f2937',
            lineHeight: 1.5,
          }}
        >
          {message}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={onCancel}>
            {cancelText}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            style={{
              background: btnBg,
              color: '#ffffff',
              boxShadow: isDanger
                ? '0 4px 12px rgba(225, 29, 72, 0.3)'
                : '0 4px 12px rgba(217, 119, 6, 0.3)',
            }}
            onClick={onConfirm}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
