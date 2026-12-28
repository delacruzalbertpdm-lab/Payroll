
import React, { useState } from 'react';
import { LockKeyhole, User, Eye, EyeOff } from 'lucide-react';

export default function Login({ onLogin, notice = '' }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await onLogin(username, password);
    } catch (err) {
      setError(err.message || 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-topbar" />
      <form className="auth-card" onSubmit={handleSubmit}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
          <img
            src="/gf-fabian-logo.png"
            alt="G.F Fabian Construction"
            style={{
              height: 54,
              borderRadius: 8,
              objectFit: 'contain',
              boxShadow: '0 4px 12px rgba(15, 23, 42, 0.16)',
            }}
          />
        </div>
        <h1>G.F FABIAN CONSTRUCTION</h1>
        <p>Payroll System • Login to your account</p>

        {error && <div className="auth-error">{error}</div>}
        {!error && notice && (
          <div
            style={{
              padding: '10px 12px',
              marginBottom: 14,
              color: '#92400e',
              background: '#fef3c7',
              border: '1px solid #fde68a',
              borderRadius: 6,
              fontSize: 12.5,
              fontWeight: 500,
              textAlign: 'center',
            }}
          >
            {notice}
          </div>
        )}

        <div className="auth-field">
          <div className="auth-field-icon">
            <User size={16} />
          </div>
          <div className="auth-input-underline">
            <input
              type="text"
              placeholder="Please enter username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="auth-field">
          <div className="auth-field-icon">
            <LockKeyhole size={16} />
          </div>
          <div className="auth-input-underline">
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="button"
              className="auth-eye-btn"
              onClick={() => setShowPassword((s) => !s)}
              title={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <button className="auth-submit" disabled={loading}>
          {loading ? 'SIGNING IN...' : 'SUBMIT'}
        </button>

        <p className="auth-footer">
          Accounts are managed by your System Administrator.
        </p>
      </form>
    </div>
  );
}
