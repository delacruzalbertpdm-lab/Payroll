import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarCheck2,
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  Users,
  Settings2,
  Trash2,
  Edit3,
  Search,
  AlertCircle,
} from 'lucide-react';
import {
  fetchLeavesApi,
  createLeaveTypeApi,
  updateLeaveTypeApi,
  deleteLeaveTypeApi,
  createLeaveRequestApi,
  actionLeaveRequestApi,
  applyPeriodLeavesApi,
} from '../services/api';
import ConfirmModal from './ConfirmModal';

export default function LeaveModule({
  employees = [],
  activePeriod,
  userRole = 'HR_STAFF',
  onLeavesApplied,
}) {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(
    activePeriod?.start_date ? Number(activePeriod.start_date.slice(0, 4)) : currentYear
  );
  const [subTab, setSubTab] = useState('requests'); // 'requests' | 'balances' | 'types'
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [requests, setRequests] = useState([]);
  const [balances, setBalances] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [confirmState, setConfirmState] = useState(null);

  // File Leave Modal
  const [showFileModal, setShowFileModal] = useState(false);
  const [fileForm, setFileForm] = useState({
    employee_id: '',
    leave_type_id: '',
    start_date: activePeriod?.start_date || new Date().toISOString().slice(0, 10),
    end_date: activePeriod?.start_date || new Date().toISOString().slice(0, 10),
    hours: 8,
    reason: '',
  });

  // Create / Edit Leave Type Modal (Admin only)
  const [showTypeModal, setShowTypeModal] = useState(false);
  const [editingType, setEditingType] = useState(null);
  const [typeForm, setTypeForm] = useState({
    name: '',
    code: '',
    limit_days: 5,
    is_paid: true,
  });

  const openCreateTypeModal = () => {
    setEditingType(null);
    setTypeForm({ name: '', code: '', limit_days: 5, is_paid: true });
    setShowTypeModal(true);
  };

  const openEditTypeModal = (lt) => {
    setEditingType(lt);
    setTypeForm({
      name: lt.name || '',
      code: lt.code || '',
      limit_days: (parseFloat(lt.annual_limit_hours) || 0) / 8,
      is_paid: Boolean(lt.is_paid),
    });
    setShowTypeModal(true);
  };

  const isAdmin = userRole === 'ADMIN';

  const loadLeaves = async (targetYear = year) => {
    setLoading(true);
    try {
      const data = await fetchLeavesApi(targetYear);
      setLeaveTypes(data.leave_types || []);
      setRequests(data.requests || []);
      setBalances(data.balances || []);
      if (!fileForm.leave_type_id && data.leave_types?.length) {
        setFileForm((f) => ({ ...f, leave_type_id: data.leave_types[0].id }));
      }
      if (!fileForm.employee_id && employees.length) {
        setFileForm((f) => ({ ...f, employee_id: employees[0].id }));
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load leave data.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeaves(year);
  }, [year]);

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'PENDING').length,
    [requests]
  );

  const approvedPaidHours = useMemo(
    () =>
      requests
        .filter((r) => r.status === 'APPROVED' && r.is_paid)
        .reduce((acc, r) => acc + (parseFloat(r.hours) || 0), 0),
    [requests]
  );

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(r.employee_name || '').toLowerCase().includes(q) ||
        String(r.leave_type_name || '').toLowerCase().includes(q) ||
        String(r.leave_type_code || '').toLowerCase().includes(q) ||
        String(r.site_name || '').toLowerCase().includes(q)
      );
    });
  }, [requests, statusFilter, search]);

  const filteredBalances = useMemo(() => {
    const q = search.trim().toLowerCase();
    return balances.filter((b) => {
      if (!q) return true;
      return (
        String(b.employee_name || '').toLowerCase().includes(q) ||
        String(b.site_name || '').toLowerCase().includes(q)
      );
    });
  }, [balances, search]);

  const selectedBalanceHint = useMemo(() => {
    const empBal = balances.find((b) => Number(b.employee_id) === Number(fileForm.employee_id));
    if (!empBal) return null;
    return empBal.balances.find((t) => Number(t.leave_type_id) === Number(fileForm.leave_type_id));
  }, [balances, fileForm.employee_id, fileForm.leave_type_id]);

  const handleFileLeave = async (e) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await createLeaveRequestApi(fileForm);
      setShowFileModal(false);
      setFileForm((f) => ({ ...f, reason: '' }));
      setFeedback({
        type: 'success',
        text: 'Leave request filed (PENDING). Waiting for Admin approval.',
      });
      await loadLeaves(year);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Could not file leave request.' });
    }
  };

  const executeAction = async (leaveId, action) => {
    setFeedback(null);
    try {
      await actionLeaveRequestApi(leaveId, action);
      if (activePeriod?.id) {
        try {
          const syncRes = await applyPeriodLeavesApi(activePeriod.id);
          if (onLeavesApplied && syncRes?.records) {
            onLeavesApplied(syncRes.records);
          }
        } catch {
          // ignore if period is released or has no dates
        }
      }
      setFeedback({
        type: 'success',
        text:
          action === 'approve'
            ? 'Leave approved and automatically applied to the active payroll!'
            : action === 'reject'
              ? 'Leave request rejected and synced.'
              : 'Leave request deleted and synced.',
      });
      await loadLeaves(year);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Action failed.' });
    }
  };

  const handleAction = (leaveId, action, label = '') => {
    if (action === 'delete' || action === 'reject') {
      setConfirmState({
        title: action === 'delete' ? 'Delete Leave Request' : 'Reject Leave Request',
        message:
          action === 'delete'
            ? `Are you sure you want to delete this leave request${label ? ` (${label})` : ''}? If it was approved, it will also be removed from the active payroll.`
            : `Are you sure you want to reject this leave request${label ? ` (${label})` : ''}?`,
        confirmText: action === 'delete' ? 'Yes, Delete' : 'Yes, Reject',
        variant: 'danger',
        onConfirm: () => {
          setConfirmState(null);
          executeAction(leaveId, action);
        },
      });
      return;
    }
    executeAction(leaveId, action);
  };

  const handleSaveType = async (e) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const payload = {
        name: typeForm.name,
        code: typeForm.code,
        annual_limit_hours: (parseFloat(typeForm.limit_days) || 0) * 8,
        is_paid: typeForm.is_paid,
      };
      if (editingType) {
        await updateLeaveTypeApi(editingType.id, payload);
        setFeedback({ type: 'success', text: `Updated Leave Type "${typeForm.name}".` });
      } else {
        await createLeaveTypeApi(payload);
        setFeedback({ type: 'success', text: 'New Leave Type created.' });
      }
      setShowTypeModal(false);
      setEditingType(null);
      setTypeForm({ name: '', code: '', limit_days: 5, is_paid: true });
      await loadLeaves(year);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save Leave Type.' });
    }
  };

  const handleDeleteType = (lt) => {
    setConfirmState({
      title: 'Delete Leave Type',
      message: `Are you sure you want to remove "${lt.code} - ${lt.name}"?`,
      confirmText: 'Yes, Delete',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmState(null);
        try {
          await deleteLeaveTypeApi(lt.id);
          setFeedback({ type: 'success', text: 'Leave type removed.' });
          await loadLeaves(year);
        } catch (err) {
          setFeedback({ type: 'error', text: err.message || 'Could not remove leave type.' });
        }
      },
    });
  };

  const handleApplyToPayroll = async () => {
    if (!activePeriod?.id) return;
    setFeedback(null);
    try {
      const res = await applyPeriodLeavesApi(activePeriod.id);
      if (onLeavesApplied && res?.records) {
        onLeavesApplied(res.records);
      }
      setFeedback({
        type: 'success',
        text: `Synced approved paid leaves to "${activePeriod.period_covered}" (${res.updated_count || 0} payroll record(s) updated).`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to apply leaves to payroll.' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
        {[
          {
            title: 'Pending Approval',
            value: pendingCount,
            sub: 'Awaiting Admin review',
            cardBg: '#fef7e6',
            iconBg: '#f59e0b',
            icon: <Clock size={18} color="#fff" />,
          },
          {
            title: `Approved Paid Leave (${year})`,
            value: `${approvedPaidHours} hrs`,
            sub: `${(approvedPaidHours / 8).toFixed(1)} total days`,
            cardBg: '#eafaf1',
            iconBg: '#10b981',
            icon: <CheckCircle2 size={18} color="#fff" />,
          },
          {
            title: 'Configured Leave Types',
            value: leaveTypes.length,
            sub: isAdmin ? 'Admin can create/edit limits' : 'Managed by Admin',
            cardBg: '#f3effd',
            iconBg: '#8b5cf6',
            icon: <Settings2 size={18} color="#fff" />,
          },
          {
            title: 'Active Employees',
            value: balances.length,
            sub: 'Tracked leave balances',
            cardBg: '#eff6ff',
            iconBg: '#3b82f6',
            icon: <Users size={18} color="#fff" />,
          },
        ].map((k) => (
          <div
            key={k.title}
            className="kpi-card"
            style={{ background: k.cardBg, border: 'none', borderRadius: 20, padding: '16px 18px' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '50%',
                  background: k.iconBg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {k.icon}
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#4b5563' }}>{k.title}</div>
                <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: '#111827' }}>
                  {k.value}
                </div>
              </div>
            </div>
            <div style={{ fontSize: 11.5, color: '#6b7280' }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          style={{
            padding: '11px 16px',
            borderRadius: 12,
            fontSize: 13,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: feedback.type === 'error' ? '#fef0f2' : '#eafaf1',
            color: feedback.type === 'error' ? '#be123c' : '#047857',
            border: `1px solid ${feedback.type === 'error' ? '#fecdd3' : '#a7f3d0'}`,
          }}
        >
          <AlertCircle size={16} />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Main Card */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">
              <CalendarCheck2 size={18} color="#8b5cf6" />
              <span>Leave Management &amp; Payroll Sync</span>
            </div>
            <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
              HR Staff files leave requests • Admin approves/rejects &amp; sets Leave Type limits • Approved Paid Leaves sync to Payroll
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select
              className="select"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              style={{ borderRadius: 999, padding: '6px 12px', fontWeight: 700 }}
            >
              {[2025, 2026, 2027, 2028, 2029, 2030].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>

            <button
              className="btn btn-emerald btn-sm"
              onClick={handleApplyToPayroll}
              title={`Apply approved paid leaves for ${activePeriod?.period_covered || 'active batch'}`}
            >
              <Sparkles size={14} /> Apply Approved Leaves to Payroll
            </button>
          </div>
        </div>

        {/* Sub-Tabs & Search */}
        <div
          style={{
            padding: '12px 20px',
            borderBottom: '1px solid #eef0f4',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            background: '#fafbfc',
          }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            {[
              { id: 'requests', label: `Leave Requests (${requests.length})` },
              { id: 'balances', label: 'Employee Leave Balances' },
              { id: 'types', label: `Leave Types & Limits (${leaveTypes.length})` },
            ].map((t) => (
              <button
                key={t.id}
                className={`btn btn-sm ${subTab === t.id ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setSubTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {subTab !== 'types' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {subTab === 'requests' && (
                <select
                  className="select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  style={{ borderRadius: 999, padding: '5px 12px', fontSize: 12 }}
                >
                  <option value="ALL">All Status</option>
                  <option value="PENDING">Pending</option>
                  <option value="APPROVED">Approved</option>
                  <option value="REJECTED">Rejected</option>
                </select>
              )}
              <div style={{ position: 'relative' }}>
                <Search
                  size={14}
                  style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af' }}
                />
                <input
                  className="input"
                  placeholder="Search employee or site..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ paddingLeft: 30, borderRadius: 999, fontSize: 12, width: 210 }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Tab Content */}
        <div style={{ padding: 20 }}>
          {loading ? (
            <div style={{ padding: 24, textAlign: 'center', color: '#6b7280' }}>Loading leave records...</div>
          ) : subTab === 'requests' ? (
            <div className="table-scroll">
              <table className="payroll-table">
                <thead>
                  <tr style={{ background: '#111827', color: '#fff' }}>
                    <th>EMPLOYEE</th>
                    <th>SITE</th>
                    <th>LEAVE TYPE</th>
                    <th>DATES</th>
                    <th>HOURS / DAYS</th>
                    <th>PAY</th>
                    <th>STATUS</th>
                    <th>FILED / APPROVED BY</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRequests.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: 24, color: '#6b7280' }}>
                        No leave requests found.
                      </td>
                    </tr>
                  ) : (
                    filteredRequests.map((r) => (
                      <tr key={r.id}>
                        <td style={{ fontWeight: 700 }}>{r.employee_name}</td>
                        <td style={{ color: '#4b5563' }}>{r.site_name}</td>
                        <td>
                          <span style={{ fontWeight: 700, color: '#6d28d9' }}>{r.leave_type_code}</span>{' '}
                          <span style={{ color: '#6b7280' }}>({r.leave_type_name})</span>
                        </td>
                        <td className="mono">
                          {r.start_date === r.end_date ? r.start_date : `${r.start_date} → ${r.end_date}`}
                        </td>
                        <td className="mono">
                          <strong>{r.hours}h</strong> ({(r.hours / 8).toFixed(1)}d)
                        </td>
                        <td>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 700,
                              background: r.is_paid ? '#eafaf1' : '#f3f4f6',
                              color: r.is_paid ? '#047857' : '#4b5563',
                            }}
                          >
                            {r.is_paid ? 'PAID' : 'UNPAID'}
                          </span>
                        </td>
                        <td>
                          <span
                            style={{
                              padding: '3px 10px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 700,
                              background:
                                r.status === 'APPROVED'
                                  ? '#d1fae5'
                                  : r.status === 'REJECTED'
                                    ? '#ffe4e6'
                                    : '#fef3c7',
                              color:
                                r.status === 'APPROVED'
                                  ? '#065f46'
                                  : r.status === 'REJECTED'
                                    ? '#9f1239'
                                    : '#92400e',
                            }}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td style={{ fontSize: 11.5, color: '#4b5563' }}>
                          Filed: <strong>{r.created_by || 'HR'}</strong>
                          {r.approved_by ? ` • ${r.status === 'APPROVED' ? 'Approved' : 'Reviewed'}: ${r.approved_by}` : ''}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {isAdmin && r.status === 'PENDING' && (
                              <>
                                <button
                                  className="btn btn-emerald btn-sm"
                                  style={{ padding: '4px 10px', fontSize: 11 }}
                                  onClick={() => handleAction(r.id, 'approve')}
                                >
                                  <CheckCircle2 size={12} /> Approve
                                </button>
                                <button
                                  className="btn btn-sm"
                                  style={{ padding: '4px 10px', fontSize: 11, background: '#ffe4e6', color: '#be123c' }}
                                  onClick={() => handleAction(r.id, 'reject', `${r.employee_name} • ${r.leave_type_code}`)}
                                >
                                  <XCircle size={12} /> Reject
                                </button>
                              </>
                            )}
                            {(r.status === 'PENDING' || isAdmin) && (
                              <button
                                className="btn btn-danger-ghost btn-sm"
                                title="Delete leave request"
                                onClick={() => handleAction(r.id, 'delete', `${r.employee_name} • ${r.leave_type_code}`)}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : subTab === 'balances' ? (
            <div className="table-scroll">
              <table className="payroll-table">
                <thead>
                  <tr style={{ background: '#111827', color: '#fff' }}>
                    <th>EMPLOYEE</th>
                    <th>SITE</th>
                    {leaveTypes.map((lt) => (
                      <th key={lt.id} style={{ textAlign: 'center' }}>
                        {lt.code} ({lt.annual_limit_hours > 0 ? `${lt.annual_limit_hours}h` : 'Unlim.'})
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredBalances.map((emp) => (
                    <tr key={emp.employee_id}>
                      <td style={{ fontWeight: 700 }}>{emp.employee_name}</td>
                      <td style={{ color: '#4b5563' }}>{emp.site_name}</td>
                      {emp.balances.map((b) => (
                        <td key={b.leave_type_id} className="mono" style={{ textAlign: 'center' }}>
                          {b.limit_hours > 0 ? (
                            <span>
                              <strong style={{ color: b.remaining_hours > 0 ? '#047857' : '#be123c' }}>
                                {b.remaining_hours}h left
                              </strong>{' '}
                              <span style={{ color: '#9ca3af', fontSize: 11 }}>
                                ({b.used_hours}/{b.limit_hours}h)
                              </span>
                            </span>
                          ) : (
                            <span style={{ color: '#6b7280' }}>{b.used_hours}h used</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div>
              {isAdmin && (
                <div style={{ marginBottom: 14, display: 'flex', justifyContent: 'flex-end' }}>
                  <button className="btn btn-primary btn-sm" onClick={openCreateTypeModal}>
                    <Plus size={14} /> Create Leave Type
                  </button>
                </div>
              )}
              <div className="table-scroll">
                <table className="payroll-table">
                  <thead>
                    <tr style={{ background: '#111827', color: '#fff' }}>
                      <th>CODE</th>
                      <th>LEAVE NAME</th>
                      <th>ANNUAL LIMIT / EMPLOYEE</th>
                      <th>PAYROLL TYPE</th>
                      {isAdmin && <th>ACTION</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {leaveTypes.map((lt) => (
                      <tr key={lt.id}>
                        <td className="mono" style={{ fontWeight: 800, color: '#6d28d9' }}>{lt.code}</td>
                        <td style={{ fontWeight: 600 }}>{lt.name}</td>
                        <td className="mono">
                          {lt.annual_limit_hours > 0
                            ? `${lt.annual_limit_hours} hrs (${(lt.annual_limit_hours / 8).toFixed(1)} days/year)`
                            : 'Unlimited'}
                        </td>
                        <td>
                          <span
                            style={{
                              padding: '2px 9px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 700,
                              background: lt.is_paid ? '#eafaf1' : '#f3f4f6',
                              color: lt.is_paid ? '#047857' : '#4b5563',
                            }}
                          >
                            {lt.is_paid ? 'PAID LEAVE' : 'UNPAID (LWOP)'}
                          </span>
                        </td>
                        {isAdmin && (
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <button
                                className="btn btn-outline btn-sm"
                                onClick={() => openEditTypeModal(lt)}
                              >
                                <Edit3 size={12} /> Edit
                              </button>
                              <button
                                className="btn btn-danger-ghost btn-sm"
                                title="Remove leave type"
                                onClick={() => handleDeleteType(lt)}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* File Leave Modal */}
      {showFileModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 60,
            padding: 16,
          }}
        >
          <form
            onSubmit={handleFileLeave}
            style={{
              background: '#fff',
              borderRadius: 20,
              padding: 24,
              width: '100%',
              maxWidth: 460,
              boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <h3 style={{ fontSize: 17, fontWeight: 800 }}>File Leave Request</h3>

            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Employee</label>
              <select
                className="select"
                style={{ width: '100%' }}
                value={fileForm.employee_id}
                onChange={(e) => setFileForm({ ...fileForm, employee_id: e.target.value })}
                required
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Leave Type</label>
              <select
                className="select"
                style={{ width: '100%' }}
                value={fileForm.leave_type_id}
                onChange={(e) => setFileForm({ ...fileForm, leave_type_id: e.target.value })}
                required
              >
                {leaveTypes.map((lt) => (
                  <option key={lt.id} value={lt.id}>
                    {lt.code} - {lt.name} ({lt.is_paid ? 'Paid' : 'Unpaid'})
                  </option>
                ))}
              </select>
              {selectedBalanceHint && selectedBalanceHint.limit_hours > 0 && (
                <div style={{ fontSize: 11.5, marginTop: 4, color: selectedBalanceHint.remaining_hours > 0 ? '#047857' : '#be123c', fontWeight: 600 }}>
                  Remaining balance: {selectedBalanceHint.remaining_hours} hrs ({(selectedBalanceHint.remaining_hours / 8).toFixed(1)} days) of {selectedBalanceHint.limit_hours} hrs
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 100px', gap: 8 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Start Date</label>
                <input
                  type="date"
                  className="input"
                  style={{ width: '100%' }}
                  value={fileForm.start_date}
                  onChange={(e) => setFileForm({ ...fileForm, start_date: e.target.value, end_date: e.target.value })}
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>End Date</label>
                <input
                  type="date"
                  className="input"
                  style={{ width: '100%' }}
                  value={fileForm.end_date}
                  onChange={(e) => setFileForm({ ...fileForm, end_date: e.target.value })}
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Hours</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  className="input"
                  style={{ width: '100%' }}
                  value={fileForm.hours}
                  onChange={(e) => setFileForm({ ...fileForm, hours: e.target.value })}
                  required
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Reason / Remarks</label>
              <textarea
                className="input"
                rows={2}
                style={{ width: '100%' }}
                placeholder="Reason for leave..."
                value={fileForm.reason}
                onChange={(e) => setFileForm({ ...fileForm, reason: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowFileModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                Submit Leave (Pending)
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Leave Type Modal (Admin) */}
      {showTypeModal && isAdmin && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 60,
            padding: 16,
          }}
        >
          <form
            onSubmit={handleSaveType}
            style={{
              background: '#fff',
              borderRadius: 20,
              padding: 24,
              width: '100%',
              maxWidth: 420,
              boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <h3 style={{ fontSize: 17, fontWeight: 800 }}>
              {editingType ? `Edit Leave Type — ${editingType.code}` : 'Create Leave Type'}
            </h3>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Leave Name</label>
              <input
                className="input"
                style={{ width: '100%' }}
                placeholder="e.g. Paternity Leave"
                value={typeForm.name}
                onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })}
                required
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Code</label>
                <input
                  className="input"
                  style={{ width: '100%', background: editingType ? '#f3f4f6' : undefined }}
                  placeholder="e.g. PL"
                  value={typeForm.code}
                  disabled={Boolean(editingType)}
                  onChange={(e) => setTypeForm({ ...typeForm, code: e.target.value.toUpperCase() })}
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Limit (Days/Year)</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  className="input"
                  style={{ width: '100%' }}
                  value={typeForm.limit_days}
                  onChange={(e) => setTypeForm({ ...typeForm, limit_days: e.target.value })}
                  required
                />
              </div>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={typeForm.is_paid}
                onChange={(e) => setTypeForm({ ...typeForm, is_paid: e.target.checked })}
              />
              Paid Leave (Adds to Gross Pay in Payroll)
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setShowTypeModal(false);
                  setEditingType(null);
                }}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                {editingType ? 'Update Leave Type' : 'Save Leave Type'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmText={confirmState?.confirmText}
        variant={confirmState?.variant}
        onConfirm={confirmState?.onConfirm}
        onCancel={() => setConfirmState(null)}
      />

      {/* Floating Action Button (File Leave Request) */}
      <button
        type="button"
        title="File Leave Request"
        aria-label="File Leave Request"
        onClick={() => setShowFileModal(true)}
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
          e.currentTarget.style.boxShadow = '0 14px 32px rgba(124, 58, 237, 0.52), 0 6px 14px rgba(15, 23, 42, 0.2)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
          e.currentTarget.style.boxShadow = '0 10px 28px rgba(124, 58, 237, 0.42), 0 4px 10px rgba(15, 23, 42, 0.16)';
        }}
      >
        <Plus size={26} strokeWidth={2.5} />
      </button>
    </div>
  );
}
