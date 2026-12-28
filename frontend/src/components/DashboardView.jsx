import React, { useMemo, useState, useEffect } from 'react';
import { getHolidaysInPeriod } from '../data/initialPayrollData';
import {
  fetchLeavesApi,
  fetchThirteenthMonthApi,
  fetchAuditLogsApi,
} from '../services/api';
import {
  Building2,
  Users,
  Wallet,
  Banknote,
  TrendingUp,
  Clock,
  Calendar,
  FileText,
  ArrowRight,
  AlertCircle,
  Moon,
  Sparkles,
  CheckCircle2,
  ArrowUpRight,
  ClipboardList,
  SlidersHorizontal,
  CalendarRange,
  CalendarCheck2,
  Gift,
  ShieldCheck,
  X,
} from 'lucide-react';

const fmt = (val) => {
  const n = parseFloat(val) || 0;
  return n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const fmtCompact = (val) => {
  const n = parseFloat(val) || 0;
  if (n >= 1000000) return `₱${(n / 1000000).toFixed(2)}M`;
  if (n >= 1000) return `₱${(n / 1000).toFixed(1)}K`;
  return `₱${n.toFixed(0)}`;
};

const WIDGET_CATALOG = [
  { id: 'kpis', label: 'Payroll KPIs (Gross, GCash, Cash, Vale)', group: 'Payroll Operations' },
  { id: 'sites', label: 'Project Sites & Payroll Sheets', group: 'Payroll Operations' },
  { id: 'finance', label: 'Finance Summary (GCash vs. Cash Mix)', group: 'Payroll Operations' },
  { id: 'batches', label: 'Cutoff Batches Summary', group: 'Payroll Operations' },
  { id: 'payslips', label: 'Employees & Payslips Summary', group: 'Payroll Operations' },
  { id: 'thirteenth', label: '13th Month Pay Summary', group: 'Payroll Operations' },
  { id: 'deductions', label: 'HR Benefits & Deductions Breakdown', group: 'Management & HR' },
  { id: 'vales', label: 'Top Office Vale Balances', group: 'Management & HR' },
  { id: 'holidays', label: 'Holiday Calendar', group: 'Management & HR' },
  { id: 'leaves', label: 'Leave Management Summary', group: 'Management & HR' },
  { id: 'audit', label: 'Administration & Recent Audit Logs', group: 'Administration', adminOnly: true },
];

const DEFAULT_VISIBLE = {
  kpis: true,
  sites: true,
  finance: true,
  batches: true,
  payslips: true,
  thirteenth: true,
  deductions: true,
  vales: true,
  holidays: true,
  leaves: true,
  audit: true,
};

export default function DashboardView({
  sites = [],
  employees = [],
  periods = [],
  records = [],
  holidays = [],
  benefitConfig = {},
  activePeriod,
  summary,
  userRole = 'ADMIN',
  onNavigateTab,
  onJumpToSite,
  onApplyPeriodHolidays,
}) {
  const storageKey = `gf_fabian_dashboard_widgets_${userRole}`;
  const [visible, setVisible] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return { ...DEFAULT_VISIBLE, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_VISIBLE;
  });
  const [showCustomize, setShowCustomize] = useState(false);

  const [leaveSummary, setLeaveSummary] = useState({ pending: 0, approvedHours: 0, totalTypes: 0 });
  const [thirteenthSummary, setThirteenthSummary] = useState({ totalPay: 0, totalNet: 0, employees: 0 });
  const [recentLogs, setRecentLogs] = useState([]);

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(visible));
  }, [visible, storageKey]);

  useEffect(() => {
    const year = activePeriod?.start_date
      ? Number(activePeriod.start_date.slice(0, 4))
      : new Date().getFullYear();

    fetchLeavesApi(year)
      .then((res) => {
        const reqs = res?.requests || [];
        const pending = reqs.filter((r) => r.status === 'PENDING').length;
        const approvedHours = reqs
          .filter((r) => r.status === 'APPROVED' && r.is_paid)
          .reduce((a, r) => a + (parseFloat(r.hours) || 0), 0);
        setLeaveSummary({
          pending,
          approvedHours,
          totalTypes: (res?.leave_types || []).length,
        });
      })
      .catch(() => {});

    fetchThirteenthMonthApi(year)
      .then((res) => {
        const rows = res?.rows || [];
        const totalPay = rows.reduce((a, r) => a + (parseFloat(r.thirteenth_month_pay) || 0), 0);
        const totalNet = rows.reduce((a, r) => a + (parseFloat(r.total_net_received) || 0), 0);
        setThirteenthSummary({ totalPay, totalNet, employees: rows.length });
      })
      .catch(() => {});

    if (userRole === 'ADMIN') {
      fetchAuditLogsApi()
        .then((res) => setRecentLogs((res?.logs || []).slice(0, 4)))
        .catch(() => {});
    }
  }, [activePeriod?.start_date, userRole]);

  const toggleWidget = (id) =>
    setVisible((prev) => ({ ...prev, [id]: !prev[id] }));

  const gcashTotals = summary?.gcash?.totals || {};
  const cashTotals = summary?.cash?.totals || {};

  const grandGross = (gcashTotals.gross_pay || 0) + (cashTotals.gross_pay || 0);
  const grandNet = (gcashTotals.net_pay || 0) + (cashTotals.net_pay || 0);
  const grandDeductions = (gcashTotals.total_deductions || 0) + (cashTotals.total_deductions || 0);
  const totalRegularHrs = (gcashTotals.man_hours_days || 0) + (cashTotals.man_hours_days || 0);
  const totalOtHrs = (gcashTotals.man_hours_ot || 0) + (cashTotals.man_hours_ot || 0);

  const nightShiftWorkers = useMemo(
    () => records.filter((r) => Boolean(r.is_night_shift) || (r.night_diff_hours || 0) > 0).length,
    [records]
  );

  const siteStats = useMemo(() => {
    const list = sites.map((site) => {
      const siteRecs = records.filter((r) => Number(r.site_id) === Number(site.id));
      const gross = siteRecs.reduce((acc, r) => acc + (parseFloat(r.gross_pay) || 0), 0);
      const net = siteRecs.reduce((acc, r) => acc + (parseFloat(r.net_pay) || 0), 0);
      const workers = siteRecs.filter((r) => (parseFloat(r.days_worked) || 0) > 0).length;
      return { id: site.id, code: site.code, name: site.name, gross, net, workers };
    });
    return list.sort((a, b) => b.gross - a.gross);
  }, [sites, records]);

  const maxSiteGross = Math.max(...siteStats.map((s) => s.gross), 1);

  const deductionBreakdown = useMemo(() => {
    const sum = (f) => records.reduce((acc, r) => acc + (parseFloat(r[f]) || 0), 0);
    return [
      { label: 'Site Vale', amount: sum('site_vale'), color: '#f59e0b' },
      { label: 'Office Vale', amount: sum('office_vale_deduction'), color: '#e11d48' },
      { label: 'PHIC', amount: sum('phic_contribution'), color: '#2563eb' },
      { label: 'Corpo / Others', amount: sum('corpo') + sum('others'), color: '#7c3aed' },
      {
        label: 'SSS & HDMF',
        amount:
          sum('sss_contribution') +
          sum('hdmf_contribution') +
          sum('hdmf_mpl') +
          sum('sss_salary_loan'),
        color: '#059669',
      },
    ].filter((d) => d.amount > 0);
  }, [records]);

  const topVales = useMemo(() => {
    return [...records]
      .filter((r) => (parseFloat(r.office_vale_balance) || 0) > 0)
      .sort((a, b) => (b.office_vale_balance || 0) - (a.office_vale_balance || 0))
      .slice(0, 4);
  }, [records]);

  const periodHolidays = useMemo(() => {
    const start = activePeriod?.start_date || '2026-10-30';
    const end = activePeriod?.end_date || '2026-11-05';
    return getHolidaysInPeriod(holidays, start, end);
  }, [holidays, activePeriod]);

  const batchCounts = useMemo(() => {
    const open = periods.filter((p) => (p.status || 'OPEN') === 'OPEN').length;
    const approved = periods.filter((p) => p.status === 'APPROVED').length;
    const released = periods.filter((p) => p.status === 'RELEASED').length;
    return { open, approved, released };
  }, [periods]);

  const gcashGross = gcashTotals.gross_pay || 0;
  const cashGross = cashTotals.gross_pay || 0;
  const gcashSharePct = grandGross > 0 ? Math.round((gcashGross / grandGross) * 100) : 0;
  const cashSharePct = 100 - gcashSharePct;

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const gcashStroke = (gcashSharePct / 100) * circumference;

  const availableWidgets = WIDGET_CATALOG.filter((w) => !w.adminOnly || userRole === 'ADMIN');
  const activeWidgetCount = availableWidgets.filter((w) => visible[w.id]).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Clean Remunix-Style Welcome & Customize Strip */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #eef0f4',
          borderRadius: 20,
          padding: '16px 22px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          boxShadow: '0 4px 18px rgba(15, 23, 42, 0.03)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: '#8b5cf6', display: 'flex', alignItems: 'center', gap: 5 }}>
              <CheckCircle2 size={13} /> {userRole === 'ADMIN' ? 'Administrator' : 'HR Staff'} • {activePeriod?.period_covered}
            </div>
            <h1 style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', color: '#111827', marginTop: 2 }}>
              Payroll Command Center
            </h1>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[
              { icon: <Building2 size={12} />, text: `${sites.length} Sites` },
              { icon: <Users size={12} />, text: `${employees.length} Workers` },
              { icon: <Clock size={12} />, text: `${fmtCompact(totalRegularHrs + totalOtHrs).replace('₱', '')} Hrs` },
              ...(nightShiftWorkers > 0 ? [{ icon: <Moon size={12} />, text: `${nightShiftWorkers} Night` }] : []),
            ].map((pill, i) => (
              <span
                key={i}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '5px 11px',
                  borderRadius: 999,
                  background: '#f3effd',
                  color: '#6d28d9',
                  fontSize: 11.5,
                  fontWeight: 600,
                }}
              >
                {pill.icon}
                {pill.text}
              </span>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => setShowCustomize(true)}
            title="Choose which module summaries appear on your dashboard"
          >
            <SlidersHorizontal size={13} /> Customize ({activeWidgetCount}/{availableWidgets.length})
          </button>
          <button className="btn btn-outline btn-sm" onClick={() => onNavigateTab('payroll')}>
            Payroll Sheets <ArrowRight size={13} />
          </button>
          <button className="btn btn-outline btn-sm" onClick={() => onNavigateTab('payslips')}>
            <FileText size={13} /> Payslips
          </button>
        </div>
      </div>

      {/* 1. Payroll KPIs */}
      {visible.kpis && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
          {[
            {
              title: 'Total Gross Payroll',
              value: `₱${fmt(grandGross)}`,
              sub: `Net: ₱${fmt(grandNet)}`,
              cardBg: '#f3effd',
              iconBg: '#8b5cf6',
              icon: <TrendingUp size={18} color="#ffffff" />,
            },
            {
              title: 'GCash Portal Transfer',
              value: `₱${fmt(gcashTotals.deducted_to_gcash)}`,
              sub: `${gcashTotals.employee_count || 0} active GCash workers`,
              cardBg: '#eff6ff',
              iconBg: '#3b82f6',
              icon: <Wallet size={18} color="#ffffff" />,
            },
            {
              title: 'Cash Payout (Net)',
              value: `₱${fmt(cashTotals.net_pay)}`,
              sub: `${cashTotals.employee_count || 0} Cash workers`,
              cardBg: '#eafaf1',
              iconBg: '#10b981',
              icon: <Banknote size={18} color="#ffffff" />,
            },
            {
              title: 'Office Vale (Encashment)',
              value: `₱${fmt(gcashTotals.office_vale_deduction)}`,
              sub: `Total Ded: ₱${fmt(grandDeductions)}`,
              cardBg: '#fef0f2',
              iconBg: '#e11d48',
              icon: <AlertCircle size={18} color="#ffffff" />,
            },
          ].map((kpi) => (
            <div
              key={kpi.title}
              className="kpi-card"
              style={{
                background: kpi.cardBg,
                border: 'none',
                borderRadius: 20,
                padding: '18px 20px',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: '50%',
                    background: kpi.iconBg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.12)',
                  }}
                >
                  {kpi.icon}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#4b5563' }}>{kpi.title}</div>
                  <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: '#111827', lineHeight: 1.2 }}>
                    {kpi.value}
                  </div>
                </div>
              </div>
              <div style={{ fontSize: 11.5, color: '#6b7280', fontWeight: 500 }}>{kpi.sub}</div>
            </div>
          ))}
        </div>
      )}

      {/* Module Summary Bento Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 14,
          alignItems: 'stretch',
        }}
      >
        {/* 2. Project Sites & Payroll Sheets */}
        {visible.sites && (
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-header" style={{ padding: '12px 16px' }}>
              <div className="card-title" style={{ fontSize: 13.5 }}>
                <Building2 size={15} color="#8b5cf6" />
                Project Sites &amp; Payroll Sheets
              </div>
              <button className="btn btn-outline btn-sm" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => onNavigateTab('sites')}>
                Sites <ArrowUpRight size={12} />
              </button>
            </div>
            <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {siteStats.map((s, idx) => {
                const pct = Math.max(4, Math.round((s.gross / maxSiteGross) * 100));
                return (
                  <div key={s.id} onClick={() => onJumpToSite(s.id)} style={{ cursor: 'pointer' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 3 }}>
                      <span style={{ fontWeight: 700, color: '#111827', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '68%' }}>
                        <span style={{ color: '#8b5cf6', marginRight: 5 }}>{idx + 1}. {s.code}</span>
                        {s.name}
                      </span>
                      <span className="mono" style={{ fontWeight: 800, color: '#111827' }}>₱{fmt(s.gross)}</span>
                    </div>
                    <div style={{ width: '100%', height: 5, background: '#eef0f4', borderRadius: 99, overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${pct}%`,
                          height: '100%',
                          background: idx === 0 ? 'linear-gradient(90deg, #8b5cf6, #c084fc)' : 'linear-gradient(90deg, #3b82f6, #60a5fa)',
                          borderRadius: 99,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. Finance Summary (GCash vs Cash) */}
        {visible.finance && (
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-header" style={{ padding: '12px 16px' }}>
              <div className="card-title" style={{ fontSize: 13.5 }}>
                <Wallet size={15} color="#3b82f6" />
                Finance Summary (GCash vs. Cash)
              </div>
              <button className="btn btn-outline btn-sm" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => onNavigateTab('summary')}>
                Open <ArrowUpRight size={12} />
              </button>
            </div>
            <div style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ position: 'relative', width: 88, height: 88, flexShrink: 0 }}>
                <svg width="88" height="88" viewBox="0 0 88 88">
                  <circle cx="44" cy="44" r={radius} fill="none" stroke="#10b981" strokeWidth="11" />
                  <circle
                    cx="44"
                    cy="44"
                    r={radius}
                    fill="none"
                    stroke="#8b5cf6"
                    strokeWidth="11"
                    strokeDasharray={`${gcashStroke} ${circumference}`}
                    transform="rotate(-90 44 44)"
                    strokeLinecap="round"
                  />
                </svg>
                <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontSize: 8.5, fontWeight: 700, color: '#6b7280' }}>GROSS</span>
                  <span className="mono" style={{ fontSize: 11.5, fontWeight: 800 }}>{fmtCompact(grandGross)}</span>
                </div>
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 7, fontSize: 12 }}>
                <div style={{ padding: '7px 10px', borderRadius: 10, background: '#f3effd' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6d28d9', fontWeight: 700 }}>
                    <span>GCash</span><span>{gcashSharePct}%</span>
                  </div>
                  <div className="mono" style={{ fontWeight: 800 }}>₱{fmt(gcashGross)}</div>
                </div>
                <div style={{ padding: '7px 10px', borderRadius: 10, background: '#eafaf1' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#047857', fontWeight: 700 }}>
                    <span>Cash</span><span>{cashSharePct}%</span>
                  </div>
                  <div className="mono" style={{ fontWeight: 800 }}>₱{fmt(cashGross)}</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 4. Cutoff Batches */}
        {visible.batches && (
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-header" style={{ padding: '12px 16px' }}>
              <div className="card-title" style={{ fontSize: 13.5 }}>
                <CalendarRange size={15} color="#8b5cf6" />
                Cutoff Batches ({periods.length})
              </div>
              <button className="btn btn-outline btn-sm" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => onNavigateTab('batches')}>
                Manage <ArrowUpRight size={12} />
              </button>
            </div>
            <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                <div style={{ background: '#eff6ff', borderRadius: 10, padding: '8px 10px', textAlign: 'center' }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: '#1d4ed8' }}>OPEN</div>
                  <div className="mono" style={{ fontSize: 18, fontWeight: 800 }}>{batchCounts.open}</div>
                </div>
                <div style={{ background: '#f3effd', borderRadius: 10, padding: '8px 10px', textAlign: 'center' }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: '#6d28d9' }}>APPROVED</div>
                  <div className="mono" style={{ fontSize: 18, fontWeight: 800 }}>{batchCounts.approved}</div>
                </div>
                <div style={{ background: '#eafaf1', borderRadius: 10, padding: '8px 10px', textAlign: 'center' }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: '#047857' }}>RELEASED</div>
                  <div className="mono" style={{ fontSize: 18, fontWeight: 800 }}>{batchCounts.released}</div>
                </div>
              </div>
              <div style={{ fontSize: 12, color: '#4b5563', background: '#f9fafb', padding: '8px 10px', borderRadius: 10 }}>
                Active: <strong style={{ color: '#111827' }}>{activePeriod?.period_covered}</strong> ({activePeriod?.status || 'OPEN'})
              </div>
            </div>
          </div>
        )}

        {/* 5. Employees & Payslips */}
        {visible.payslips && (
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-header" style={{ padding: '12px 16px' }}>
              <div className="card-title" style={{ fontSize: 13.5 }}>
                <FileText size={15} color="#10b981" />
                Employees &amp; Payslips
              </div>
              <button className="btn btn-outline btn-sm" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => onNavigateTab('payslips')}>
                Print <ArrowUpRight size={12} />
              </button>
            </div>
            <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#4b5563' }}>Active Employees</span>
                <strong className="mono">{employees.filter((e) => e.is_active !== false).length} / {employees.length}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#4b5563' }}>Payroll Entries (Active Batch)</span>
                <strong className="mono">{records.length} payslips</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                <span style={{ color: '#4b5563' }}>Regular / OT Man-Hours</span>
                <strong className="mono">{fmt(totalRegularHrs)}h / {fmt(totalOtHrs)}h</strong>
              </div>
            </div>
          </div>
        )}

        {/* 6. 13th Month Pay */}
        {visible.thirteenth && (
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-header" style={{ padding: '12px 16px' }}>
              <div className="card-title" style={{ fontSize: 13.5 }}>
                <Gift size={15} color="#8b5cf6" />
                13th Month Pay Summary
              </div>
              <button className="btn btn-outline btn-sm" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => onNavigateTab('thirteenth')}>
                View <ArrowUpRight size={12} />
              </button>
            </div>
            <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ background: '#f3effd', borderRadius: 12, padding: '10px 12px' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#6d28d9' }}>TOTAL 13TH MONTH PAY (÷ 12)</div>
                <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: '#111827' }}>
                  ₱{fmt(thirteenthSummary.totalPay)}
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#4b5563' }}>
                <span>Total Net Received: <strong className="mono">₱{fmt(thirteenthSummary.totalNet)}</strong></span>
                <span>{thirteenthSummary.employees} staff</span>
              </div>
            </div>
          </div>
        )}

        {/* 7. HR Benefits & Deductions */}
        {visible.deductions && (
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-header" style={{ padding: '12px 16px' }}>
              <div className="card-title" style={{ fontSize: 13.5 }}>
                <ShieldCheck size={15} color="#e11d48" />
                HR Benefits &amp; Deductions
              </div>
              <button className="btn btn-outline btn-sm" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => onNavigateTab('benefits')}>
                Config <ArrowUpRight size={12} />
              </button>
            </div>
            <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 7 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, paddingBottom: 4, borderBottom: '1px solid #f1f5f9' }}>
                <span>Total Deductions</span>
                <span className="mono" style={{ color: '#be123c' }}>₱{fmt(grandDeductions)}</span>
              </div>
              {deductionBreakdown.map((d) => {
                const share = grandDeductions > 0 ? Math.round((d.amount / grandDeductions) * 100) : 0;
                return (
                  <div key={d.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#334155', fontWeight: 600 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 2, background: d.color }} />
                      {d.label}
                    </span>
                    <span className="mono" style={{ fontWeight: 700 }}>
                      ₱{fmt(d.amount)} <span style={{ color: '#9ca3af', fontSize: 10 }}>({share}%)</span>
                    </span>
                  </div>
                );
              })}
              <div style={{ fontSize: 11, color: '#6b7280', marginTop: 2 }}>
                Defaults: SSS ₱{benefitConfig.sss_contribution_default || 0} • PHIC ₱{benefitConfig.phic_contribution_default || 0} • HDMF ₱{benefitConfig.hdmf_contribution_default || 0}
              </div>
            </div>
          </div>
        )}

        {/* 8. Leave Management */}
        {visible.leaves && (
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-header" style={{ padding: '12px 16px' }}>
              <div className="card-title" style={{ fontSize: 13.5 }}>
                <CalendarCheck2 size={15} color="#0f766e" />
                Leave Management
              </div>
              <button className="btn btn-outline btn-sm" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => onNavigateTab('leaves')}>
                Open <ArrowUpRight size={12} />
              </button>
            </div>
            <div style={{ padding: '12px 16px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              <div style={{ background: '#fef7e6', borderRadius: 10, padding: '10px 8px', textAlign: 'center' }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#b45309' }}>PENDING</div>
                <div className="mono" style={{ fontSize: 18, fontWeight: 800 }}>{leaveSummary.pending}</div>
              </div>
              <div style={{ background: '#eafaf1', borderRadius: 10, padding: '10px 8px', textAlign: 'center' }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#047857' }}>PAID HRS</div>
                <div className="mono" style={{ fontSize: 18, fontWeight: 800 }}>{leaveSummary.approvedHours}h</div>
              </div>
              <div style={{ background: '#f3effd', borderRadius: 10, padding: '10px 8px', textAlign: 'center' }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#6d28d9' }}>TYPES</div>
                <div className="mono" style={{ fontSize: 18, fontWeight: 800 }}>{leaveSummary.totalTypes}</div>
              </div>
            </div>
          </div>
        )}

        {/* 9. Holiday Calendar */}
        {visible.holidays && (
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-header" style={{ padding: '12px 16px', background: '#fffbeb' }}>
              <div className="card-title" style={{ fontSize: 13.5 }}>
                <Calendar size={14} color="#d97706" />
                Cutoff Holidays ({periodHolidays.length})
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn btn-sm btn-emerald" style={{ padding: '3px 8px', fontSize: 11 }} onClick={onApplyPeriodHolidays}>
                  <Sparkles size={11} /> Sync
                </button>
                <button className="btn btn-outline btn-sm" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => onNavigateTab('holidays')}>
                  Calendar
                </button>
              </div>
            </div>
            <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {periodHolidays.length === 0 ? (
                <div style={{ fontSize: 12, color: '#6b7280' }}>No holidays in this cutoff.</div>
              ) : (
                periodHolidays.slice(0, 4).map((h) => (
                  <div
                    key={h.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '6px 10px',
                      background: '#fffbeb',
                      border: '1px solid #fde68a',
                      borderRadius: 8,
                      fontSize: 11.5,
                    }}
                  >
                    <span style={{ fontWeight: 700, color: '#78350f' }}>{h.name}</span>
                    <span className="badge badge-amber" style={{ fontSize: 10 }}>
                      {h.holiday_type === 'REGULAR' ? '200%' : h.holiday_type === 'SPECIAL' ? '+30%' : '100%'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 10. Top Office Vale Balances */}
        {visible.vales && (
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-header" style={{ padding: '12px 16px' }}>
              <div className="card-title" style={{ fontSize: 13.5 }}>
                <Users size={14} color="#e11d48" />
                Top Office Vale Balances
              </div>
              <button className="btn btn-outline btn-sm" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => onNavigateTab('employees')}>
                Employees
              </button>
            </div>
            <div style={{ padding: '10px 16px', display: 'flex', flexDirection: 'column', gap: 7 }}>
              {topVales.length === 0 ? (
                <div style={{ fontSize: 12, color: '#6b7280' }}>No outstanding Office Vale balances.</div>
              ) : (
                topVales.map((r) => (
                  <div
                    key={r.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 11.5,
                      paddingBottom: 6,
                      borderBottom: '1px solid #f1f5f9',
                    }}
                  >
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '62%' }}>
                      <div style={{ fontWeight: 700, color: '#111827' }}>{r.employee_name}</div>
                      <div style={{ fontSize: 10, color: '#6b7280' }}>{r.site_code} • Ded: ₱{fmt(r.office_vale_deduction)}</div>
                    </div>
                    <div className="mono" style={{ fontWeight: 800, color: '#b45309' }}>
                      ₱{fmt(r.office_vale_balance)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 11. Administration & Recent Audit Logs (Admin Only) */}
        {userRole === 'ADMIN' && visible.audit && (
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-header" style={{ padding: '12px 16px' }}>
              <div className="card-title" style={{ fontSize: 13.5 }}>
                <ClipboardList size={14} color="#6d28d9" />
                Administration &amp; Audit Log
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn btn-outline btn-sm" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => onNavigateTab('staff')}>
                  Staff
                </button>
                <button className="btn btn-outline btn-sm" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => onNavigateTab('audit')}>
                  Logs
                </button>
              </div>
            </div>
            <div style={{ padding: '10px 16px', display: 'flex', flexDirection: 'column', gap: 7 }}>
              {recentLogs.length === 0 ? (
                <div style={{ fontSize: 12, color: '#6b7280' }}>No recent audit log entries.</div>
              ) : (
                recentLogs.map((log) => (
                  <div key={log.id} style={{ fontSize: 11.5, paddingBottom: 5, borderBottom: '1px solid #f1f5f9' }}>
                    <div style={{ fontWeight: 700, color: '#111827' }}>{log.action}</div>
                    <div style={{ fontSize: 10.5, color: '#6b7280', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {log.username || 'system'} • {log.details}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Customize Dashboard Modal */}
      {showCustomize && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 90,
            padding: 16,
          }}
          onClick={() => setShowCustomize(false)}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 20,
              padding: 24,
              width: '100%',
              maxWidth: 480,
              boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h3 style={{ fontSize: 16.5, fontWeight: 800, color: '#111827' }}>Customize Dashboard</h3>
                <p style={{ fontSize: 12, color: '#6b7280' }}>Select which module summaries appear on your dashboard.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomize(false)}
                style={{ background: 'transparent', border: 'none', color: '#9ca3af', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '55vh', overflowY: 'auto', paddingRight: 4 }}>
              {availableWidgets.map((w) => (
                <label
                  key={w.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderRadius: 12,
                    border: `1px solid ${visible[w.id] ? '#c4b5fd' : '#eef0f4'}`,
                    background: visible[w.id] ? '#f3effd' : '#f9fafb',
                    cursor: 'pointer',
                    fontSize: 13,
                    fontWeight: 600,
                    color: '#111827',
                  }}
                >
                  <div>
                    <div>{w.label}</div>
                    <div style={{ fontSize: 10.5, color: '#6b7280', fontWeight: 500 }}>{w.group}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(visible[w.id])}
                    onChange={() => toggleWidget(w.id)}
                    style={{ width: 16, height: 16, accentColor: '#8b5cf6' }}
                  />
                </label>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 18 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setVisible(DEFAULT_VISIBLE)}
                >
                  Show All
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setVisible({ kpis: true })}
                >
                  Minimal
                </button>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCustomize(false)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
