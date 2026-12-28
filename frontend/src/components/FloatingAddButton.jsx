import React from 'react';
import { Plus } from 'lucide-react';

export default function FloatingAddButton({ title = 'Add New', onClick }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className="no-print"
      style={{
        position: 'fixed',
        bottom: 28,
        right: 28,
        width: 56,
        height: 56,
        borderRadius: '50%',
        border: 'none',
        background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
        color: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        boxShadow: '0 10px 28px rgba(124, 58, 237, 0.42), 0 4px 10px rgba(15, 23, 42, 0.16)',
        zIndex: 50,
        transition: 'transform 0.18s ease, box-shadow 0.18s ease',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'scale(1.07)';
        e.currentTarget.style.boxShadow =
          '0 14px 32px rgba(124, 58, 237, 0.52), 0 6px 14px rgba(15, 23, 42, 0.2)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'scale(1)';
        e.currentTarget.style.boxShadow =
          '0 10px 28px rgba(124, 58, 237, 0.42), 0 4px 10px rgba(15, 23, 42, 0.16)';
      }}
    >
      <Plus size={26} strokeWidth={2.5} />
    </button>
  );
}
