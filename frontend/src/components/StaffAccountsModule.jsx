import React, { useState, useEffect, useMemo } from 'react';
import {
  UserPlus,
  ShieldCheck,
  Users,
  Search,
  Trash2,
  CheckCircle2,
  XCircle,
  X,
  RefreshCw,
  KeyRound,
} from 'lucide-react';
import ConfirmModal from './ConfirmModal';
import {
  fetchUsersApi,
  createUserAccountApi,
  updateUserAccountApi,
  deleteUserAccountApi,
} from '../services/api';
import PaginationBar from './PaginationBar';

export default function StaffAccountsModule() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [form, setForm] = useState({
    username: '',
    password: '',
    confirm_password: '',
    role: 'HR_STAFF',
  });
  const [formError, setFormError] = useState('');
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPw, setResetPw] = useState({ password: '', confirm_password: '' });
  const [resetError, setResetError] = useState('');
  const [confirmAction, setConfirmAction] = useState(null);

  const loadUsers = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await fetchUsersApi();
      setUsers(data.users || []);
    } catch (err) {
      setError(err.message || 'Unable to load staff accounts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, pageSize]);

  const filteredUsers = useMemo(() => {
    if (!search.trim()) return users;
    const q = search.trim().toLowerCase();
    return users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q)
    );
  }, [users, search]);

  const activeCount = users.filter((u) => u.is_active).length;
  const hrCount = users.filter((u) => u.role === 'HR_STAFF').length;
  const adminCount = users.filter((u) => u.role === 'ADMIN').length;

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      await createUserAccountApi(form);
      setShowModal(false);
      setForm({ username: '', password: '', confirm_password: '', role: 'HR_STAFF' });
      await loadUsers();
    } catch (err) {
      setFormError(err.message || 'Failed to create account.');
    }
  };

  const handleToggleActive = (user) => {
    const deactivating = Boolean(user.is_active);
    setConfirmAction({
      title: deactivating ? 'Deactivate Account' : 'Activate Account',
      message: deactivating
        ? `Deactivate account "${user.username}"?`
        : `Activate account "${user.username}"?`,
      variant: deactivating ? 'warning' : 'warning',
      onConfirm: async () => {
        setConfirmAction(null);
        try {
          setError('');
          await updateUserAccountApi(user.id, { is_active: !user.is_active });
          await loadUsers();
        } catch (err) {
          setError(err.message || 'Failed to update status.');
        }
      },
    });
  };

  const handleDelete = (user) => {
    setConfirmAction({
      title: 'Delete Account',
      message: `Delete account "${user.username}"?`,
      variant: 'danger',
      onConfirm: async () => {
        setConfirmAction(null);
        try {
          setError('');
          await deleteUserAccountApi(user.id);
          await loadUsers();
        } catch (err) {
          setError(err.message || 'Failed to delete account.');
        }
      },
    });
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setResetError('');
    if (!resetPw.password || resetPw.password.length < 8) {
      setResetError('Password must be at least 8 characters.');
      return;
    }
    if (resetPw.password !== resetPw.confirm_password) {
      setResetError('Passwords do not match.');
      return;
    }
    try {
      await updateUserAccountApi(resetTarget.id, { password: resetPw.password });
      setResetTarget(null);
      setResetPw({ password: '', confirm_password: '' });
      await loadUsers();
    } catch (err) {
      setResetError(err.message || 'Failed to reset password.');
    }
  };

  return (
    <div>
      <div
        className="card"
        style={{
          padding: '16px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 17, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={20} color="#2563eb" />
            HR Staff &amp; System Accounts Management (Admin Only)
          </div>
          <div style={{ fontSize: 13, color: '#64748b' }}>
            Only Administrators can create HR Staff accounts or activate/deactivate access.
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-outline btn-sm" onClick={loadUsers}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>
            <UserPlus size={16} /> Create HR Staff Account
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>TOTAL ACCOUNTS</span>
            <Users size={16} color="#2563eb" />
          </div>
          <div className="kpi-value mono">{users.length}</div>
        </div>
        <div className="kpi-card" style={{ borderLeft: '4px solid #059669' }}>
          <div className="kpi-label">
            <span>ACTIVE ACCOUNTS</span>
            <CheckCircle2 size={16} color="#059669" />
          </div>
          <div className="kpi-value mono" style={{ color: '#059669' }}>{activeCount}</div>
        </div>
        <div className="kpi-card" style={{ borderLeft: '4px solid #d97706' }}>
          <div className="kpi-label">
            <span>HR STAFF ACCOUNTS</span>
          </div>
          <div className="kpi-value mono" style={{ color: '#b45309' }}>{hrCount}</div>
        </div>
        <div className="kpi-card" style={{ borderLeft: '4px solid #1d4ed8' }}>
          <div className="kpi-label">
            <span>ADMIN ACCOUNTS</span>
          </div>
          <div className="kpi-value mono" style={{ color: '#1d4ed8' }}>{adminCount}</div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="card" style={{ padding: '12px 16px' }}>
        <div style={{ position: 'relative', maxWidth: 360 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 10, color: '#64748b' }} />
          <input
            type="text"
            className="input"
            style={{ paddingLeft: 32, width: '100%' }}
            placeholder="Search username or role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <div
          style={{
            background: '#fff1f2',
            border: '1px solid #fecdd3',
            color: '#be123c',
            padding: '10px 16px',
            borderRadius: 8,
            marginBottom: 14,
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      <div className="card">
        <div className="table-scroll">
          <table className="payroll-table">
            <thead>
              <tr>
                <th>#</th>
                <th style={{ textAlign: 'left' }}>USERNAME</th>
                <th>ROLE</th>
                <th>STATUS</th>
                <th>CREATED</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    Loading accounts...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    No accounts found.
                  </td>
                </tr>
              ) : (
                (pageSize === 'ALL'
                  ? filteredUsers
                  : filteredUsers.slice(
                      (currentPage - 1) * Number(pageSize),
                      currentPage * Number(pageSize)
                    )
                ).map((u, idx) => (
                  <tr key={u.id}>
                    <td className="mono" style={{ textAlign: 'center', color: '#64748b' }}>
                      {(pageSize === 'ALL' ? 0 : (currentPage - 1) * Number(pageSize)) + idx + 1}
                    </td>
                    <td style={{ fontWeight: 700, color: '#0f172a' }}>{u.username}</td>
                    <td style={{ textAlign: 'center' }}>
                      <span
                        className="badge"
                        style={{
                          background: u.role === 'ADMIN' ? '#dbeafe' : '#fef3c7',
                          color: u.role === 'ADMIN' ? '#1d4ed8' : '#b45309',
                        }}
                      >
                        {u.role === 'ADMIN' ? 'ADMIN' : 'HR STAFF'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        className={`badge ${u.is_active ? 'badge-cash' : ''}`}
                        style={{
                          border: 'none',
                          cursor: 'pointer',
                          background: u.is_active ? '#dcfce7' : '#fee2e2',
                          color: u.is_active ? '#15803d' : '#b91c1c',
                        }}
                        onClick={() => handleToggleActive(u)}
                        title="Click to activate / deactivate account"
                      >
                        {u.is_active ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                        {u.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="mono" style={{ textAlign: 'center', fontSize: 11.5, color: '#64748b' }}>
                      {u.date_joined ? new Date(u.date_joined).toLocaleDateString('en-PH') : '—'}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => handleToggleActive(u)}
                        >
                          {u.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          className="btn btn-outline btn-sm"
                          title="Reset Password"
                          onClick={() => {
                            setResetTarget(u);
                            setResetPw({ password: '', confirm_password: '' });
                            setResetError('');
                          }}
                        >
                          <KeyRound size={13} />
                        </button>
                        <button
                          className="btn btn-danger-ghost btn-sm"
                          onClick={() => handleDelete(u)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          totalItems={filteredUsers.length}
          currentPage={currentPage}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(sz) => setPageSize(sz)}
          pageSizeOptions={[10, 20, 50]}
          itemLabel="accounts"
        />
      </div>

      {/* Modal: Reset Password */}
      {resetTarget && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <div style={{ fontWeight: 800, fontSize: 16 }}>
                Reset Password — {resetTarget.username}
              </div>
              <button className="btn btn-outline btn-sm" onClick={() => setResetTarget(null)}>
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleResetPassword}>
              <div className="modal-body">
                {resetError && (
                  <div
                    style={{
                      background: '#fff1f2',
                      border: '1px solid #fecdd3',
                      color: '#be123c',
                      padding: '8px 12px',
                      borderRadius: 6,
                      marginBottom: 12,
                      fontSize: 12.5,
                      fontWeight: 600,
                    }}
                  >
                    {resetError}
                  </div>
                )}
                <div className="form-grid">
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">New Password * (min 8 chars)</label>
                    <input
                      type="password"
                      className="input"
                      required
                      placeholder="Enter new password"
                      value={resetPw.password}
                      onChange={(e) => setResetPw({ ...resetPw, password: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Confirm New Password *</label>
                    <input
                      type="password"
                      className="input"
                      required
                      placeholder="Confirm new password"
                      value={resetPw.confirm_password}
                      onChange={(e) => setResetPw({ ...resetPw, confirm_password: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setResetTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save New Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create HR Staff Account */}
      {showModal && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <div style={{ fontWeight: 800, fontSize: 16 }}>Create New System Account</div>
              <button className="btn btn-outline btn-sm" onClick={() => setShowModal(false)}>
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal-body">
                {formError && (
                  <div
                    style={{
                      background: '#fff1f2',
                      border: '1px solid #fecdd3',
                      color: '#be123c',
                      padding: '8px 12px',
                      borderRadius: 6,
                      marginBottom: 12,
                      fontSize: 12.5,
                    }}
                  >
                    {formError}
                  </div>
                )}
                <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
                  <div className="form-group">
                    <label className="form-label">Username</label>
                    <input
                      type="text"
                      className="input"
                      required
                      placeholder="e.g. hr_maria"
                      value={form.username}
                      onChange={(e) => setForm({ ...form, username: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Password (min 8 characters)</label>
                    <input
                      type="password"
                      className="input"
                      required
                      placeholder="Enter password"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Confirm Password</label>
                    <input
                      type="password"
                      className="input"
                      required
                      placeholder="Confirm password"
                      value={form.confirm_password}
                      onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Account Role</label>
                    <select
                      className="select"
                      value={form.role}
                      onChange={(e) => setForm({ ...form, role: e.target.value })}
                    >
                      <option value="HR_STAFF">HR Staff</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  <UserPlus size={15} /> Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmModal
        open={Boolean(confirmAction)}
        title={confirmAction?.title}
        message={confirmAction?.message}
        variant={confirmAction?.variant}
        onConfirm={confirmAction?.onConfirm}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
