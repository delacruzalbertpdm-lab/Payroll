import React, { useState, useEffect, useMemo } from 'react';
import {
  Gift,
  Users,
  Wallet,
  CalendarRange,
  Search,
  Download,
  Printer,
  Eye,
  X,
  RefreshCw,
} from 'lucide-react';
import { fetchThirteenthMonthApi } from '../services/api';
import PaginationBar from './PaginationBar';

const fmt = (val) => {
  const n = parseFloat(val) || 0;
  return n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export default function ThirteenthMonthModule({ sites }) {
  const [year, setYear] = useState(new Date().getFullYear());
  const [siteFilter, setSiteFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ year: 2026, period_count: 0, rows: [] });
  const [selectedEmpId, setSelectedEmpId] = useState(null);
  const [expandedMonth, setExpandedMonth] = useState(null);
  const [printSlipList, setPrintSlipList] = useState([]);

  const getMonthlyBreakdown = (emp) => {
    const map = {};
    (emp?.batches || []).forEach((b) => {
      const m = Math.max(1, Math.min(12, b.month || 1));
      if (!map[m]) map[m] = { month: m, label: MONTHS[m - 1], total: 0, batches: [] };
      map[m].total += parseFloat(b.net_pay) || 0;
      map[m].batches.push(b);
    });
    (emp?.months || []).forEach((val, idx) => {
      const m = idx + 1;
      if (val > 0 && !map[m]) {
        map[m] = { month: m, label: MONTHS[idx], total: val, batches: [] };
      }
    });
    return Object.values(map).sort((a, b) => a.month - b.month);
  };
  const [pageSize, setPageSize] = useState(15);
  const [currentPage, setCurrentPage] = useState(1);

  const loadData = async (targetYear = year) => {
    setLoading(true);
    try {
      const res = await fetchThirteenthMonthApi(targetYear);
      setData(res || { year: targetYear, period_count: 0, rows: [] });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(year);
  }, [year]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, siteFilter, pageSize, year]);

  const filteredRows = useMemo(() => {
    return (data.rows || []).filter((r) => {
      if (siteFilter !== 'ALL' && Number(r.site_id) !== Number(siteFilter)) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          (r.employee_name || '').toLowerCase().includes(q) ||
          (r.site_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data.rows, siteFilter, search]);

  const totals = useMemo(() => {
    const monthTotals = new Array(12).fill(0);
    let netTotal = 0;
    let thirteenthTotal = 0;
    filteredRows.forEach((r) => {
      (r.months || []).forEach((v, idx) => {
        monthTotals[idx] += parseFloat(v) || 0;
      });
      netTotal += parseFloat(r.total_net_received) || 0;
      thirteenthTotal += parseFloat(r.thirteenth_month_pay) || 0;
    });
    return {
      months: monthTotals,
      total_net_received: netTotal,
      thirteenth_month_pay: thirteenthTotal,
    };
  }, [filteredRows]);

  const handleExportCsv = () => {
    const headers = [
      '#',
      'EMPLOYEE NAME',
      'SITE',
      ...MONTHS,
      'TOTAL NET RECEIVED',
      '13TH MONTH PAY (DIV 12)',
      'BATCHES COUNT',
    ];
    const rows = filteredRows.map((r, i) => [
      i + 1,
      `"${(r.employee_name || '').replace(/"/g, '""')}"`,
      `"${(r.site_name || '').replace(/"/g, '""')}"`,
      ...(r.months || []).map((v) => (parseFloat(v) || 0).toFixed(2)),
      (parseFloat(r.total_net_received) || 0).toFixed(2),
      (parseFloat(r.thirteenth_month_pay) || 0).toFixed(2),
      (r.batches || []).length,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `13th_Month_Pay_${year}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadSlips = (slips) => {
    if (!slips || slips.length === 0) return;
    const pages = Array.from({ length: Math.ceil(slips.length / 4) }, (_, pageIdx) =>
      slips.slice(pageIdx * 4, pageIdx * 4 + 4)
    );
    const renderSlipHtml = (emp) => {
      const monthlyList = getMonthlyBreakdown(emp);
      const monthRows = monthlyList.length === 0
        ? `<div style="color:#94a3b8;font-size:9.5px">No monthly salary recorded</div>`
        : monthlyList
            .map(
              (m) =>
                `<div style="display:flex;justify-content:space-between;font-size:9.5px;padding:1.5px 0"><span style="color:#334155;font-weight:700">${m.label} ${year}</span><span style="font-family:monospace;font-weight:600">₱${fmt(m.total)}</span></div>`
            )
            .join('');
      return `
        <div class="slip">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid #0f172a;padding-bottom:5px;margin-bottom:6px">
            <div>
              <div style="font-weight:800;font-size:11px;color:#0f172a">G.F FABIAN CONSTRUCTION</div>
              <div style="font-weight:700;font-size:9.5px;color:#059669">13TH MONTH PAY SLIP (${year})</div>
            </div>
            <div style="text-align:right;font-size:9px;color:#475569">
              <div>${new Date().toLocaleDateString('en-PH')}</div>
              <div>${monthlyList.length} month(s)</div>
            </div>
          </div>
          <div style="margin-bottom:6px">
            <div style="font-weight:800;color:#0f172a;font-size:11px">${emp.employee_name}</div>
            <div style="color:#475569;font-size:9.5px">${emp.site_name} • ${emp.role || 'Site Worker'}</div>
          </div>
          <div style="border-top:1px dashed #cbd5e1;border-bottom:1px dashed #cbd5e1;padding:5px 0;margin-bottom:6px">
            ${monthRows}
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;background:#f0fdf4;border:1px solid #86efac;border-radius:4px;padding:5px 8px;margin-bottom:10px">
            <div>
              <div style="font-size:8.5px;color:#475569;font-weight:700">TOTAL NET: ₱${fmt(emp.total_net_received)}</div>
              <div style="font-size:8.5px;color:#64748b">Formula: Total ÷ 12</div>
            </div>
            <div style="text-align:right">
              <div style="font-size:8.5px;color:#15803d;font-weight:700">13TH MONTH PAY</div>
              <div style="font-family:monospace;font-size:13px;font-weight:800;color:#15803d">₱${fmt(emp.thirteenth_month_pay)}</div>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;font-size:8.5px;color:#64748b">
            <div><div style="border-bottom:1px solid #94a3b8;height:14px;margin-bottom:2px"></div><div>Prepared By</div></div>
            <div><div style="border-bottom:1px solid #94a3b8;height:14px;margin-bottom:2px"></div><div>Employee Signature</div></div>
          </div>
        </div>`;
    };
    const bodyHtml = pages
      .map(
        (chunk) =>
          `<div class="page"><div class="${slips.length === 1 ? 'single' : 'grid'}">${chunk.map(renderSlipHtml).join('')}</div></div>`
      )
      .join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>13th Month Payslips ${year}</title><style>
      body{font-family:Arial,sans-serif;margin:16px;color:#0f172a;background:#fff}
      .grid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
      .single{max-width:420px;margin:0 auto}
      .slip{border:1px solid #94a3b8;border-radius:6px;padding:10px 12px;font-size:10.5px;line-height:1.3;break-inside:avoid;page-break-inside:avoid}
      .page{page-break-after:always;margin-bottom:16px}
      .page:last-child{page-break-after:auto}
    </style></head><body>${bodyHtml}</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const fname = slips.length === 1
      ? `13th_Month_Payslip_${(slips[0].employee_name || 'Employee').replace(/[^a-zA-Z0-9_-]+/g, '_')}_${year}.html`
      : `13th_Month_Payslips_ALL_${year}.html`;
    link.download = fname;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const selectedEmp = useMemo(
    () => filteredRows.find((r) => Number(r.employee_id) === Number(selectedEmpId)) || null,
    [filteredRows, selectedEmpId]
  );

  const pagedRows =
    pageSize === 'ALL'
      ? filteredRows
      : filteredRows.slice((currentPage - 1) * Number(pageSize), currentPage * Number(pageSize));
  const rowOffset = pageSize === 'ALL' ? 0 : (currentPage - 1) * Number(pageSize);

  return (
    <div>
      {/* Header + KPI + Filters + Table hidden while print preview is open */}
      <div className={printSlipList.length > 0 ? 'no-print' : ''}>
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
            <Gift size={20} color="#059669" />
            13th Month Pay Computation ({year})
          </div>
          <div style={{ fontSize: 13, color: '#64748b' }}>
            Automatically sums every employee&apos;s <strong>Net Salary Received</strong> per cutoff batch across Jan–Dec and divides by <strong>12</strong>.
          </div>
        </div>

        <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <select
            className="select"
            style={{ fontWeight: 700 }}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {Array.from({ length: 12 }, (_, i) => 2024 + i).map((yr) => (
              <option key={yr} value={yr}>
                Year {yr}
              </option>
            ))}
          </select>
          <button
            className="btn btn-outline btn-sm"
            style={{ width: 34, height: 34, padding: 0, justifyContent: 'center' }}
            onClick={() => loadData(year)}
            title="Refresh"
            aria-label="Refresh"
          >
            <RefreshCw size={14} />
          </button>
          <button
            className="btn btn-outline btn-sm"
            style={{ width: 34, height: 34, padding: 0, justifyContent: 'center' }}
            onClick={handleExportCsv}
            title="Export CSV"
            aria-label="Export CSV"
          >
            <Download size={14} />
          </button>
          <button
            className="btn btn-primary btn-sm"
            style={{ width: 34, height: 34, padding: 0, justifyContent: 'center' }}
            onClick={() => setPrintSlipList(filteredRows)}
            disabled={filteredRows.length === 0}
            title="Print All 13th Month Payslips (4 per page)"
            aria-label="Print All 13th Month Payslips"
          >
            <Printer size={14} />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>EMPLOYEES LISTED</span>
            <Users size={16} color="#2563eb" />
          </div>
          <div className="kpi-value mono">{filteredRows.length}</div>
        </div>
        <div className="kpi-card" style={{ borderLeft: '4px solid #2563eb' }}>
          <div className="kpi-label">
            <span>TOTAL NET SALARY RECEIVED ({year})</span>
            <Wallet size={16} color="#2563eb" />
          </div>
          <div className="kpi-value mono" style={{ color: '#1d4ed8' }}>
            ₱{fmt(totals.total_net_received)}
          </div>
        </div>
        <div className="kpi-card" style={{ borderLeft: '4px solid #059669' }}>
          <div className="kpi-label">
            <span>TOTAL 13TH MONTH PAY (÷ 12)</span>
            <Gift size={16} color="#059669" />
          </div>
          <div className="kpi-value mono" style={{ color: '#059669' }}>
            ₱{fmt(totals.thirteenth_month_pay)}
          </div>
        </div>
        <div className="kpi-card" style={{ borderLeft: '4px solid #7c3aed' }}>
          <div className="kpi-label">
            <span>CUTOFF BATCHES INCLUDED</span>
            <CalendarRange size={16} color="#7c3aed" />
          </div>
          <div className="kpi-value mono" style={{ color: '#6d28d9' }}>
            {data.period_count || 0}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div
        className="card no-print"
        style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}
      >
        <select
          className="select"
          style={{ fontWeight: 700, minWidth: 210 }}
          value={siteFilter}
          onChange={(e) => setSiteFilter(e.target.value)}
        >
          <option value="ALL">ALL PROJECT SITES</option>
          {(sites || []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} {s.name}
            </option>
          ))}
        </select>

        <div style={{ position: 'relative', flex: 1, minWidth: 200, maxWidth: 340 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: '#64748b' }} />
          <input
            type="text"
            className="input"
            style={{ paddingLeft: 30, width: '100%' }}
            placeholder="Search employee or site..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Monthly Breakdown Table */}
      <div className="card">
          <div className="table-scroll">
            <table className="payroll-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th style={{ textAlign: 'left', minWidth: 220 }}>EMPLOYEE NAME</th>
                  <th style={{ textAlign: 'left', minWidth: 180 }}>SITE</th>
                  <th style={{ background: '#1e3a8a', textAlign: 'right' }}>TOTAL NET RECEIVED</th>
                  <th style={{ background: '#14532d', textAlign: 'right' }}>13TH MONTH PAY (÷ 12)</th>
                  <th className="no-print">VIEW</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                      Computing 13th month pay across all cutoff batches...
                    </td>
                  </tr>
                ) : pagedRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                      No employee records found for {year}.
                    </td>
                  </tr>
                ) : (
                  pagedRows.map((r, idx) => {
                    const isSelected = Number(selectedEmpId) === Number(r.employee_id);
                    const batchCount = (r.batches || []).length;
                    return (
                      <tr
                        key={r.employee_id}
                        style={isSelected ? { background: '#eff6ff' } : undefined}
                      >
                        <td className="mono" style={{ textAlign: 'center', color: '#64748b' }}>
                          {rowOffset + idx + 1}
                        </td>
                        <td style={{ fontWeight: 700, color: '#0f172a' }}>{r.employee_name}</td>
                        <td style={{ fontSize: 12, color: '#475569' }}>{r.site_name}</td>
                        <td
                          className="mono"
                          style={{ textAlign: 'right', fontWeight: 800, background: '#eff6ff', color: '#1d4ed8' }}
                        >
                          ₱{fmt(r.total_net_received)}
                        </td>
                        <td
                          className="mono"
                          style={{ textAlign: 'right', fontWeight: 800, background: '#dcfce7', color: '#15803d', fontSize: 13 }}
                        >
                          ₱{fmt(r.thirteenth_month_pay)}
                        </td>
                        <td className="no-print" style={{ textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', gap: 5, alignItems: 'center', justifyContent: 'center' }}>
                            <button
                              className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-outline'}`}
                              style={{ width: 32, height: 32, padding: 0, justifyContent: 'center' }}
                              onClick={() => setSelectedEmpId(isSelected ? null : r.employee_id)}
                              title={`View ${batchCount} cutoff batch(es)`}
                              aria-label="View cutoff batches"
                            >
                              <Eye size={14} />
                            </button>
                            <button
                              className="btn btn-outline btn-sm"
                              style={{ width: 32, height: 32, padding: 0, justifyContent: 'center', color: '#059669', borderColor: '#a7f3d0' }}
                              onClick={() => setPrintSlipList([r])}
                              title="Print 13th Month Payslip"
                              aria-label="Print 13th Month Payslip"
                            >
                              <Printer size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {filteredRows.length > 0 && (
                <tfoot>
                  <tr>
                    <td></td>
                    <td colSpan={2}>TOTAL ({filteredRows.length} EMPLOYEES):</td>
                    <td className="mono" style={{ textAlign: 'right', color: '#1d4ed8' }}>
                      ₱{fmt(totals.total_net_received)}
                    </td>
                    <td className="mono" style={{ textAlign: 'right', color: '#15803d' }}>
                      ₱{fmt(totals.thirteenth_month_pay)}
                    </td>
                    <td className="no-print"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <PaginationBar
            totalItems={filteredRows.length}
            currentPage={currentPage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(sz) => setPageSize(sz)}
            pageSizeOptions={[15, 30, 50, 100]}
            itemLabel="employees"
          />
        </div>

        {/* Right-Side Slide-Over Drawer (Docked on Right Edge) */}
        {selectedEmp && (
          <div
            className="no-print"
            onClick={() => setSelectedEmpId(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.45)',
              display: 'flex',
              justifyContent: 'flex-end',
              zIndex: 9999,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: 420,
                height: '100%',
                background: '#fff',
                boxShadow: '-12px 0 32px rgba(15, 23, 42, 0.2)',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <div
                style={{
                  padding: '16px 20px',
                  background: '#eff6ff',
                  borderBottom: '1px solid #dbeafe',
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, fontSize: 15, color: '#0f172a' }}>
                    {selectedEmp.employee_name}
                  </div>
                  <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                    {selectedEmp.site_name} • {year} Batches ({(selectedEmp.batches || []).length})
                  </div>
                </div>
                <button
                  className="btn btn-outline btn-sm"
                  style={{ width: 30, height: 30, padding: 0, justifyContent: 'center' }}
                  onClick={() => setSelectedEmpId(null)}
                  title="Close drawer"
                >
                  <X size={15} />
                </button>
              </div>

              <div
                style={{
                  padding: '14px 20px',
                  background: '#f8fafc',
                  borderBottom: '1px solid #e2e8f0',
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>TOTAL NET RECEIVED</div>
                  <div className="mono" style={{ fontSize: 15, fontWeight: 800, color: '#1d4ed8' }}>
                    ₱{fmt(selectedEmp.total_net_received)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>13TH MONTH (÷ 12)</div>
                  <div className="mono" style={{ fontSize: 15, fontWeight: 800, color: '#15803d' }}>
                    ₱{fmt(selectedEmp.thirteenth_month_pay)}
                  </div>
                </div>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {(() => {
                  const monthlyList = getMonthlyBreakdown(selectedEmp);
                  if (monthlyList.length === 0) {
                    return (
                      <div style={{ textAlign: 'center', padding: 24, fontSize: 13, color: '#64748b' }}>
                        No monthly salary recorded for {year}.
                      </div>
                    );
                  }
                  return monthlyList.map((m) => {
                    const isOpen = expandedMonth === m.month;
                    return (
                      <div
                        key={m.month}
                        style={{
                          border: '1px solid #e2e8f0',
                          borderRadius: 12,
                          padding: '12px 14px',
                          background: '#fff',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <div>
                            <div style={{ fontWeight: 800, fontSize: 13.5, color: '#0f172a' }}>
                              {m.label} {year}
                            </div>
                            <div style={{ fontSize: 11.5, color: '#64748b' }}>
                              {m.batches.length} cutoff batch(es)
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className="mono" style={{ fontWeight: 800, color: '#15803d', fontSize: 14 }}>
                              ₱{fmt(m.total)}
                            </span>
                            {m.batches.length > 0 && (
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                style={{ padding: '4px 10px', fontSize: 11 }}
                                onClick={() => setExpandedMonth(isOpen ? null : m.month)}
                              >
                                <Eye size={12} /> {isOpen ? 'Hide' : 'View'}
                              </button>
                            )}
                          </div>
                        </div>

                        {isOpen && (
                          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed #e2e8f0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {m.batches.map((b, bIdx) => (
                              <div
                                key={`${b.period_id}-${bIdx}`}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  background: '#f8fafc',
                                  borderRadius: 8,
                                  padding: '7px 10px',
                                  fontSize: 11.5,
                                }}
                              >
                                <div>
                                  <div style={{ fontWeight: 700, color: '#0f172a' }}>{b.period_covered}</div>
                                  <div style={{ fontSize: 10.5, color: '#64748b' }}>
                                    {b.start_date && b.end_date ? `${b.start_date} → ${b.end_date}` : '—'} • {b.status}
                                  </div>
                                </div>
                                <span className="mono" style={{ fontWeight: 700, color: '#15803d' }}>
                                  ₱{fmt(b.net_pay)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
              <div style={{ padding: '12px 18px', borderTop: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setPrintSlipList([selectedEmp]);
                    setSelectedEmpId(null);
                  }}
                >
                  <Printer size={14} /> Print 13th Month Payslip
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Compact Printable 13th Month Pay Slip Modal (4 slips per page for Print All) */}
      {printSlipList.length > 0 && (
        <div
          className="thirteenth-print-overlay"
          onClick={() => setPrintSlipList([])}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            padding: 20,
            zIndex: 10000,
            overflowY: 'auto',
          }}
        >
          <div
            className="thirteenth-print-modal"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: printSlipList.length === 1 ? 440 : 880,
              background: '#fff',
              borderRadius: 12,
              boxShadow: '0 24px 48px rgba(15, 23, 42, 0.25)',
              overflow: 'hidden',
            }}
          >
            <div
              className="no-print"
              style={{
                padding: '12px 18px',
                background: '#0f172a',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                position: 'sticky',
                top: 0,
                zIndex: 2,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                {printSlipList.length === 1
                  ? `13th Month Payslip — ${printSlipList[0].employee_name}`
                  : `Print All 13th Month Payslips (${printSlipList.length} employees • 4 per page)`}
              </div>
              <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                <button
                  className="btn btn-outline btn-sm"
                  style={{ width: 34, height: 34, padding: 0, justifyContent: 'center', background: '#1e293b', color: '#fff', borderColor: '#334155' }}
                  onClick={() => handleDownloadSlips(printSlipList)}
                  title="Download HTML"
                  aria-label="Download"
                >
                  <Download size={15} />
                </button>
                <button
                  className="btn btn-emerald btn-sm"
                  style={{ width: 34, height: 34, padding: 0, justifyContent: 'center' }}
                  onClick={() => window.print()}
                  title={printSlipList.length > 1 ? 'Print All' : 'Print Payslip'}
                  aria-label="Print"
                >
                  <Printer size={15} />
                </button>
                <button
                  className="btn btn-outline btn-sm"
                  style={{ width: 34, height: 34, padding: 0, justifyContent: 'center', background: '#1e293b', color: '#fff', borderColor: '#334155' }}
                  onClick={() => setPrintSlipList([])}
                  title="Close"
                  aria-label="Close"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div style={{ padding: 14 }}>
              {Array.from({ length: Math.ceil(printSlipList.length / 4) }, (_, pageIdx) => {
                const chunk = printSlipList.slice(pageIdx * 4, pageIdx * 4 + 4);
                return (
                  <div
                    key={pageIdx}
                    className="thirteenth-print-page"
                    style={{ marginBottom: pageIdx < Math.ceil(printSlipList.length / 4) - 1 ? 16 : 0 }}
                  >
                    <div
                      className={printSlipList.length === 1 ? undefined : 'thirteenth-print-grid'}
                    >
                      {chunk.map((emp) => {
                        const monthlyList = getMonthlyBreakdown(emp);
                        return (
                        <div key={emp.employee_id} className="thirteenth-slip-card">
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              borderBottom: '1.5px solid #0f172a',
                              paddingBottom: 5,
                              marginBottom: 6,
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: 800, fontSize: 11, color: '#0f172a' }}>
                                G.F FABIAN CONSTRUCTION
                              </div>
                              <div style={{ fontWeight: 700, fontSize: 9.5, color: '#059669' }}>
                                13TH MONTH PAY SLIP ({year})
                              </div>
                            </div>
                            <div style={{ textAlign: 'right', fontSize: 9, color: '#475569' }}>
                              <div>{new Date().toLocaleDateString('en-PH')}</div>
                              <div>{monthlyList.length} month(s)</div>
                            </div>
                          </div>

                          <div style={{ marginBottom: 6, fontSize: 10 }}>
                            <div style={{ fontWeight: 800, color: '#0f172a', fontSize: 11 }}>
                              {emp.employee_name}
                            </div>
                            <div style={{ color: '#475569', fontSize: 9.5 }}>
                              {emp.site_name} • {emp.role || 'Site Worker'}
                            </div>
                          </div>

                          <div
                            style={{
                              borderTop: '1px dashed #cbd5e1',
                              borderBottom: '1px dashed #cbd5e1',
                              padding: '5px 0',
                              marginBottom: 6,
                            }}
                          >
                            {monthlyList.length === 0 ? (
                              <div style={{ color: '#94a3b8', fontSize: 9.5 }}>No monthly salary recorded</div>
                            ) : (
                              monthlyList.map((m) => (
                                <div
                                  key={m.month}
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    fontSize: 9.5,
                                    padding: '1.5px 0',
                                  }}
                                >
                                  <span style={{ color: '#334155', fontWeight: 700 }}>
                                    {m.label} {year}
                                  </span>
                                  <span className="mono" style={{ fontWeight: 600 }}>
                                    ₱{fmt(m.total)}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              background: '#f0fdf4',
                              border: '1px solid #86efac',
                              borderRadius: 4,
                              padding: '5px 8px',
                              marginBottom: 10,
                            }}
                          >
                            <div>
                              <div style={{ fontSize: 8.5, color: '#475569', fontWeight: 700 }}>
                                TOTAL NET: ₱{fmt(emp.total_net_received)}
                              </div>
                              <div style={{ fontSize: 8.5, color: '#64748b' }}>Formula: Total ÷ 12</div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontSize: 8.5, color: '#15803d', fontWeight: 700 }}>13TH MONTH PAY</div>
                              <div className="mono" style={{ fontSize: 13, fontWeight: 800, color: '#15803d' }}>
                                ₱{fmt(emp.thirteenth_month_pay)}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, fontSize: 8.5, color: '#64748b' }}>
                            <div>
                              <div style={{ borderBottom: '1px solid #94a3b8', height: 14, marginBottom: 2 }}></div>
                              <div>Prepared By</div>
                            </div>
                            <div>
                              <div style={{ borderBottom: '1px solid #94a3b8', height: 14, marginBottom: 2 }}></div>
                              <div>Employee Signature</div>
                            </div>
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
