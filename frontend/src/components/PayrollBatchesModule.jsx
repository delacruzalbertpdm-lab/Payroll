import React, { useState, useMemo } from 'react';
import {
  CalendarRange,
  Plus,
  CheckCircle2,
  Clock,
  Send,
  Trash2,
  Pin,
  RotateCcw,
  Users,
  X,
  Sparkles,
  FileSpreadsheet,
} from 'lucide-react';
import ConfirmModal from './ConfirmModal';
import PaginationBar from './PaginationBar';
import { getHolidaysInPeriod } from '../data/initialPayrollData';

const fmt = (val) => {
  const n = parseFloat(val) || 0;
  return n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

function formatPeriodLabel(startStr, endStr) {
  if (!startStr || !endStr) return '';
  const s = new Date(startStr + 'T00:00:00');
  const e = new Date(endStr + 'T00:00:00');
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return '';
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const sm = months[s.getMonth()];
  const em = months[e.getMonth()];
  if (s.getFullYear() === e.getFullYear()) {
    if (sm === em) {
      return `${sm} ${s.getDate()} - ${e.getDate()}, ${e.getFullYear()}`;
    }
    return `${sm} ${s.getDate()} - ${em} ${e.getDate()}, ${e.getFullYear()}`;
  }
  return `${sm} ${s.getDate()}, ${s.getFullYear()} - ${em} ${e.getDate()}, ${e.getFullYear()}`;
}

export default function PayrollBatchesModule({
  periods,
  activePeriodId,
  holidays,
  onSelectPeriodAndOpenSheet,
  onSelectPeriod,
  onCreatePeriod,
  onUpdatePeriodStatus,
  onDeletePeriod,
}) {
  const [showModal, setShowModal] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [saving, setSaving] = useState(false);
  const [confirmBatch, setConfirmBatch] = useState(null);

  const [form, setForm] = useState({
    start_date: '2026-12-01',
    end_date: '2026-12-07',
    period_covered: 'DEC 1 - 7, 2026',
    prepared_by: 'Payroll Admin',
    finance_note:
      'NOTE: HINDI NI-DISBURSE, PAPALITAN NI BOSS SAKIN NG CHEQUE ENCASHMENT EVERY LAST WEEK OF THE MONTH',
    auto_populate_employees: true,
    auto_apply_holidays: true,
  });

  const handleDateChange = (field, val) => {
    setForm((prev) => {
      const next = { ...prev, [field]: val };
      const autoLabel = formatPeriodLabel(next.start_date, next.end_date);
      if (autoLabel) next.period_covered = autoLabel;
      return next;
    });
  };

  const detectedHolidays = useMemo(() => {
    if (!form.start_date || !form.end_date) return [];
    return getHolidaysInPeriod(holidays || [], form.start_date, form.end_date);
  }, [holidays, form.start_date, form.end_date]);

  const filteredPeriods = useMemo(() => {
    if (statusFilter === 'ALL') return periods || [];
    return (periods || []).filter((p) => p.status === statusFilter);
  }, [periods, statusFilter]);

  const openCount = (periods || []).filter((p) => p.status === 'OPEN').length;
  const approvedCount = (periods || []).filter((p) => p.status === 'APPROVED').length;
  const releasedCount = (periods || []).filter((p) => p.status === 'RELEASED').length;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.period_covered.trim() || !form.start_date || !form.end_date) return;
    setSaving(true);
    try {
      await onCreatePeriod(form);
      setShowModal(false);
    } finally {
      setSaving(false);
    }
  };

  const statusBadgeStyle = (status) => {
    if (status === 'RELEASED') return { background: '#dcfce7', color: '#15803d' };
    if (status === 'APPROVED') return { background: '#dbeafe', color: '#1d4ed8' };
    return { background: '#fef3c7', color: '#b45309' };
  };

  return (
    <div>
      {/* Header Banner */}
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
            <CalendarRange size={20} color="#2563eb" />
            Payroll Cutoff Batches &amp; Monitoring
          </div>
          <div style={{ fontSize: 13, color: '#64748b' }}>
            Create a new cutoff batch (e.g. Dec 1 – Dec 7) before encoding payroll, and monitor Draft, Approved, and Released batches.
          </div>
        </div>

        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          <Plus size={16} /> Create Cutoff Batch
        </button>
      </div>

      {/* KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>TOTAL BATCHES</span>
            <CalendarRange size={16} color="#2563eb" />
          </div>
          <div className="kpi-value mono">{(periods || []).length}</div>
        </div>
        <div className="kpi-card" style={{ borderLeft: '4px solid #d97706' }}>
          <div className="kpi-label">
            <span>OPEN / DRAFT</span>
            <Clock size={16} color="#d97706" />
          </div>
          <div className="kpi-value mono" style={{ color: '#b45309' }}>{openCount}</div>
        </div>
        <div className="kpi-card" style={{ borderLeft: '4px solid #2563eb' }}>
          <div className="kpi-label">
            <span>APPROVED</span>
            <CheckCircle2 size={16} color="#2563eb" />
          </div>
          <div className="kpi-value mono" style={{ color: '#1d4ed8' }}>{approvedCount}</div>
        </div>
        <div className="kpi-card" style={{ borderLeft: '4px solid #059669' }}>
          <div className="kpi-label">
            <span>RELEASED / PAID</span>
            <Send size={16} color="#059669" />
          </div>
          <div className="kpi-value mono" style={{ color: '#059669' }}>{releasedCount}</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div
        className="card"
        style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}
      >
        <div style={{ display: 'flex', gap: 4, background: '#f1f5f9', padding: 4, borderRadius: 8 }}>
          {['ALL', 'OPEN', 'APPROVED', 'RELEASED'].map((st) => (
            <button
              key={st}
              className="btn btn-sm"
              style={{
                background: statusFilter === st ? '#0f172a' : 'transparent',
                color: statusFilter === st ? '#fff' : '#475569',
              }}
              onClick={() => {
                setStatusFilter(st);
                setCurrentPage(1);
              }}
            >
              {st === 'ALL' ? 'All Batches' : st}
            </button>
          ))}
        </div>
        <div style={{ fontSize: 12.5, color: '#64748b' }}>
          Active Batch Loaded: <strong style={{ color: '#1d4ed8' }}>{(periods || []).find((p) => Number(p.id) === Number(activePeriodId))?.period_covered || '—'}</strong>
        </div>
      </div>

      {/* Batches Table */}
      <div className="card">
        <div className="table-scroll">
          <table className="payroll-table">
            <thead>
              <tr>
                <th>#</th>
                <th style={{ textAlign: 'left' }}>CUTOFF BATCH / PERIOD COVERED</th>
                <th>DATE RANGE</th>
                <th>STATUS</th>
                <th>WORKERS</th>
                <th>SIGNED</th>
                <th style={{ textAlign: 'right' }}>TOTAL GROSS</th>
                <th style={{ textAlign: 'right' }}>TOTAL NET PAY</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filteredPeriods.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    No payroll cutoff batches found. Click "Create Cutoff Batch" to start.
                  </td>
                </tr>
              ) : (
                (pageSize === 'ALL'
                  ? filteredPeriods
                  : filteredPeriods.slice(
                      (currentPage - 1) * Number(pageSize),
                      currentPage * Number(pageSize)
                    )
                ).map((p, idx) => {
                  const isActive = Number(p.id) === Number(activePeriodId);
                  return (
                    <tr key={p.id} style={isActive ? { background: '#eff6ff' } : undefined}>
                      <td className="mono" style={{ textAlign: 'center', color: '#64748b' }}>
                        {(pageSize === 'ALL' ? 0 : (currentPage - 1) * Number(pageSize)) + idx + 1}
                      </td>
                      <td>
                        <div style={{ fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                          {p.period_covered}
                          {isActive && (
                            <span className="badge badge-gcash" style={{ fontSize: 10 }}>
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          Prepared by: {p.prepared_by || 'Payroll Admin'}
                        </div>
                      </td>
                      <td className="mono" style={{ textAlign: 'center', fontSize: 12 }}>
                        {p.start_date && p.end_date ? `${p.start_date} → ${p.end_date}` : '—'}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className="badge" style={statusBadgeStyle(p.status)}>
                          {p.status}
                        </span>
                      </td>
                      <td className="mono" style={{ textAlign: 'center' }}>
                        <strong>{p.active_count ?? 0}</strong> / {p.record_count ?? 0}
                      </td>
                      <td className="mono" style={{ textAlign: 'center' }}>
                        {p.signed_count ?? 0} / {p.record_count ?? 0}
                      </td>
                      <td className="mono" style={{ textAlign: 'right', fontWeight: 700 }}>
                        ₱{fmt(p.total_gross)}
                      </td>
                      <td className="mono" style={{ textAlign: 'right', fontWeight: 800, color: '#15803d' }}>
                        ₱{fmt(p.total_net)}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', gap: 5, alignItems: 'center', justifyContent: 'center' }}>
                          <button
                            className="btn btn-primary btn-sm"
                            style={{ width: 32, height: 32, padding: 0, justifyContent: 'center' }}
                            onClick={() => onSelectPeriodAndOpenSheet(p.id)}
                            title="Open Payroll Sheet"
                            aria-label="Open Payroll Sheet"
                          >
                            <FileSpreadsheet size={14} />
                          </button>
                          {!isActive && (
                            <button
                              className="btn btn-outline btn-sm"
                              style={{ width: 32, height: 32, padding: 0, justifyContent: 'center' }}
                              onClick={() => onSelectPeriod(p.id)}
                              title="Set as Active Batch"
                              aria-label="Set as Active Batch"
                            >
                              <Pin size={14} />
                            </button>
                          )}
                          {p.status === 'OPEN' && (
                            <button
                              className="btn btn-emerald btn-sm"
                              style={{ width: 32, height: 32, padding: 0, justifyContent: 'center' }}
                              onClick={() => onUpdatePeriodStatus(p.id, 'APPROVED')}
                              title="Approve Batch"
                              aria-label="Approve Batch"
                            >
                              <CheckCircle2 size={14} />
                            </button>
                          )}
                          {p.status === 'APPROVED' && (
                            <button
                              className="btn btn-emerald btn-sm"
                              style={{ width: 32, height: 32, padding: 0, justifyContent: 'center' }}
                              onClick={() => onUpdatePeriodStatus(p.id, 'RELEASED')}
                              title="Mark as Released / Paid"
                              aria-label="Mark as Released / Paid"
                            >
                              <Send size={14} />
                            </button>
                          )}
                          {p.status !== 'OPEN' && (
                            <button
                              className="btn btn-outline btn-sm"
                              style={{ width: 32, height: 32, padding: 0, justifyContent: 'center' }}
                              onClick={() => onUpdatePeriodStatus(p.id, 'OPEN')}
                              title="Reopen Batch"
                              aria-label="Reopen Batch"
                            >
                              <RotateCcw size={14} />
                            </button>
                          )}
                          {p.status === 'OPEN' && (periods || []).length > 1 && (
                            <button
                              className="btn btn-danger-ghost btn-sm"
                              style={{ width: 32, height: 32, padding: 0, justifyContent: 'center' }}
                              title="Delete Draft Batch"
                              aria-label="Delete Draft Batch"
                              onClick={() => setConfirmBatch(p)}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          totalItems={filteredPeriods.length}
          currentPage={currentPage}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(sz) => setPageSize(sz)}
          pageSizeOptions={[10, 20, 50]}
          itemLabel="batches"
        />
      </div>

      {/* Create Batch Modal */}
      {showModal && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <div style={{ fontWeight: 800, fontSize: 16 }}>Create New Payroll Cutoff Batch</div>
              <button className="btn btn-outline btn-sm" onClick={() => setShowModal(false)}>
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Start Date *</label>
                    <input
                      type="date"
                      className="input"
                      required
                      value={form.start_date}
                      onChange={(e) => handleDateChange('start_date', e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">End Date *</label>
                    <input
                      type="date"
                      className="input"
                      required
                      value={form.end_date}
                      onChange={(e) => handleDateChange('end_date', e.target.value)}
                    />
                  </div>
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Batch / Period Label *</label>
                    <input
                      type="text"
                      className="input"
                      required
                      placeholder="e.g. DEC 1 - 7, 2026"
                      value={form.period_covered}
                      onChange={(e) => setForm({ ...form, period_covered: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Prepared By</label>
                    <input
                      type="text"
                      className="input"
                      value={form.prepared_by}
                      onChange={(e) => setForm({ ...form, prepared_by: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Finance / Encashment Note</label>
                    <input
                      type="text"
                      className="input"
                      value={form.finance_note}
                      onChange={(e) => setForm({ ...form, finance_note: e.target.value })}
                    />
                  </div>

                  <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={form.auto_populate_employees}
                        onChange={(e) => setForm({ ...form, auto_populate_employees: e.target.checked })}
                      />
                      <Users size={15} color="#2563eb" />
                      Auto-populate all active site employees (with rates, benefits &amp; loans)
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={form.auto_apply_holidays}
                        onChange={(e) => setForm({ ...form, auto_apply_holidays: e.target.checked })}
                      />
                      <Sparkles size={15} color="#059669" />
                      Auto-apply Holiday Calendar for this date range
                    </label>
                  </div>

                  {detectedHolidays.length > 0 && (
                    <div
                      style={{
                        gridColumn: '1 / -1',
                        background: '#fffbeb',
                        border: '1px solid #fcd34d',
                        borderRadius: 8,
                        padding: '10px 12px',
                        fontSize: 12,
                        color: '#92400e',
                      }}
                    >
                      <strong>Holidays detected in {form.start_date} – {form.end_date}:</strong>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                        {detectedHolidays.map((h) => (
                          <span key={h.id} className="badge badge-amber">
                            {h.date}: {h.name} ({h.holiday_type === 'REGULAR' ? 'Double Pay' : h.holiday_type === 'SPECIAL' ? '+30%' : 'Paid 100%'})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Creating Batch...' : 'Create Cutoff Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmModal
        open={Boolean(confirmBatch)}
        title="Delete Batch"
        message={`Delete "${confirmBatch?.period_covered || 'this batch'}"?`}
        variant="danger"
        onConfirm={() => {
          const id = confirmBatch?.id;
          setConfirmBatch(null);
          if (id) onDeletePeriod(id);
        }}
        onCancel={() => setConfirmBatch(null)}
      />
    </div>
  );
}
