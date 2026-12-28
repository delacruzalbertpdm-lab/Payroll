import React, { useState, useMemo, useEffect } from 'react';
import PaginationBar from './PaginationBar';
import { getHolidaysInPeriod } from '../data/initialPayrollData';
import {
  Plus,
  Printer,
  Download,
  SlidersHorizontal,
  Edit3,
  Trash2,
  CheckCircle2,
  Building2,
  Wallet,
  Banknote,
  Search,
  X,
  Sparkles,
  Calendar,
} from 'lucide-react';

const fmt = (val) => {
  const n = parseFloat(val) || 0;
  return n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const round3 = (v) => Math.round((Number(v) || 0) * 1000) / 1000;

export default function PayrollSheetView({
  sites,
  employees,
  records,
  benefitConfig,
  activePeriod,
  holidays,
  selectedSiteId,
  onSelectSiteId,
  onUpdateRecord,
  onCreateRecord,
  onDeleteRecord,
  onOpenPayslipForRecord,
  onApplyPeriodHolidays,
}) {
  const [paymentFilter, setPaymentFilter] = useState('ALL'); // 'ALL', 'GCASH', 'CASH'
  const [showFullColumns, setShowFullColumns] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [pageSize, setPageSize] = useState(10);
  const [gcashPage, setGcashPage] = useState(1);
  const [cashPage, setCashPage] = useState(1);

  useEffect(() => {
    setGcashPage(1);
    setCashPage(1);
  }, [selectedSiteId, searchQuery, paymentFilter, pageSize]);

  const currentSite = useMemo(
    () => sites.find((s) => Number(s.id) === Number(selectedSiteId)) || sites[0],
    [sites, selectedSiteId]
  );

  const periodHolidays = useMemo(() => {
    if (!activePeriod?.start_date || !activePeriod?.end_date) return [];
    return getHolidaysInPeriod(holidays || [], activePeriod.start_date, activePeriod.end_date);
  }, [holidays, activePeriod]);

  const hasRegHolidayInPeriod = periodHolidays.some((h) => h.holiday_type === 'REGULAR');
  const hasSpecHolidayInPeriod = periodHolidays.some((h) => h.holiday_type === 'SPECIAL');

  const siteRecords = useMemo(() => {
    return records.filter((r) => {
      if (selectedSiteId !== 'ALL' && Number(r.site_id) !== Number(selectedSiteId)) {
        return false;
      }
      if (
        searchQuery.trim() &&
        !r.employee_name.toLowerCase().includes(searchQuery.trim().toLowerCase()) &&
        !(r.remarks || '').toLowerCase().includes(searchQuery.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [records, selectedSiteId, searchQuery]);

  const gcashRecords = useMemo(
    () => siteRecords.filter((r) => r.payment_method === 'GCASH'),
    [siteRecords]
  );
  const cashRecords = useMemo(
    () => siteRecords.filter((r) => r.payment_method === 'CASH'),
    [siteRecords]
  );

  // Add Worker to Site Modal state
  const [newRow, setNewRow] = useState({
    employee_id: '',
    payment_method: 'GCASH',
    daily_rate: 620,
    days_worked: 5,
    ot_hours: 0,
    gcash_charge: benefitConfig.gcash_charge_default || 20,
    total_office_vale: 0,
    office_vale_deduction: 0,
    phic_contribution: benefitConfig.phic_contribution_default || 250,
    sss_contribution: 0,
    site_vale: 0,
    corpo: 0,
    others: 0,
    remarks: '',
  });

  const handleEmployeeSelectForNewRow = (empId) => {
    const emp = employees.find((e) => Number(e.id) === Number(empId));
    if (!emp) {
      setNewRow((prev) => ({ ...prev, employee_id: empId }));
      return;
    }
    setNewRow({
      employee_id: emp.id,
      payment_method: emp.payment_method,
      daily_rate: emp.daily_rate,
      days_worked: 5,
      ot_hours: 0,
      gcash_charge:
        emp.payment_method === 'GCASH' && emp.has_gcash_charge
          ? benefitConfig.gcash_charge_default
          : 0,
      total_office_vale: emp.total_office_vale || 0,
      office_vale_deduction: emp.default_office_vale_deduction || 0,
      phic_contribution: emp.has_phic ? benefitConfig.phic_contribution_default : 0,
      sss_contribution: emp.has_sss ? benefitConfig.sss_contribution_default : 0,
      site_vale: 0,
      corpo: 0,
      others: 0,
      remarks: '',
    });
  };

  const handleSubmitNewRow = async (e) => {
    e.preventDefault();
    if (!newRow.employee_id) return;
    const targetSiteId =
      selectedSiteId === 'ALL'
        ? employees.find((emp) => Number(emp.id) === Number(newRow.employee_id))?.site_id ||
          sites[0]?.id
        : selectedSiteId;

    await onCreateRecord({
      ...newRow,
      period_id: activePeriod?.id || 1,
      site_id: targetSiteId,
    });
    setShowAddModal(false);
  };

  const handleExportCsv = () => {
    const csvEscape = (v) => {
      if (v === null || v === undefined || v === '') return '';
      const s = String(v);
      if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const toRow = (arr) => arr.map(csvEscape).join(',');
    const n = (v) => {
      const x = parseFloat(v);
      return Number.isFinite(x) ? round2(x) : 0;
    };
    const blankOrNum = (v) => {
      const x = parseFloat(v);
      return x ? round2(x) : '';
    };
    const periodLabel = activePeriod?.period_covered || '';

    const groupHeader = [
      'FULL NAME ', '', 'REGULAR RATE', '', '', 'OVERTIME', '', '', '',
      'REST DAY', '', '', '', 'HOLIDAY', '', '', '', '', '', '', '',
      'SSS RATE', 'GCASH CHARGE', 'GROSS', 'DEDUCTIONS',
      '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '',
      'NET', 'SIGNATURE', '', '',
    ];
    const subHeader = [
      '', '', 'DAILY RATE', 'NO. OF DAYS', 'AMOUNT',
      'NO. OF HRS', 'AMOUNT', 'NIGHT DIFFERENTIAL (HRS)', 'AMOUNT',
      'NO. OF DAYS', 'AMOUNT', 'NO. OF OVERTIME HRS', 'AMOUNT',
      'REGULAR HOLIDAY ', 'AMOUNT', 'NO. OF OVERTIME HRS', 'AMOUNT',
      'SPECIAL NON-WORKING HOLIDAY ', 'AMOUNT', 'NO. OF OVERTIME HRS', 'AMOUNT',
      '', '', '',
      'TOTAL OFFICE VALE', 'OFFICE VALE DEDUCTION', 'BALANCE',
      'SSS CONTRIBUTION', 'SSS SALARY LOAN', 'SSS CALAMITY LOAN',
      'SSS EMERGENCY LOAN', 'SSS RESTRUCTURED', 'SSS CONDONATION (4)',
      'HDMF CONTRIBUTION', 'HDMF MPL', 'HDMF CL', 'PHIC CONTRIBUTION',
      'ABULOY', 'SITE VALE', 'CORPO', 'OTHERS',
      '', '', '', '',
    ];

    const buildWorkerRow = (r, idx) => [
      idx + 1,
      r.employee_name || '',
      n(r.daily_rate),
      n(r.days_worked),
      n(r.regular_amount),
      blankOrNum(r.ot_hours),
      n(r.ot_amount),
      blankOrNum(r.night_diff_hours),
      n(r.night_diff_amount),
      blankOrNum(r.rest_day_days),
      n(r.rest_day_amount),
      blankOrNum(r.rest_day_ot_hours),
      n(r.rest_day_ot_amount),
      blankOrNum(r.reg_holiday_days),
      n(r.reg_holiday_amount),
      blankOrNum(r.reg_holiday_ot_hours),
      n(r.reg_holiday_ot_amount),
      blankOrNum(r.spec_holiday_days),
      n(r.spec_holiday_amount),
      blankOrNum(r.spec_holiday_ot_hours),
      n(r.spec_holiday_ot_amount),
      blankOrNum(r.sss_rate),
      blankOrNum(r.gcash_charge),
      n(r.gross_pay),
      blankOrNum(r.total_office_vale),
      blankOrNum(r.office_vale_deduction),
      n(r.office_vale_balance),
      blankOrNum(r.sss_contribution),
      blankOrNum(r.sss_salary_loan),
      blankOrNum(r.sss_calamity_loan),
      blankOrNum(r.sss_emergency_loan),
      blankOrNum(r.sss_restructured),
      blankOrNum(r.sss_condonation),
      blankOrNum(r.hdmf_contribution),
      blankOrNum(r.hdmf_mpl),
      blankOrNum(r.hdmf_cl),
      blankOrNum(r.phic_contribution),
      blankOrNum(r.abuloy),
      blankOrNum(r.site_vale),
      blankOrNum(r.corpo),
      blankOrNum(r.others),
      n(r.net_pay),
      '',
      n(r.net_pay),
      r.is_signed ? 'True' : '',
      r.remarks || '',
    ];

    const buildSectionTotals = (rows) => {
      const sumF = (f) => round2(rows.reduce((a, r) => a + (parseFloat(r[f]) || 0), 0));
      const activeCnt = rows.filter((r) => (parseFloat(r.days_worked) || 0) > 0).length;
      const totNet = sumF('net_pay');
      const totDed = sumF('total_deductions');
      const totalRow = [
        activeCnt, 'TOTAL:', '',
        round2(sumF('days_worked') * 8), '',
        sumF('ot_hours'), '',
        sumF('night_diff_hours'), '',
        '', '',
        sumF('rest_day_ot_hours'), '',
        round2(sumF('reg_holiday_days') * 8), '',
        sumF('reg_holiday_ot_hours'), '',
        round2(sumF('spec_holiday_days') * 8), '',
        sumF('spec_holiday_ot_hours'), '',
        '', '',
        sumF('gross_pay'), '',
        sumF('office_vale_deduction'), '',
        sumF('sss_contribution'), sumF('sss_salary_loan'), sumF('sss_calamity_loan'),
        sumF('sss_emergency_loan'), sumF('sss_restructured'), sumF('sss_condonation'),
        sumF('hdmf_contribution'), sumF('hdmf_mpl'), sumF('hdmf_cl'), sumF('phic_contribution'),
        sumF('abuloy'), sumF('site_vale'), sumF('corpo'), sumF('others'),
        totNet, '', totNet, 'True', '',
      ];
      const dedRow = new Array(45).fill('');
      dedRow[23] = totDed;
      const netRow = new Array(45).fill('');
      netRow[23] = totNet;
      return [totalRow, dedRow, netRow];
    };

    const lines = [];
    const targetSites =
      selectedSiteId === 'ALL'
        ? sites.filter((s) => siteRecords.some((r) => Number(r.site_id) === Number(s.id)))
        : sites.filter((s) => Number(s.id) === Number(selectedSiteId));

    const gcashSummaryRows = [];
    const cashSummaryRows = [];

    targetSites.forEach((site) => {
      const siteRecs = siteRecords.filter((r) => Number(r.site_id) === Number(site.id));
      const siteGcash = siteRecs.filter((r) => r.payment_method === 'GCASH');
      const siteCash = siteRecs.filter((r) => r.payment_method === 'CASH');
      const siteTitle = site.full_title || `${site.code} ${site.name}`;

      if (siteGcash.length > 0 && (paymentFilter === 'ALL' || paymentFilter === 'GCASH')) {
        lines.push(toRow(['', 'WEEKLY PAYROLL REPORT']));
        lines.push('');
        const meta = new Array(40).fill('');
        meta[0] = 'NAME OF PROJECT: ';
        meta[2] = siteTitle;
        meta[33] = 'PERIOD COVERED:';
        meta[38] = periodLabel;
        lines.push(toRow(meta));
        lines.push('');
        lines.push(toRow(groupHeader));
        lines.push(toRow(subHeader));
        siteGcash.forEach((r, idx) => lines.push(toRow(buildWorkerRow(r, idx))));
        buildSectionTotals(siteGcash).forEach((row) => lines.push(toRow(row)));
        lines.push('');

        const sumF = (f) => round2(siteGcash.reduce((a, r) => a + (parseFloat(r[f]) || 0), 0));
        const gross = sumF('gross_pay');
        const ov = sumF('office_vale_deduction');
        gcashSummaryRows.push({
          siteTitle,
          empCount: siteGcash.filter((r) => (parseFloat(r.days_worked) || 0) > 0).length,
          manHoursDays: round2(sumF('days_worked') * 8),
          manHoursOt: sumF('ot_hours'),
          gross,
          ov,
          sss_contribution: sumF('sss_contribution'),
          sss_salary_loan: sumF('sss_salary_loan'),
          sss_calamity_loan: sumF('sss_calamity_loan'),
          sss_emergency_loan: sumF('sss_emergency_loan'),
          sss_restructured: sumF('sss_restructured'),
          sss_condonation: sumF('sss_condonation'),
          hdmf_contribution: sumF('hdmf_contribution'),
          hdmf_mpl: sumF('hdmf_mpl'),
          hdmf_cl: sumF('hdmf_cl'),
          phic_contribution: sumF('phic_contribution'),
          abuloy: sumF('abuloy'),
          site_vale: sumF('site_vale'),
          corpo: sumF('corpo'),
          others: sumF('others'),
          net_pay: sumF('net_pay'),
          deducted_to_gcash: round2(gross - ov),
        });
      }

      if (siteCash.length > 0 && (paymentFilter === 'ALL' || paymentFilter === 'CASH')) {
        const meta = new Array(40).fill('');
        meta[0] = 'NAME OF PROJECT: ';
        meta[2] = siteTitle;
        meta[33] = 'PERIOD COVERED:';
        meta[38] = periodLabel;
        lines.push(toRow(meta));
        lines.push('');
        lines.push(toRow(['', 'CASH']));
        lines.push(toRow(groupHeader));
        lines.push(toRow(subHeader));
        siteCash.forEach((r, idx) => lines.push(toRow(buildWorkerRow(r, idx))));
        buildSectionTotals(siteCash).forEach((row) => lines.push(toRow(row)));
        lines.push('');

        const sumF = (f) => round2(siteCash.reduce((a, r) => a + (parseFloat(r[f]) || 0), 0));
        cashSummaryRows.push({
          siteTitle,
          empCount: siteCash.filter((r) => (parseFloat(r.days_worked) || 0) > 0).length,
          manHoursDays: round2(sumF('days_worked') * 8),
          manHoursOt: sumF('ot_hours'),
          gross: sumF('gross_pay'),
          ov: sumF('office_vale_deduction'),
          sss_contribution: sumF('sss_contribution'),
          sss_salary_loan: sumF('sss_salary_loan'),
          sss_calamity_loan: sumF('sss_calamity_loan'),
          sss_emergency_loan: sumF('sss_emergency_loan'),
          sss_restructured: sumF('sss_restructured'),
          sss_condonation: sumF('sss_condonation'),
          hdmf_contribution: sumF('hdmf_contribution'),
          hdmf_mpl: sumF('hdmf_mpl'),
          hdmf_cl: sumF('hdmf_cl'),
          phic_contribution: sumF('phic_contribution'),
          abuloy: sumF('abuloy'),
          site_vale: sumF('site_vale'),
          corpo: sumF('corpo'),
          others: sumF('others'),
          net_pay: sumF('net_pay'),
        });
      }
    });

    if (gcashSummaryRows.length > 0) {
      lines.push(toRow([
        'GCASH ', '', 'PERIOD COVERED:', periodLabel, '', '', '', 'FINANCE DEPARTMENT',
        '', '', '', '', '', '', '', '', '', '', 'PROJECT IN CHARGE', '', 'ADMIN', 'EMPLOYEE', 'GCASH PORTAL', '', '',
      ]));
      lines.push(toRow([
        '#', 'PROJECT NAME', 'No. of Employees', 'Man Hours (Days)', 'Man Hours (OT)',
        'GROSS', 'OFFICE VALE', 'SSS CONTRIBUTION', 'SSS SALARY LOAN', 'SSS CALAMITY LOAN',
        'SSS EMERGENCY LOAN', 'SSS RESTRUCTURED', 'SSS CONDONATION (4)', 'HDMF CONTRIBUTION',
        'HDMF MPL', 'HDMF CL', 'PHIC CONTRIBUTION', 'ABULOY', 'SITE VALE', 'CORPO', 'OTHERS',
        'NET PAYROLL', 'DEDUCTED TO GCASH (GROSS LESS OFFICE VALE)', '', '',
      ]));
      gcashSummaryRows.forEach((s, idx) => {
        lines.push(toRow([
          idx + 1, s.siteTitle, s.empCount, s.manHoursDays, s.manHoursOt,
          s.gross, s.ov, s.sss_contribution, s.sss_salary_loan, s.sss_calamity_loan,
          s.sss_emergency_loan, s.sss_restructured, s.sss_condonation, s.hdmf_contribution,
          s.hdmf_mpl, s.hdmf_cl, s.phic_contribution, s.abuloy, s.site_vale, s.corpo, s.others,
          s.net_pay, s.deducted_to_gcash, '', '',
        ]));
      });
      const totG = (k) => round2(gcashSummaryRows.reduce((a, r) => a + (r[k] || 0), 0));
      const gGross = totG('gross');
      const gOv = totG('ov');
      const gDeducted = totG('deducted_to_gcash');
      lines.push(toRow([
        '', 'TOTAL', totG('empCount'), totG('manHoursDays'), totG('manHoursOt'),
        gGross, gOv, totG('sss_contribution'), totG('sss_salary_loan'), totG('sss_calamity_loan'),
        totG('sss_emergency_loan'), totG('sss_restructured'), totG('sss_condonation'), totG('hdmf_contribution'),
        totG('hdmf_mpl'), totG('hdmf_cl'), totG('phic_contribution'), totG('abuloy'), totG('site_vale'),
        totG('corpo'), totG('others'), totG('net_pay'), gDeducted, gDeducted, 0,
      ]));
      lines.push('');
      lines.push(toRow(['', 'TOTAL PAYROLL', '', gGross]));
      lines.push('');
      lines.push(toRow(['', 'OFFICE VALE (FOR ENCASHMENT)', '', gOv]));
      lines.push('');
      lines.push(toRow(['', 'TOTAL PAYROLL DEDUCTED TO GCASH', '', gDeducted]));
      lines.push('');
    }

    if (cashSummaryRows.length > 0) {
      lines.push(toRow([
        'CASH ', '', 'PERIOD COVERED:', periodLabel, '', '', '', 'FINANCE DEPARTMENT',
        '', '', '', '', '', '', '', '', '', '', 'PROJECT IN CHARGE', '', 'ADMIN', 'EMPLOYEE', '', '', '',
      ]));
      lines.push(toRow([
        '#', 'PROJECT NAME', 'No. of Employees', 'Man Hours (Days)', 'Man Hours (OT)',
        'GROSS', 'OFFICE VALE', 'SSS CONTRIBUTION', 'SSS SALARY LOAN', 'SSS CALAMITY LOAN',
        'SSS EMERGENCY LOAN', 'SSS RESTRUCTURED', 'SSS CONDONATION (4)', 'HDMF CONTRIBUTION',
        'HDMF MPL', 'HDMF CL', 'PHIC CONTRIBUTION', 'ABULOY', 'SITE VALE', 'CORPO', 'OTHERS',
        'NET PAYROLL', '', '', '',
      ]));
      cashSummaryRows.forEach((s, idx) => {
        lines.push(toRow([
          idx + 1, s.siteTitle, s.empCount, s.manHoursDays, s.manHoursOt,
          s.gross, s.ov, s.sss_contribution, s.sss_salary_loan, s.sss_calamity_loan,
          s.sss_emergency_loan, s.sss_restructured, s.sss_condonation, s.hdmf_contribution,
          s.hdmf_mpl, s.hdmf_cl, s.phic_contribution, s.abuloy, s.site_vale, s.corpo, s.others,
          s.net_pay, '', '', '',
        ]));
      });
      const totC = (k) => round2(cashSummaryRows.reduce((a, r) => a + (r[k] || 0), 0));
      lines.push(toRow([
        '', 'TOTAL CASH:', totC('empCount'), totC('manHoursDays'), totC('manHoursOt'),
        totC('gross'), totC('ov'), totC('sss_contribution'), totC('sss_salary_loan'), totC('sss_calamity_loan'),
        totC('sss_emergency_loan'), totC('sss_restructured'), totC('sss_condonation'), totC('hdmf_contribution'),
        totC('hdmf_mpl'), totC('hdmf_cl'), totC('phic_contribution'), totC('abuloy'), totC('site_vale'),
        totC('corpo'), totC('others'), totC('net_pay'), '', 0, 0,
      ]));
      lines.push('');
      lines.push(toRow(['', 'PREPARED BY: ']));
    }

    const csvText = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `Weekly_Payroll_${selectedSiteId === 'ALL' ? 'ALL' : currentSite?.code || 'SITE'}_${periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_')}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderSectionTable = (title, methodBadge, rows, page, setPage) => {
    const sum = (field) => rows.reduce((acc, r) => acc + (parseFloat(r[field]) || 0), 0);
    const totalDaysManHours = rows.reduce(
      (acc, r) => acc + (parseFloat(r.days_worked) || 0) * 8.0,
      0
    );
    const activeHeadcount = rows.filter((r) => (parseFloat(r.days_worked) || 0) > 0).length;

    const effectiveSize = pageSize === 'ALL' ? Math.max(rows.length, 1) : Number(pageSize) || 10;
    const totalPages = Math.max(1, Math.ceil(rows.length / effectiveSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const pagedRows =
      pageSize === 'ALL'
        ? rows
        : rows.slice((safePage - 1) * effectiveSize, safePage * effectiveSize);
    const rowOffset = pageSize === 'ALL' ? 0 : (safePage - 1) * effectiveSize;

    return (
      <div className="card" style={{ marginBottom: 24 }}>
        <div
          className="card-header"
          style={{
            background: methodBadge === 'GCASH' ? '#eff6ff' : '#ecfdf5',
            borderBottom: '2px solid #cbd5e1',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                className={`badge ${methodBadge === 'GCASH' ? 'badge-gcash' : 'badge-cash'}`}
                style={{ fontSize: 12, padding: '4px 10px' }}
              >
                {methodBadge === 'GCASH' ? <Wallet size={13} /> : <Banknote size={13} />}
                {methodBadge} PAYROLL REPORT
              </span>
              <span style={{ fontWeight: 800, fontSize: 15, color: '#0f172a' }}>
                NAME OF PROJECT:{' '}
                <span style={{ color: '#1d4ed8' }}>
                  {selectedSiteId === 'ALL' ? 'ALL CONSTRUCTION SITES' : currentSite?.full_title}
                </span>
              </span>
            </div>
            <div style={{ fontSize: 12, color: '#475569', marginTop: 3 }}>
              PERIOD COVERED: <strong>{activePeriod?.period_covered}</strong> • Workers with Regular
              Days: <strong>{activeHeadcount}</strong> (Total Rows: {rows.length}) • Total Regular
              Man-Hours (Days × 8): <strong className="mono">{fmt(totalDaysManHours)} hrs</strong>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>GROSS PAYROLL</div>
              <div className="mono" style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                ₱{fmt(sum('gross_pay'))}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, color: '#be123c', fontWeight: 700 }}>DEDUCTIONS</div>
              <div className="mono" style={{ fontSize: 15, fontWeight: 800, color: '#e11d48' }}>
                ₱{fmt(sum('total_deductions'))}
              </div>
            </div>
            <div
              style={{
                textAlign: 'right',
                background: '#0f172a',
                color: '#fff',
                padding: '6px 12px',
                borderRadius: 8,
              }}
            >
              <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700 }}>NET PAYROLL</div>
              <div className="mono" style={{ fontSize: 16, fontWeight: 800, color: '#4ade80' }}>
                ₱{fmt(sum('net_pay'))}
              </div>
            </div>
          </div>
        </div>

        <div className="table-scroll">
          <table className="payroll-table">
            <thead>
              <tr>
                <th rowSpan={2}>#</th>
                <th rowSpan={2} style={{ minWidth: 190, textAlign: 'left' }}>
                  FULL NAME
                </th>
                <th colSpan={3} style={{ background: '#1e3a8a' }}>
                  REGULAR RATE
                </th>
                <th colSpan={showFullColumns ? 4 : 2} style={{ background: '#0f766e' }}>
                  OVERTIME
                </th>
                {showFullColumns && (
                  <th colSpan={4} style={{ background: '#4338ca' }}>
                    REST DAY
                  </th>
                )}
                <th colSpan={showFullColumns ? 8 : 4} style={{ background: '#6d28d9' }}>
                  HOLIDAY (REGULAR &amp; SPECIAL)
                </th>
                <th colSpan={2} style={{ background: '#0f766e' }}>
                  PAID LEAVE
                </th>
                <th rowSpan={2}>SSS RATE</th>
                <th rowSpan={2}>GCASH CHARGE</th>
                <th rowSpan={2} style={{ background: '#0369a1' }}>
                  GROSS
                </th>
                <th
                  colSpan={showFullColumns ? 17 : 9}
                  style={{ background: '#881337' }}
                >
                  DEDUCTIONS
                </th>
                <th rowSpan={2} style={{ background: '#14532d' }}>
                  NET PAY
                </th>
                <th rowSpan={2}>SIGNED</th>
                <th rowSpan={2}>REMARKS</th>
                <th rowSpan={2} className="no-print">
                  ACTIONS
                </th>
              </tr>
              <tr className="sub-header">
                {/* Regular */}
                <th>DAILY RATE</th>
                <th title="Regular Hours Worked (8 hrs = 1 day)">REG HRS</th>
                <th>AMOUNT</th>
                {/* Overtime */}
                <th>NO. OF HRS</th>
                <th>AMOUNT</th>
                {showFullColumns && (
                  <>
                    <th>NIGHT DIFF (HRS)</th>
                    <th>AMOUNT</th>
                    {/* Rest Day */}
                    <th>RD DAYS</th>
                    <th>AMOUNT</th>
                    <th>RD OT HRS</th>
                    <th>AMOUNT</th>
                  </>
                )}
                {/* Holiday (Always visible: Reg & Spec Hours + Amount) */}
                <th title="Regular Holiday Hours Worked (Double Pay / +100%)">REG HOL (HRS)</th>
                <th>AMOUNT</th>
                {showFullColumns && (
                  <>
                    <th>REG HOL OT</th>
                    <th>AMOUNT</th>
                  </>
                )}
                <th title="Special Non-Working Holiday Hours Worked (+30%)">SPEC HOL (HRS)</th>
                <th>AMOUNT</th>
                {showFullColumns && (
                  <>
                    <th>SPEC HOL OT</th>
                    <th>AMOUNT</th>
                  </>
                )}
                <th title="Approved Paid Leave Hours (synced from Leave Module)">LEAVE (HRS)</th>
                <th>AMOUNT</th>
                {/* Deductions */}
                <th>TOTAL OFFICE VALE</th>
                <th>VALE DEDUCTION</th>
                <th>VALE BALANCE</th>
                <th>SSS CONTRIB</th>
                {showFullColumns && (
                  <>
                    <th>SSS SAL LOAN</th>
                    <th>SSS CAL LOAN</th>
                    <th>SSS EMERG</th>
                    <th>SSS RESTR</th>
                    <th>SSS COND(4)</th>
                    <th>HDMF CONTRIB</th>
                  </>
                )}
                <th>HDMF MPL</th>
                {showFullColumns && <th>HDMF CL</th>}
                <th>PHIC CONTRIB</th>
                {showFullColumns && <th>ABULOY</th>}
                <th>SITE VALE</th>
                <th>CORPO</th>
                <th>OTHERS</th>
              </tr>
            </thead>

            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={showFullColumns ? 40 : 22}
                    style={{ textAlign: 'center', padding: 24, color: '#64748b' }}
                  >
                    Walang {methodBadge} payroll records para sa site na ito. Click "+ Add Worker to
                    Payroll" sa taas.
                  </td>
                </tr>
              ) : (
                pagedRows.map((r, idx) => (
                  <tr key={r.id}>
                    <td className="mono" style={{ textAlign: 'center', color: '#64748b' }}>
                      {rowOffset + idx + 1}
                    </td>
                    <td style={{ fontWeight: 700, color: '#0f172a' }}>
                      <div>{r.employee_name}</div>
                      {selectedSiteId === 'ALL' && (
                        <div style={{ fontSize: 10, color: '#2563eb', fontWeight: 600 }}>
                          {r.site_name}
                        </div>
                      )}
                    </td>

                    {/* Daily Rate (Auto-pulled from Employee Profile) */}
                    <td className="mono" style={{ textAlign: 'right', color: '#475569', fontWeight: 600 }}>
                      ₱{fmt(r.daily_rate)}
                    </td>
                    {/* Regular Hours Worked (8 hrs = 1 day) */}
                    <td style={{ textAlign: 'right', background: '#eff6ff' }}>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        className="cell-input"
                        style={{ width: 58, fontWeight: 700, color: '#1d4ed8' }}
                        title="Regular Hours Worked (8 hrs = 1 day)"
                        value={round2((parseFloat(r.days_worked) || 0) * 8)}
                        onChange={(e) => {
                          const hrs = parseFloat(e.target.value) || 0;
                          onUpdateRecord(r.id, { days_worked: round3(hrs / 8) });
                        }}
                      />
                      <div style={{ fontSize: 10, color: '#64748b', marginTop: 1 }}>
                        {round2(parseFloat(r.days_worked) || 0)}d
                      </div>
                    </td>
                    {/* Regular Amount */}
                    <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                      {fmt(r.regular_amount)}
                    </td>

                    {/* OT Hours */}
                    <td style={{ textAlign: 'right', background: '#f0fdf4' }}>
                      <input
                        type="number"
                        step="0.5"
                        className="cell-input"
                        style={{ width: 58, fontWeight: 700, color: '#047857' }}
                        value={r.ot_hours}
                        onChange={(e) =>
                          onUpdateRecord(r.id, { ot_hours: parseFloat(e.target.value) || 0 })
                        }
                      />
                    </td>
                    {/* OT Amount */}
                    <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                      {fmt(r.ot_amount)}
                    </td>

                    {showFullColumns && (
                      <>
                        <td style={{ textAlign: 'right' }}>
                          <input
                            type="number"
                            step="0.5"
                            className="cell-input"
                            style={{ width: 54 }}
                            value={r.night_diff_hours}
                            onChange={(e) =>
                              onUpdateRecord(r.id, {
                                night_diff_hours: parseFloat(e.target.value) || 0,
                              })
                            }
                          />
                        </td>
                        <td className="mono" style={{ textAlign: 'right' }}>
                          {fmt(r.night_diff_amount)}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <input
                            type="number"
                            step="0.5"
                            className="cell-input"
                            style={{ width: 54 }}
                            value={r.rest_day_days}
                            onChange={(e) =>
                              onUpdateRecord(r.id, {
                                rest_day_days: parseFloat(e.target.value) || 0,
                              })
                            }
                          />
                        </td>
                        <td className="mono" style={{ textAlign: 'right' }}>
                          {fmt(r.rest_day_amount)}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <input
                            type="number"
                            step="0.5"
                            className="cell-input"
                            style={{ width: 54 }}
                            value={r.rest_day_ot_hours}
                            onChange={(e) =>
                              onUpdateRecord(r.id, {
                                rest_day_ot_hours: parseFloat(e.target.value) || 0,
                              })
                            }
                          />
                        </td>
                        <td className="mono" style={{ textAlign: 'right' }}>
                          {fmt(r.rest_day_ot_amount)}
                        </td>
                      </>
                    )}

                    {/* Regular Holiday Hours (Always visible, Double Pay; locked if no Regular Holiday in Calendar) */}
                    <td style={{ textAlign: 'right', background: hasRegHolidayInPeriod ? '#f5f3ff' : '#f8fafc' }}>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        disabled={!hasRegHolidayInPeriod}
                        className="cell-input"
                        style={{
                          width: 56,
                          fontWeight: 700,
                          color: hasRegHolidayInPeriod ? '#6d28d9' : '#94a3b8',
                          background: hasRegHolidayInPeriod ? undefined : '#f1f5f9',
                          cursor: hasRegHolidayInPeriod ? 'text' : 'not-allowed',
                        }}
                        title={
                          hasRegHolidayInPeriod
                            ? 'Regular Holiday Hours Worked (8 hrs = 1 day, Double Pay)'
                            : 'Locked: Walang Regular Holiday na naka-set sa Calendar para sa cutoff na ito'
                        }
                        value={round2((parseFloat(r.reg_holiday_days) || 0) * 8)}
                        onChange={(e) => {
                          const hrs = parseFloat(e.target.value) || 0;
                          onUpdateRecord(r.id, {
                            reg_holiday_days: round3(hrs / 8),
                          });
                        }}
                      />
                    </td>
                    <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                      {fmt(r.reg_holiday_amount)}
                    </td>
                    {showFullColumns && (
                      <>
                        <td style={{ textAlign: 'right', background: hasRegHolidayInPeriod ? undefined : '#f8fafc' }}>
                          <input
                            type="number"
                            step="0.5"
                            disabled={!hasRegHolidayInPeriod}
                            className="cell-input"
                            style={{
                              width: 54,
                              color: hasRegHolidayInPeriod ? undefined : '#94a3b8',
                              background: hasRegHolidayInPeriod ? undefined : '#f1f5f9',
                              cursor: hasRegHolidayInPeriod ? 'text' : 'not-allowed',
                            }}
                            title={
                              hasRegHolidayInPeriod
                                ? 'Regular Holiday OT Hours'
                                : 'Locked: Walang Regular Holiday na naka-set sa Calendar para sa cutoff na ito'
                            }
                            value={r.reg_holiday_ot_hours}
                            onChange={(e) =>
                              onUpdateRecord(r.id, {
                                reg_holiday_ot_hours: parseFloat(e.target.value) || 0,
                              })
                            }
                          />
                        </td>
                        <td className="mono" style={{ textAlign: 'right' }}>
                          {fmt(r.reg_holiday_ot_amount)}
                        </td>
                      </>
                    )}

                    {/* Special Non-Working Holiday Hours (Always visible, +30%; locked if no Special Holiday in Calendar) */}
                    <td style={{ textAlign: 'right', background: hasSpecHolidayInPeriod ? '#f5f3ff' : '#f8fafc' }}>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        disabled={!hasSpecHolidayInPeriod}
                        className="cell-input"
                        style={{
                          width: 56,
                          fontWeight: 700,
                          color: hasSpecHolidayInPeriod ? '#6d28d9' : '#94a3b8',
                          background: hasSpecHolidayInPeriod ? undefined : '#f1f5f9',
                          cursor: hasSpecHolidayInPeriod ? 'text' : 'not-allowed',
                        }}
                        title={
                          hasSpecHolidayInPeriod
                            ? 'Special Non-Working Holiday Hours Worked (8 hrs = 1 day, +30%)'
                            : 'Locked: Walang Special Non-Working Holiday na naka-set sa Calendar para sa cutoff na ito'
                        }
                        value={round2((parseFloat(r.spec_holiday_days) || 0) * 8)}
                        onChange={(e) => {
                          const hrs = parseFloat(e.target.value) || 0;
                          onUpdateRecord(r.id, {
                            spec_holiday_days: round3(hrs / 8),
                          });
                        }}
                      />
                    </td>
                    <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                      {fmt(r.spec_holiday_amount)}
                    </td>
                    {showFullColumns && (
                      <>
                        <td style={{ textAlign: 'right', background: hasSpecHolidayInPeriod ? undefined : '#f8fafc' }}>
                          <input
                            type="number"
                            step="0.5"
                            disabled={!hasSpecHolidayInPeriod}
                            className="cell-input"
                            style={{
                              width: 54,
                              color: hasSpecHolidayInPeriod ? undefined : '#94a3b8',
                              background: hasSpecHolidayInPeriod ? undefined : '#f1f5f9',
                              cursor: hasSpecHolidayInPeriod ? 'text' : 'not-allowed',
                            }}
                            title={
                              hasSpecHolidayInPeriod
                                ? 'Special Non-Working Holiday OT Hours'
                                : 'Locked: Walang Special Non-Working Holiday na naka-set sa Calendar para sa cutoff na ito'
                            }
                            value={r.spec_holiday_ot_hours}
                            onChange={(e) =>
                              onUpdateRecord(r.id, {
                                spec_holiday_ot_hours: parseFloat(e.target.value) || 0,
                              })
                            }
                          />
                        </td>
                        <td className="mono" style={{ textAlign: 'right' }}>
                          {fmt(r.spec_holiday_ot_amount)}
                        </td>
                      </>
                    )}
                    <td className="mono" style={{ textAlign: 'center', color: (r.leave_hours || 0) > 0 ? '#0f766e' : '#94a3b8', fontWeight: (r.leave_hours || 0) > 0 ? 700 : 400 }}>
                      {r.leave_hours || 0}
                    </td>
                    <td className="mono" style={{ textAlign: 'right', fontWeight: 600, color: (r.leave_pay || 0) > 0 ? '#0f766e' : undefined }}>
                      {fmt(r.leave_pay)}
                    </td>

                    {/* SSS Rate */}
                    <td style={{ textAlign: 'right' }}>
                      <input
                        type="number"
                        step="0.01"
                        className="cell-input"
                        style={{ width: 56 }}
                        value={r.sss_rate}
                        onChange={(e) =>
                          onUpdateRecord(r.id, { sss_rate: parseFloat(e.target.value) || 0 })
                        }
                      />
                    </td>

                    {/* GCash Charge */}
                    <td style={{ textAlign: 'right' }}>
                      <input
                        type="number"
                        step="1"
                        className="cell-input"
                        style={{ width: 54 }}
                        value={r.gcash_charge}
                        onChange={(e) =>
                          onUpdateRecord(r.id, { gcash_charge: parseFloat(e.target.value) || 0 })
                        }
                      />
                    </td>

                    {/* GROSS PAY */}
                    <td
                      className="mono"
                      style={{
                        textAlign: 'right',
                        fontWeight: 800,
                        background: '#e0f2fe',
                        color: '#0369a1',
                      }}
                    >
                      {fmt(r.gross_pay)}
                    </td>

                    {/* Office Vale Total, Deduction, Balance */}
                    <td style={{ textAlign: 'right' }}>
                      <input
                        type="number"
                        step="100"
                        className="cell-input"
                        value={r.total_office_vale}
                        onChange={(e) =>
                          onUpdateRecord(r.id, {
                            total_office_vale: parseFloat(e.target.value) || 0,
                          })
                        }
                      />
                    </td>
                    <td style={{ textAlign: 'right', background: '#fff1f2' }}>
                      <input
                        type="number"
                        step="100"
                        className="cell-input"
                        style={{ color: '#be123c', fontWeight: 600 }}
                        value={r.office_vale_deduction}
                        onChange={(e) =>
                          onUpdateRecord(r.id, {
                            office_vale_deduction: parseFloat(e.target.value) || 0,
                          })
                        }
                      />
                    </td>
                    <td
                      className="mono"
                      style={{
                        textAlign: 'right',
                        color: r.office_vale_balance > 0 ? '#b45309' : '#64748b',
                        fontWeight: r.office_vale_balance > 0 ? 700 : 400,
                      }}
                    >
                      {fmt(r.office_vale_balance)}
                    </td>

                    {/* SSS Contribution */}
                    <td style={{ textAlign: 'right' }}>
                      <input
                        type="number"
                        step="1"
                        className="cell-input"
                        style={{ width: 64 }}
                        value={r.sss_contribution}
                        onChange={(e) =>
                          onUpdateRecord(r.id, {
                            sss_contribution: parseFloat(e.target.value) || 0,
                          })
                        }
                      />
                    </td>

                    {showFullColumns && (
                      <>
                        <td style={{ textAlign: 'right' }}>
                          <input
                            type="number"
                            className="cell-input"
                            style={{ width: 64 }}
                            value={r.sss_salary_loan}
                            onChange={(e) =>
                              onUpdateRecord(r.id, {
                                sss_salary_loan: parseFloat(e.target.value) || 0,
                              })
                            }
                          />
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <input
                            type="number"
                            className="cell-input"
                            style={{ width: 64 }}
                            value={r.sss_calamity_loan}
                            onChange={(e) =>
                              onUpdateRecord(r.id, {
                                sss_calamity_loan: parseFloat(e.target.value) || 0,
                              })
                            }
                          />
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <input
                            type="number"
                            className="cell-input"
                            style={{ width: 64 }}
                            value={r.sss_emergency_loan}
                            onChange={(e) =>
                              onUpdateRecord(r.id, {
                                sss_emergency_loan: parseFloat(e.target.value) || 0,
                              })
                            }
                          />
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <input
                            type="number"
                            className="cell-input"
                            style={{ width: 64 }}
                            value={r.sss_restructured}
                            onChange={(e) =>
                              onUpdateRecord(r.id, {
                                sss_restructured: parseFloat(e.target.value) || 0,
                              })
                            }
                          />
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <input
                            type="number"
                            className="cell-input"
                            style={{ width: 64 }}
                            value={r.sss_condonation}
                            onChange={(e) =>
                              onUpdateRecord(r.id, {
                                sss_condonation: parseFloat(e.target.value) || 0,
                              })
                            }
                          />
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <input
                            type="number"
                            className="cell-input"
                            style={{ width: 64 }}
                            value={r.hdmf_contribution}
                            onChange={(e) =>
                              onUpdateRecord(r.id, {
                                hdmf_contribution: parseFloat(e.target.value) || 0,
                              })
                            }
                          />
                        </td>
                      </>
                    )}

                    {/* HDMF MPL */}
                    <td style={{ textAlign: 'right' }}>
                      <input
                        type="number"
                        className="cell-input"
                        style={{ width: 64 }}
                        value={r.hdmf_mpl}
                        onChange={(e) =>
                          onUpdateRecord(r.id, { hdmf_mpl: parseFloat(e.target.value) || 0 })
                        }
                      />
                    </td>

                    {showFullColumns && (
                      <td style={{ textAlign: 'right' }}>
                        <input
                          type="number"
                          className="cell-input"
                          style={{ width: 64 }}
                          value={r.hdmf_cl}
                          onChange={(e) =>
                            onUpdateRecord(r.id, { hdmf_cl: parseFloat(e.target.value) || 0 })
                          }
                        />
                      </td>
                    )}

                    {/* PHIC Contribution */}
                    <td style={{ textAlign: 'right' }}>
                      <input
                        type="number"
                        className="cell-input"
                        style={{ width: 64 }}
                        value={r.phic_contribution}
                        onChange={(e) =>
                          onUpdateRecord(r.id, {
                            phic_contribution: parseFloat(e.target.value) || 0,
                          })
                        }
                      />
                    </td>

                    {showFullColumns && (
                      <td style={{ textAlign: 'right' }}>
                        <input
                          type="number"
                          className="cell-input"
                          style={{ width: 64 }}
                          value={r.abuloy}
                          onChange={(e) =>
                            onUpdateRecord(r.id, { abuloy: parseFloat(e.target.value) || 0 })
                          }
                        />
                      </td>
                    )}

                    {/* Site Vale, Corpo, Others */}
                    <td style={{ textAlign: 'right' }}>
                      <input
                        type="number"
                        className="cell-input"
                        style={{ width: 68 }}
                        value={r.site_vale}
                        onChange={(e) =>
                          onUpdateRecord(r.id, { site_vale: parseFloat(e.target.value) || 0 })
                        }
                      />
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <input
                        type="number"
                        className="cell-input"
                        style={{ width: 64 }}
                        value={r.corpo}
                        onChange={(e) =>
                          onUpdateRecord(r.id, { corpo: parseFloat(e.target.value) || 0 })
                        }
                      />
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <input
                        type="number"
                        className="cell-input"
                        style={{ width: 64 }}
                        value={r.others}
                        onChange={(e) =>
                          onUpdateRecord(r.id, { others: parseFloat(e.target.value) || 0 })
                        }
                      />
                    </td>

                    {/* NET PAY */}
                    <td
                      className="mono"
                      style={{
                        textAlign: 'right',
                        fontWeight: 800,
                        background: '#dcfce7',
                        color: '#15803d',
                        fontSize: 13,
                      }}
                    >
                      {fmt(r.net_pay)}
                    </td>

                    {/* Signature */}
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(r.is_signed)}
                        onChange={(e) => onUpdateRecord(r.id, { is_signed: e.target.checked })}
                      />
                    </td>

                    {/* Remarks */}
                    <td>
                      <input
                        type="text"
                        className="cell-input"
                        style={{ width: 140, textAlign: 'left', fontFamily: 'inherit' }}
                        placeholder="Add note..."
                        value={r.remarks || ''}
                        onChange={(e) => onUpdateRecord(r.id, { remarks: e.target.value })}
                      />
                    </td>

                    {/* Actions */}
                    <td className="no-print" style={{ textAlign: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <button
                          className="btn btn-outline btn-sm"
                          title="Full Details / Loans / Holidays"
                          onClick={() => setEditingRecord(r)}
                        >
                          <Edit3 size={12} />
                        </button>
                        <button
                          className="btn btn-outline btn-sm"
                          title="View Payslip"
                          onClick={() => onOpenPayslipForRecord(r)}
                        >
                          Payslip
                        </button>
                        <button
                          className="btn btn-danger-ghost btn-sm"
                          title="Remove from Payroll"
                          onClick={() => onDeleteRecord(r.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>

            {rows.length > 0 && (
              <tfoot>
                <tr>
                  <td className="mono" style={{ textAlign: 'center' }}>
                    {activeHeadcount}
                  </td>
                  <td>TOTAL (DAYS IN MAN-HRS = DAYS × 8):</td>
                  <td></td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(totalDaysManHours)}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('regular_amount'))}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('ot_hours'))}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('ot_amount'))}
                  </td>
                  {showFullColumns && (
                    <>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmt(sum('night_diff_hours'))}
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmt(sum('night_diff_amount'))}
                      </td>
                      <td colSpan={4}></td>
                    </>
                  )}
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('reg_holiday_days') * 8)}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('reg_holiday_amount'))}
                  </td>
                  {showFullColumns && (
                    <>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmt(sum('reg_holiday_ot_hours'))}
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmt(sum('reg_holiday_ot_amount'))}
                      </td>
                    </>
                  )}
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('spec_holiday_days') * 8)}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('spec_holiday_amount'))}
                  </td>
                  {showFullColumns && (
                    <>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmt(sum('spec_holiday_ot_hours'))}
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmt(sum('spec_holiday_ot_amount'))}
                      </td>
                    </>
                  )}
                  <td className="mono" style={{ textAlign: 'center' }}>
                    {fmt(sum('leave_hours'))}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('leave_pay'))}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('sss_rate'))}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('gcash_charge'))}
                  </td>
                  <td className="mono" style={{ textAlign: 'right', color: '#0369a1' }}>
                    ₱{fmt(sum('gross_pay'))}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('total_office_vale'))}
                  </td>
                  <td className="mono" style={{ textAlign: 'right', color: '#be123c' }}>
                    {fmt(sum('office_vale_deduction'))}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('office_vale_balance'))}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('sss_contribution'))}
                  </td>
                  {showFullColumns && (
                    <>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmt(sum('sss_salary_loan'))}
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmt(sum('sss_calamity_loan'))}
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmt(sum('sss_emergency_loan'))}
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmt(sum('sss_restructured'))}
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmt(sum('sss_condonation'))}
                      </td>
                      <td className="mono" style={{ textAlign: 'right' }}>
                        {fmt(sum('hdmf_contribution'))}
                      </td>
                    </>
                  )}
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('hdmf_mpl'))}
                  </td>
                  {showFullColumns && (
                    <td className="mono" style={{ textAlign: 'right' }}>
                      {fmt(sum('hdmf_cl'))}
                    </td>
                  )}
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('phic_contribution'))}
                  </td>
                  {showFullColumns && (
                    <td className="mono" style={{ textAlign: 'right' }}>
                      {fmt(sum('abuloy'))}
                    </td>
                  )}
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('site_vale'))}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('corpo'))}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>
                    {fmt(sum('others'))}
                  </td>
                  <td className="mono" style={{ textAlign: 'right', color: '#15803d' }}>
                    ₱{fmt(sum('net_pay'))}
                  </td>
                  <td colSpan={3}>
                    Total Deductions: <span className="mono">₱{fmt(sum('total_deductions'))}</span>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        <PaginationBar
          totalItems={rows.length}
          currentPage={safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(sz) => setPageSize(sz)}
          pageSizeOptions={[10, 20, 50, 100]}
          itemLabel="workers"
        />
      </div>
    );
  };

  return (
    <div>
      {/* Controls Bar */}
      <div
        className="card no-print"
        style={{
          padding: '10px 14px',
          marginBottom: 16,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <select
            className="select"
            style={{ fontWeight: 700, minWidth: 210 }}
            value={selectedSiteId}
            onChange={(e) =>
              onSelectSiteId(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
            }
          >
            <option value="ALL">ALL SITES ({records.length})</option>
            {sites.map((s) => {
              const count = records.filter((r) => Number(r.site_id) === Number(s.id)).length;
              return (
                <option key={s.id} value={s.id}>
                  {s.code} {s.name} ({count})
                </option>
              );
            })}
          </select>

          <div style={{ position: 'relative' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: 10, top: 10, color: '#64748b' }}
            />
            <input
              type="text"
              className="input"
              style={{ paddingLeft: 30, width: 195 }}
              placeholder="Search worker or note..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 3, background: '#f1f5f9', padding: 3, borderRadius: 8 }}>
            {['ALL', 'GCASH', 'CASH'].map((m) => (
              <button
                key={m}
                className="btn btn-sm"
                style={{
                  padding: '5px 10px',
                  background: paymentFilter === m ? '#0f172a' : 'transparent',
                  color: paymentFilter === m ? '#fff' : '#475569',
                }}
                onClick={() => setPaymentFilter(m)}
              >
                {m === 'ALL' ? 'All' : m === 'GCASH' ? 'GCash' : 'Cash'}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            className={`btn btn-sm ${showFullColumns ? 'btn-primary' : 'btn-outline'}`}
            style={{ width: 34, height: 34, padding: 0, justifyContent: 'center' }}
            onClick={() => setShowFullColumns(!showFullColumns)}
            title={
              showFullColumns
                ? 'Hide Extra Columns (Night Diff, Rest Day, Holiday OT & Loans)'
                : 'Show Full Columns (Night Diff, Rest Day, Holiday OT & Loans)'
            }
            aria-label="Toggle Full Columns"
          >
            <SlidersHorizontal size={15} />
          </button>
          {onApplyPeriodHolidays && (
            <button
              className="btn btn-emerald btn-sm"
              style={{ width: 34, height: 34, padding: 0, justifyContent: 'center' }}
              onClick={onApplyPeriodHolidays}
              title="Auto-Apply Period Holidays"
              aria-label="Auto-Apply Period Holidays"
            >
              <Sparkles size={15} />
            </button>
          )}
          <button
            className="btn btn-outline btn-sm"
            style={{ width: 34, height: 34, padding: 0, justifyContent: 'center' }}
            onClick={handleExportCsv}
            title="Export CSV"
            aria-label="Export CSV"
          >
            <Download size={15} />
          </button>
          <button
            className="btn btn-outline btn-sm"
            style={{ width: 34, height: 34, padding: 0, justifyContent: 'center' }}
            onClick={() => window.print()}
            title="Print Sheet"
            aria-label="Print Sheet"
          >
            <Printer size={15} />
          </button>
          <button
            className="btn btn-primary btn-sm"
            style={{ width: 34, height: 34, padding: 0, justifyContent: 'center' }}
            onClick={() => setShowAddModal(true)}
            title="Add Worker to Payroll"
            aria-label="Add Worker to Payroll"
          >
            <Plus size={16} />
          </button>
        </div>
      </div>

      {/* Period Holidays Alert Banner */}
      {(() => {
        const start = activePeriod?.start_date || '2026-10-30';
        const end = activePeriod?.end_date || '2026-11-05';
        const inPeriod = (holidays || []).filter((h) => h.date >= start && h.date <= end);
        if (inPeriod.length === 0) return null;
        return (
          <div
            className="no-print"
            style={{
              background: '#fffbeb',
              border: '1px solid #fcd34d',
              borderRadius: 10,
              padding: '10px 16px',
              marginBottom: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              fontSize: 12.5,
              color: '#92400e',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Calendar size={16} color="#d97706" />
              <strong>Holidays inside this period ({activePeriod?.period_covered}):</strong>
              {inPeriod.map((h) => (
                <span key={h.id} className="badge badge-amber">
                  {h.date}: {h.name} (
                  {h.holiday_type === 'REGULAR'
                    ? 'Double Pay'
                    : h.holiday_type === 'SPECIAL'
                    ? '+30%'
                    : 'Paid 100%'}
                  )
                </span>
              ))}
            </div>
            {onApplyPeriodHolidays && (
              <button className="btn btn-sm btn-emerald" onClick={onApplyPeriodHolidays}>
                <Sparkles size={13} /> Sync to All Workers
              </button>
            )}
          </div>
        );
      })()}

      {/* Render GCash and Cash Tables just like the Excel Workbook */}
      {(paymentFilter === 'ALL' || paymentFilter === 'GCASH') &&
        renderSectionTable('WEEKLY PAYROLL REPORT (GCASH)', 'GCASH', gcashRecords, gcashPage, setGcashPage)}

      {(paymentFilter === 'ALL' || paymentFilter === 'CASH') &&
        renderSectionTable('WEEKLY PAYROLL REPORT (CASH)', 'CASH', cashRecords, cashPage, setCashPage)}

      {/* Modal: Add Worker to Site Payroll */}
      {showAddModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <div style={{ fontWeight: 800, fontSize: 16 }}>
                Add Worker Entry to Payroll ({currentSite?.full_title || 'Selected Site'})
              </div>
              <button className="btn btn-outline btn-sm" onClick={() => setShowAddModal(false)}>
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleSubmitNewRow}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Select Employee (Rate & Benefits Auto-Loaded)</label>
                    <select
                      className="select"
                      required
                      value={newRow.employee_id}
                      onChange={(e) => handleEmployeeSelectForNewRow(e.target.value)}
                    >
                      <option value="">-- Choose Employee --</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.full_name} ({emp.role} • ₱{emp.daily_rate}/day • {emp.payment_method})
                        </option>
                      ))}
                    </select>
                  </div>

                  {newRow.employee_id && (
                    <div
                      style={{
                        gridColumn: '1 / -1',
                        background: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        borderRadius: 8,
                        padding: '10px 14px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 10,
                        fontSize: 12.5,
                      }}
                    >
                      <div>
                        <span style={{ color: '#64748b' }}>Daily Rate: </span>
                        <strong className="mono" style={{ color: '#0f172a' }}>
                          ₱{fmt(newRow.daily_rate)}/day
                        </strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>Mode: </span>
                        <strong>{newRow.payment_method}</strong>
                        {newRow.gcash_charge > 0 && ` (+₱${newRow.gcash_charge} fee)`}
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>Auto Benefits: </span>
                        <strong>
                          PHIC ₱{newRow.phic_contribution} • SSS ₱{newRow.sss_contribution}
                        </strong>
                      </div>
                    </div>
                  )}

                  <div className="form-group">
                    <label className="form-label" style={{ color: '#1d4ed8' }}>
                      No. of Days Worked *
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      className="input"
                      style={{ fontWeight: 700, borderColor: '#2563eb' }}
                      value={newRow.days_worked}
                      onChange={(e) => setNewRow({ ...newRow, days_worked: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Overtime Hours (OT)</label>
                    <input
                      type="number"
                      step="0.5"
                      className="input"
                      value={newRow.ot_hours}
                      onChange={(e) => setNewRow({ ...newRow, ot_hours: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Site Vale (Optional ₱)</label>
                    <input
                      type="number"
                      step="1"
                      className="input"
                      value={newRow.site_vale}
                      onChange={(e) => setNewRow({ ...newRow, site_vale: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Corpo Deduction (Optional ₱)</label>
                    <input
                      type="number"
                      step="1"
                      className="input"
                      value={newRow.corpo}
                      onChange={(e) => setNewRow({ ...newRow, corpo: e.target.value })}
                    />
                  </div>

                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Remarks / Notes (Optional)</label>
                    <input
                      type="text"
                      className="input"
                      placeholder="e.g. svale & corpo c/o SIR DENMARK"
                      value={newRow.remarks}
                      onChange={(e) => setNewRow({ ...newRow, remarks: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  <CheckCircle2 size={15} /> Add to Site Payroll
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Full 38-Column Record Editor */}
      {editingRecord && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 820 }}>
            <div className="modal-header">
              <div>
                <div style={{ fontWeight: 800, fontSize: 16 }}>
                  Full Payroll Breakdown — {editingRecord.employee_name}
                </div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  {editingRecord.site_name} • {editingRecord.payment_method}
                </div>
              </div>
              <button className="btn btn-outline btn-sm" onClick={() => setEditingRecord(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              <div style={{ fontWeight: 700, marginBottom: 10, color: '#1d4ed8' }}>
                1. Earnings, Overtime, Rest Day & Holidays
              </div>
              <div className="form-grid" style={{ marginBottom: 18 }}>
                {[
                  ['daily_rate', 'Daily Rate (₱)'],
                  ['days_worked', 'Regular Days'],
                  ['ot_hours', 'Overtime Hours'],
                  ['night_diff_hours', 'Night Diff (Hrs)'],
                  ['rest_day_days', 'Rest Day (Days)'],
                  ['rest_day_ot_hours', 'Rest Day OT (Hrs)'],
                  ['reg_holiday_days', 'Regular Holiday (Days)'],
                  ['reg_holiday_ot_hours', 'Reg Holiday OT (Hrs)'],
                  ['spec_holiday_days', 'Special Holiday (Days)'],
                  ['spec_holiday_ot_hours', 'Spec Holiday OT (Hrs)'],
                  ['sss_rate', 'SSS Rate Allowance (₱)'],
                  ['gcash_charge', 'GCash Charge (₱)'],
                ].map(([key, label]) => {
                  const isLockedHoliday =
                    ((key === 'reg_holiday_days' || key === 'reg_holiday_ot_hours') && !hasRegHolidayInPeriod) ||
                    ((key === 'spec_holiday_days' || key === 'spec_holiday_ot_hours') && !hasSpecHolidayInPeriod);
                  return (
                  <div className="form-group" key={key}>
                    <label className="form-label">{label}</label>
                    <input
                      type="number"
                      step="0.5"
                      disabled={isLockedHoliday}
                      className="input"
                      style={isLockedHoliday ? { background: '#f1f5f9', color: '#94a3b8', cursor: 'not-allowed' } : undefined}
                      title={isLockedHoliday ? 'Locked: Walang matching holiday sa Calendar para sa cutoff na ito' : undefined}
                      value={editingRecord[key]}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setEditingRecord({ ...editingRecord, [key]: val });
                        onUpdateRecord(editingRecord.id, { [key]: val });
                      }}
                    />
                  </div>
                  );
                })}
              </div>

              <div style={{ fontWeight: 700, marginBottom: 10, color: '#be123c' }}>
                2. Office Vale, SSS / HDMF / PHIC Benefits & Loans, Site Deductions
              </div>
              <div className="form-grid">
                {[
                  ['total_office_vale', 'Total Office Vale (₱)'],
                  ['office_vale_deduction', 'Office Vale Deduction (₱)'],
                  ['sss_contribution', 'SSS Contribution (₱)'],
                  ['sss_salary_loan', 'SSS Salary Loan (₱)'],
                  ['sss_calamity_loan', 'SSS Calamity Loan (₱)'],
                  ['sss_emergency_loan', 'SSS Emergency Loan (₱)'],
                  ['sss_restructured', 'SSS Restructured (₱)'],
                  ['sss_condonation', 'SSS Condonation (4) (₱)'],
                  ['hdmf_contribution', 'HDMF Contribution (₱)'],
                  ['hdmf_mpl', 'HDMF MPL Loan (₱)'],
                  ['hdmf_cl', 'HDMF Calamity Loan (₱)'],
                  ['phic_contribution', 'PHIC Contribution (₱)'],
                  ['abuloy', 'Abuloy (₱)'],
                  ['site_vale', 'Site Vale (₱)'],
                  ['corpo', 'Corpo (₱)'],
                  ['others', 'Others (₱)'],
                ].map(([key, label]) => (
                  <div className="form-group" key={key}>
                    <label className="form-label">{label}</label>
                    <input
                      type="number"
                      step="1"
                      className="input"
                      value={editingRecord[key]}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setEditingRecord({ ...editingRecord, [key]: val });
                        onUpdateRecord(editingRecord.id, { [key]: val });
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-primary" onClick={() => setEditingRecord(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

