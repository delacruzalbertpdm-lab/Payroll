import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  LayoutDashboard,
  Table2,
  Building2,
  Users,
  ShieldCheck,
  FileText,
  HardHat,
  RefreshCw,
  Calendar,
  ClipboardList,
  Home,
  UserCog,
  CalendarRange,
  CheckCircle2,
  Sparkles,
  X,
  Gift,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  CalendarCheck2,
  ArchiveRestore,
  LogOut,
} from 'lucide-react';

import {
  fetchBootstrapAndPayroll,
  createSiteApi,
  updateSiteApi,
  deleteSiteApi,
  createEmployeeApi,
  updateEmployeeApi,
  deleteEmployeeApi,
  updateBenefitsConfigApi,
  createRecordApi,
  updateRecordApi,
  deleteRecordApi,
  upsertHolidayApi,
  deleteHolidayApi,
  applyPeriodHolidaysApi,
  createPeriodApi,
  updatePeriodApi,
  deletePeriodApi,
  loginApi,
  checkAuthApi,
  logoutApi,
} from './services/api';
import {
  computeFinanceSummary,
  INITIAL_BENEFIT_CONFIG,
  INITIAL_HOLIDAYS,
} from './data/initialPayrollData';

import FinanceSummaryView from './components/FinanceSummaryView';
import PayrollSheetView from './components/PayrollSheetView';
import SitesModule from './components/SitesModule';
import EmployeesModule from './components/EmployeesModule';
import BenefitsModule from './components/BenefitsModule';
import PayslipsModule from './components/PayslipsModule';
import HolidayCalendarModule from './components/HolidayCalendarModule';
import AuditLogModule from './components/AuditLogModule';
import StaffAccountsModule from './components/StaffAccountsModule';
import PayrollBatchesModule from './components/PayrollBatchesModule';
import ThirteenthMonthModule from './components/ThirteenthMonthModule';
import LeaveModule from './components/LeaveModule';
import BackupRestoreModule from './components/BackupRestoreModule';
import ConfirmModal from './components/ConfirmModal';
import DashboardView from './components/DashboardView';
import Login from './components/Login';
import './auth.css';

export default function App() {
  const [activeTab, setActiveTab] = useState(
    () => localStorage.getItem('buildcore_active_tab') || 'dashboard'
  );
  const [sites, setSites] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState(() => {
    const saved = localStorage.getItem('buildcore_selected_period_id');
    return saved ? Number(saved) : null;
  });
  const [records, setRecords] = useState([]);
  const [holidays, setHolidays] = useState(INITIAL_HOLIDAYS);
  const [benefitConfig, setBenefitConfig] = useState(INITIAL_BENEFIT_CONFIG);
  const [selectedSiteId, setSelectedSiteId] = useState(
    () => Number(localStorage.getItem('buildcore_selected_site_id')) || 1
  );
  const [focusedPayslipRecordId, setFocusedPayslipRecordId] = useState(null);
  const [backendConnected, setBackendConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState('');
  const [userRole, setUserRole] = useState('HR_STAFF');
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [logoutReason, setLogoutReason] = useState('');
  const lastActivityRef = useRef(Date.now());
  const [holidayToast, setHolidayToast] = useState(null);
  const [confirmState, setConfirmState] = useState(null);

  const askConfirm = (config) => setConfirmState(config);
  const closeConfirm = () => setConfirmState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem('buildcore_sidebar_collapsed') === 'true'
  );
  const [openNavGroups, setOpenNavGroups] = useState({
    operations: true,
    admin: true,
    hr: false,
    sites: false,
  });

  useEffect(() => {
    localStorage.setItem('buildcore_active_tab', activeTab);
  }, [activeTab]);

  useEffect(() => {
    if (selectedSiteId) {
      localStorage.setItem('buildcore_selected_site_id', String(selectedSiteId));
    }
  }, [selectedSiteId]);

  useEffect(() => {
    if (selectedPeriodId) {
      localStorage.setItem('buildcore_selected_period_id', String(selectedPeriodId));
    }
  }, [selectedPeriodId]);

  useEffect(() => {
    localStorage.setItem('buildcore_sidebar_collapsed', String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  const toggleNavGroup = (key) =>
    setOpenNavGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  const loadData = async (periodId = selectedPeriodId) => {
    setLoading(true);
    const data = await fetchBootstrapAndPayroll(periodId);
    setSites(data.sites || []);
    setEmployees(data.employees || []);
    setPeriods(data.periods || []);
    setSelectedPeriodId(data.active_period_id || data.periods?.[0]?.id || null);
    setRecords(data.records || []);
    setHolidays(data.holidays || INITIAL_HOLIDAYS);
    setBenefitConfig(data.benefit_config || INITIAL_BENEFIT_CONFIG);
    setBackendConnected(Boolean(data.backendConnected));
    if (data.sites?.length && !selectedSiteId) {
      setSelectedSiteId(data.sites[0].id);
    }
    setLoading(false);
  };

  useEffect(() => {
    const initializeApp = async () => {
      try {
        const auth = await checkAuthApi();
        if (auth.authenticated) {
          setCurrentUser(auth.username || '');
          setUserRole(auth.role || 'HR_STAFF');
          setIsAuthenticated(true);
          await loadData();
        }
      } catch (error) {
        console.error('Authentication check failed:', error);
      } finally {
        setCheckingAuth(false);
      }
    };
    initializeApp();
  }, []);

  const activePeriod =
    periods.find((p) => Number(p.id) === Number(selectedPeriodId)) ||
    periods[0] || {
      id: 1,
      period_covered: 'OCTOBER 30-NOVEMBER 5, 2026',
      start_date: '2026-10-30',
      end_date: '2026-11-05',
      finance_note:
        'NOTE: HINDI NI-DISBURSE, PAPALITAN NI BOSS SAKIN NG CHEQUE ENCASHMENT EVERY LAST WEEK OF THE MONTH',
      prepared_by: 'Finance / Payroll Admin',
    };

  const handleSelectPeriod = async (periodId) => {
    await loadData(Number(periodId));
  };

  const handleCreatePeriod = async (payload) => {
    const res = await createPeriodApi(payload);
    const createdId = res?.period?.id;
    await loadData(createdId);
    setActiveTab('payroll');
  };

  const handleUpdatePeriodStatus = async (periodId, status) => {
    await updatePeriodApi(periodId, { status });
    await loadData(selectedPeriodId);
  };

  const handleDeletePeriod = async (periodId) => {
    await deletePeriodApi(periodId);
    const nextId = Number(selectedPeriodId) === Number(periodId) ? null : selectedPeriodId;
    await loadData(nextId);
  };

  const financeSummary = useMemo(
    () => computeFinanceSummary(sites, records),
    [sites, records]
  );

  // Auth Handlers
  const AUTH_SYNC_KEY = 'gf_fabian_auth_event';

  const forceLocalLogout = (reason = 'You were logged out in another tab.') => {
    setIsAuthenticated(false);
    setCurrentUser('');
    setUserRole('HR_STAFF');
    setLogoutReason(typeof reason === 'string' ? reason : '');
  };

  const handleLogin = async (username, password) => {
    const res = await loginApi(username, password);
    setLogoutReason('');
    setCurrentUser(res.username || username || '');
    setUserRole(res.role || 'HR_STAFF');
    setIsAuthenticated(true);
    localStorage.setItem(AUTH_SYNC_KEY, JSON.stringify({ type: 'LOGIN', ts: Date.now() }));
    await loadData();
  };

  const handleLogout = async (reason = '') => {
    const msg = typeof reason === 'string' ? reason : '';
    try {
      await logoutApi();
    } finally {
      localStorage.setItem(AUTH_SYNC_KEY, JSON.stringify({ type: 'LOGOUT', ts: Date.now(), reason: msg }));
      forceLocalLogout(msg);
    }
  };

  // Cross-tab logout sync & backend session re-verification on focus / module switch
  useEffect(() => {
    const verifySession = async () => {
      if (!isAuthenticated) return;
      try {
        const auth = await checkAuthApi();
        if (!auth?.authenticated) {
          forceLocalLogout('Session ended. Please log in again.');
        }
      } catch {
        // ignore transient network glitches
      }
    };

    const handleStorageSync = (e) => {
      if (e.key !== AUTH_SYNC_KEY || !e.newValue) return;
      try {
        const payload = JSON.parse(e.newValue);
        if (payload.type === 'LOGOUT' && isAuthenticated) {
          forceLocalLogout(payload.reason || 'Logged out from another tab.');
        }
      } catch {
        // ignore
      }
    };

    const handleWindowFocus = () => {
      verifySession();
    };

    window.addEventListener('storage', handleStorageSync);
    window.addEventListener('focus', handleWindowFocus);
    verifySession();

    return () => {
      window.removeEventListener('storage', handleStorageSync);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [isAuthenticated, activeTab]);

  // Auto-logout after 5 minutes of inactivity
  useEffect(() => {
    if (!isAuthenticated) return undefined;

    const INACTIVITY_LIMIT_MS = 5 * 60 * 1000;
    let timerId = null;

    const triggerAutoLogout = () => {
      handleLogout('Automatically logged out after 5 minutes of inactivity.');
    };

    const scheduleTimer = () => {
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(triggerAutoLogout, INACTIVITY_LIMIT_MS);
    };

    const recordActivity = () => {
      const now = Date.now();
      if (now - lastActivityRef.current > 1000) {
        lastActivityRef.current = now;
        scheduleTimer();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (Date.now() - lastActivityRef.current >= INACTIVITY_LIMIT_MS) {
          triggerAutoLogout();
        } else {
          scheduleTimer();
        }
      }
    };

    lastActivityRef.current = Date.now();
    scheduleTimer();

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((evt) => window.addEventListener(evt, recordActivity, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (timerId) clearTimeout(timerId);
      events.forEach((evt) => window.removeEventListener(evt, recordActivity));
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isAuthenticated]);

  // Payroll / Site / Employee Handlers
  const handleCreateSite = async (payload) => {
    const created = await createSiteApi(payload);
    setSites((prev) => [...prev, created]);
  };

  const handleUpdateSite = async (siteId, payload) => {
    const updated = await updateSiteApi(siteId, payload);
    setSites((prev) => prev.map((s) => (Number(s.id) === Number(siteId) ? updated : s)));
  };

  const handleDeleteSite = (siteId) => {
    const site = sites.find((s) => Number(s.id) === Number(siteId));
    askConfirm({
      title: 'Delete Site',
      message: `Delete "${site ? `${site.code} ${site.name}` : 'this site'}"?`,
      variant: 'danger',
      onConfirm: async () => {
        closeConfirm();
        await deleteSiteApi(siteId);
        setSites((prev) => prev.filter((s) => Number(s.id) !== Number(siteId)));
        setRecords((prev) => prev.filter((r) => Number(r.site_id) !== Number(siteId)));
      },
    });
  };

  const handleCreateEmployee = async (payload) => {
    const { employee, createdRecord } = await createEmployeeApi(payload);
    setEmployees((prev) => [...prev, employee]);
    if (createdRecord) {
      setRecords((prev) => [...prev, createdRecord]);
    }
  };

  const handleUpdateEmployee = async (empId, payload) => {
    const res = await updateEmployeeApi(empId, payload);
    const updated = res.employee || res;
    setEmployees((prev) => prev.map((e) => (Number(e.id) === Number(empId) ? updated : e)));
    if (res.records) {
      setRecords(res.records);
    }
  };

  const handleDeleteEmployee = (empId) => {
    const emp = employees.find((e) => Number(e.id) === Number(empId));
    askConfirm({
      title: 'Delete Employee',
      message: `Remove "${emp?.full_name || 'this employee'}"?`,
      variant: 'danger',
      onConfirm: async () => {
        closeConfirm();
        await deleteEmployeeApi(empId);
        setEmployees((prev) => prev.filter((e) => Number(e.id) !== Number(empId)));
        setRecords((prev) => prev.filter((r) => Number(r.employee_id) !== Number(empId)));
      },
    });
  };

  const handleSaveBenefitsConfig = async (payload) => {
    const res = await updateBenefitsConfigApi(payload);
    setBenefitConfig(res.benefit_config);
    setRecords(res.records);
  };

  const handleCreateRecord = async (payload) => {
    const rec = await createRecordApi(payload);
    setRecords((prev) => [...prev, rec]);
  };

  const handleUpdateRecord = async (recordId, patch) => {
    const updated = await updateRecordApi(recordId, patch);
    if (updated) {
      setRecords((prev) =>
        prev.map((r) => (Number(r.id) === Number(recordId) ? updated : r))
      );
    }
  };

  const handleDeleteRecord = (recordId) => {
    const rec = records.find((r) => Number(r.id) === Number(recordId));
    askConfirm({
      title: 'Remove Entry',
      message: `Remove "${rec?.employee_name || 'this worker'}" from this payroll sheet?`,
      variant: 'danger',
      onConfirm: async () => {
        closeConfirm();
        await deleteRecordApi(recordId);
        setRecords((prev) => prev.filter((r) => Number(r.id) !== Number(recordId)));
      },
    });
  };

  const handleRefreshData = async () => {
    await loadData(selectedPeriodId);
  };

  const handleJumpToSite = (siteId) => {
    setSelectedSiteId(siteId);
    setActiveTab('payroll');
  };

  const handleOpenPayslipForRecord = (rec) => {
    setFocusedPayslipRecordId(rec.id);
    setActiveTab('payslips');
  };

  const handleUpsertHoliday = async (payload) => {
    const nextHolidays = await upsertHolidayApi(payload);
    setHolidays(nextHolidays);
  };

  const handleDeleteHoliday = (holidayId) => {
    const hol = holidays.find((h) => Number(h.id) === Number(holidayId));
    askConfirm({
      title: 'Delete Holiday',
      message: `Delete "${hol ? hol.name : 'this holiday'}"?`,
      variant: 'danger',
      onConfirm: async () => {
        closeConfirm();
        const nextHolidays = await deleteHolidayApi(holidayId);
        setHolidays(nextHolidays);
      },
    });
  };

  const handleApplyPeriodHolidays = async () => {
    setHolidayToast({
      status: 'applying',
      title: 'Applying Calendar Holidays to Payroll...',
      detail: `Syncing Regular (+100%) & Special (+30%) holidays for ${activePeriod.period_covered}`,
    });
    try {
      const [res] = await Promise.all([
        applyPeriodHolidaysApi(activePeriod.id),
        new Promise((resolve) => setTimeout(resolve, 450)),
      ]);
      if (res?.records) {
        setRecords(res.records);
      }
      const totalApplied = res?.applied_holidays || 0;
      setHolidayToast({
        status: 'done',
        title:
          totalApplied > 0
            ? `Applied ${totalApplied} Holiday(s) to Payroll!`
            : 'Holiday Sync Complete',
        detail:
          totalApplied > 0
            ? `${activePeriod.period_covered}: ${res.reg_count || 0} Regular (Double Pay), ${res.spec_count || 0} Special (+30%), ${res.paid_count || 0} Paid Holiday applied.`
            : `No auto-apply holidays found inside ${activePeriod.period_covered}.`,
      });
      setTimeout(() => {
        setHolidayToast((prev) => (prev?.status === 'done' ? null : prev));
      }, 4500);
      return res;
    } catch (err) {
      setHolidayToast(null);
      throw err;
    }
  };

  if (checkingAuth) {
    return (
      <div className="auth-container">
        <div className="auth-card">Checking your account...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Login onLogin={handleLogin} notice={logoutReason} />;
  }

  return (
    <div className="app-shell">
      {/* Sidebar Navigation */}
      <aside className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="brand-box">
          {!sidebarCollapsed && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
              <div
                className="brand-icon"
                style={{ flexShrink: 0, overflow: 'hidden', background: '#00004d', padding: 0 }}
              >
                <img
                  src="/gf-fabian-logo.png"
                  alt="G.F Fabian Construction"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="brand-title" style={{ fontSize: 13, whiteSpace: 'nowrap' }}>
                  G.F FABIAN
                </div>
                <div className="brand-sub" style={{ fontSize: 10.5, whiteSpace: 'nowrap' }}>
                  CONSTRUCTION • Payroll
                </div>
              </div>
            </div>
          )}
          <button
            type="button"
            className="sidebar-toggle-btn"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Minimize sidebar'}
            onClick={() => setSidebarCollapsed((c) => !c)}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        {/* Payroll Operations */}
        {!sidebarCollapsed && (
          <button
            type="button"
            className="nav-section-btn"
            onClick={() => toggleNavGroup('operations')}
          >
            <span>Payroll Operations</span>
            {openNavGroups.operations ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        )}
        {(sidebarCollapsed || openNavGroups.operations) && (
          <div className="nav-list">
            <button
              className={`nav-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
              title="Dashboard"
              onClick={() => setActiveTab('dashboard')}
            >
              <span className="nav-btn-left">
                <Home size={17} />
                {!sidebarCollapsed && <span>Dashboard</span>}
              </span>
            </button>

            <button
              className={`nav-btn ${activeTab === 'batches' ? 'active' : ''}`}
              title="Cutoff Batches"
              onClick={() => setActiveTab('batches')}
            >
              <span className="nav-btn-left">
                <CalendarRange size={17} />
                {!sidebarCollapsed && <span>Cutoff Batches</span>}
              </span>
              {!sidebarCollapsed && <span className="nav-badge">{periods.length}</span>}
            </button>

            <button
              className={`nav-btn ${activeTab === 'payroll' ? 'active' : ''}`}
              title="Site Payroll Sheets"
              onClick={() => setActiveTab('payroll')}
            >
              <span className="nav-btn-left">
                <Table2 size={17} />
                {!sidebarCollapsed && <span>Site Payroll Sheets</span>}
              </span>
              {!sidebarCollapsed && <span className="nav-badge">{records.length}</span>}
            </button>

            <button
              className={`nav-btn ${activeTab === 'summary' ? 'active' : ''}`}
              title="Finance Summary (GCash/Cash)"
              onClick={() => setActiveTab('summary')}
            >
              <span className="nav-btn-left">
                <LayoutDashboard size={17} />
                {!sidebarCollapsed && <span>Finance Summary (GCash/Cash)</span>}
              </span>
            </button>

            <button
              className={`nav-btn ${activeTab === 'payslips' ? 'active' : ''}`}
              title="Employee Payslips"
              onClick={() => {
                setFocusedPayslipRecordId(null);
                setActiveTab('payslips');
              }}
            >
              <span className="nav-btn-left">
                <FileText size={17} />
                {!sidebarCollapsed && <span>Employee Payslips</span>}
              </span>
              {!sidebarCollapsed && <span className="nav-badge">Print</span>}
            </button>

            <button
              className={`nav-btn ${activeTab === 'thirteenth' ? 'active' : ''}`}
              title="13th Month Pay"
              onClick={() => setActiveTab('thirteenth')}
            >
              <span className="nav-btn-left">
                <Gift size={17} />
                {!sidebarCollapsed && <span>13th Month Pay</span>}
              </span>
            </button>
          </div>
        )}

        {/* Administration */}
        {userRole === 'ADMIN' && (
          <>
            {!sidebarCollapsed && (
              <button
                type="button"
                className="nav-section-btn"
                onClick={() => toggleNavGroup('admin')}
              >
                <span>Administration</span>
                {openNavGroups.admin ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>
            )}
            {(sidebarCollapsed || openNavGroups.admin) && (
              <div className="nav-list">
                <button
                  className={`nav-btn ${activeTab === 'staff' ? 'active' : ''}`}
                  title="HR Staff Accounts"
                  onClick={() => setActiveTab('staff')}
                >
                  <span className="nav-btn-left">
                    <UserCog size={17} />
                    {!sidebarCollapsed && <span>HR Staff Accounts</span>}
                  </span>
                </button>
                <button
                  className={`nav-btn ${activeTab === 'audit' ? 'active' : ''}`}
                  title="Audit Log"
                  onClick={() => setActiveTab('audit')}
                >
                  <span className="nav-btn-left">
                    <ClipboardList size={17} />
                    {!sidebarCollapsed && <span>Audit Log</span>}
                  </span>
                </button>
                <button
                  className={`nav-btn ${activeTab === 'backup' ? 'active' : ''}`}
                  title="Backup & Restore"
                  onClick={() => setActiveTab('backup')}
                >
                  <span className="nav-btn-left">
                    <ArchiveRestore size={17} />
                    {!sidebarCollapsed && <span>Backup &amp; Restore</span>}
                  </span>
                </button>
              </div>
            )}
          </>
        )}

        {/* Management & HR */}
        {!sidebarCollapsed && (
          <button
            type="button"
            className="nav-section-btn"
            onClick={() => toggleNavGroup('hr')}
          >
            <span>Management &amp; HR</span>
            {openNavGroups.hr ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        )}
        {(sidebarCollapsed || openNavGroups.hr) && (
          <div className="nav-list">
            <button
              className={`nav-btn ${activeTab === 'sites' ? 'active' : ''}`}
              title="Project Sites (Add Site)"
              onClick={() => setActiveTab('sites')}
            >
              <span className="nav-btn-left">
                <Building2 size={17} />
                {!sidebarCollapsed && <span>Project Sites (Add Site)</span>}
              </span>
              {!sidebarCollapsed && <span className="nav-badge">{sites.length}</span>}
            </button>

            <button
              className={`nav-btn ${activeTab === 'employees' ? 'active' : ''}`}
              title="Employees (Add Employee)"
              onClick={() => setActiveTab('employees')}
            >
              <span className="nav-btn-left">
                <Users size={17} />
                {!sidebarCollapsed && <span>Employees (Add Employee)</span>}
              </span>
              {!sidebarCollapsed && <span className="nav-badge">{employees.length}</span>}
            </button>

            <button
              className={`nav-btn ${activeTab === 'benefits' ? 'active' : ''}`}
              title="HR Benefits Module"
              onClick={() => setActiveTab('benefits')}
            >
              <span className="nav-btn-left">
                <ShieldCheck size={17} />
                {!sidebarCollapsed && <span>HR Benefits Module</span>}
              </span>
            </button>

            <button
              className={`nav-btn ${activeTab === 'holidays' ? 'active' : ''}`}
              title="Holiday Calendar"
              onClick={() => setActiveTab('holidays')}
            >
              <span className="nav-btn-left">
                <Calendar size={17} />
                {!sidebarCollapsed && <span>Holiday Calendar</span>}
              </span>
              {!sidebarCollapsed && <span className="nav-badge">{holidays.length}</span>}
            </button>

            <button
              className={`nav-btn ${activeTab === 'leaves' ? 'active' : ''}`}
              title="Leave Management"
              onClick={() => setActiveTab('leaves')}
            >
              <span className="nav-btn-left">
                <CalendarCheck2 size={17} />
                {!sidebarCollapsed && <span>Leave Management</span>}
              </span>
            </button>
          </div>
        )}

        {/* Quick Site Jump List in Sidebar */}
        {!sidebarCollapsed && (
          <>
            <button
              type="button"
              className="nav-section-btn"
              onClick={() => toggleNavGroup('sites')}
            >
              <span>Quick Site Sheets ({sites.length})</span>
              {openNavGroups.sites ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
            {openNavGroups.sites && (
              <div className="nav-list" style={{ paddingBottom: 14 }}>
                {sites.map((s) => (
                  <button
                    key={s.id}
                    className="nav-btn"
                    style={{
                      padding: '7px 12px',
                      fontSize: 11.5,
                      background:
                        activeTab === 'payroll' && Number(selectedSiteId) === Number(s.id)
                          ? 'rgba(139, 92, 246, 0.2)'
                          : 'transparent',
                      color:
                        activeTab === 'payroll' && Number(selectedSiteId) === Number(s.id)
                          ? '#c4b5fd'
                          : '#a1a1aa',
                    }}
                    onClick={() => handleJumpToSite(s.id)}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      • {s.code} {s.name}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {/* Sidebar Bottom User Profile & Logout */}
        <div
          style={{
            marginTop: 'auto',
            padding: sidebarCollapsed ? '14px 10px' : '14px 14px',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            background: 'rgba(255, 255, 255, 0.02)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: sidebarCollapsed ? 'center' : 'space-between',
            gap: 10,
          }}
        >
          {!sidebarCollapsed && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #8b5cf6 0%, #c084fc 100%)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: 13.5,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  textTransform: 'uppercase',
                }}
              >
                {(currentUser || 'U').slice(0, 1)}
              </div>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: '#f8fafc',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {currentUser || 'User'}
                </div>
                <div style={{ fontSize: 11, color: '#a78bfa', fontWeight: 600 }}>
                  {userRole === 'ADMIN' ? 'Administrator' : 'HR Staff'}
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            className="sidebar-toggle-btn"
            style={{
              width: sidebarCollapsed ? 38 : 34,
              height: sidebarCollapsed ? 38 : 34,
              borderColor: 'rgba(244, 63, 94, 0.35)',
              background: 'rgba(244, 63, 94, 0.14)',
              color: '#fda4af',
            }}
            title={`Log Out (${currentUser || 'User'} • ${userRole === 'ADMIN' ? 'Administrator' : 'HR Staff'})`}
            aria-label="Log Out"
            onClick={() =>
              askConfirm({
                title: 'Log Out',
                message: 'Are you sure you want to log out?',
                variant: 'warning',
                onConfirm: () => {
                  closeConfirm();
                  handleLogout();
                },
              })
            }
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-area">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div>
              <div style={{ fontSize: 17, fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>
                Weekly Construction Payroll
              </div>
              <div style={{ fontSize: 12, color: '#6b7280', display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                <Calendar size={13} color="#8b5cf6" />
                <span>Active Batch:</span>
                {periods.length > 0 ? (
                  <select
                    className="select"
                    style={{ padding: '3px 10px', fontSize: 12, fontWeight: 700, color: '#111827', borderRadius: 999 }}
                    value={activePeriod.id}
                    onChange={(e) => handleSelectPeriod(e.target.value)}
                  >
                    {periods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.period_covered} ({p.status || 'OPEN'})
                      </option>
                    ))}
                  </select>
                ) : (
                  <strong style={{ color: '#111827' }}>{activePeriod.period_covered}</strong>
                )}
                <span>•</span>
                <span
                  style={{
                    color: backendConnected ? '#10b981' : '#8b5cf6',
                    fontWeight: 600,
                  }}
                >
                  {backendConnected ? '● Django API Connected' : '● Live Formula Engine Ready'}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className="btn btn-outline btn-sm"
              title="Refresh data across all modules"
              onClick={handleRefreshData}
            >
              <RefreshCw size={13} /> Refresh
            </button>
          </div>
        </header>

        <main className="content-wrap">
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
              Loading construction payroll data...
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  sites={sites}
                  employees={employees}
                  periods={periods}
                  records={records}
                  holidays={holidays}
                  benefitConfig={benefitConfig}
                  activePeriod={activePeriod}
                  summary={financeSummary}
                  userRole={userRole}
                  onNavigateTab={setActiveTab}
                  onJumpToSite={handleJumpToSite}
                  onApplyPeriodHolidays={handleApplyPeriodHolidays}
                />
              )}

              {activeTab === 'summary' && (
                <FinanceSummaryView
                  summary={financeSummary}
                  activePeriod={activePeriod}
                  onJumpToSite={handleJumpToSite}
                />
              )}

              {activeTab === 'batches' && (
                <PayrollBatchesModule
                  periods={periods}
                  activePeriodId={activePeriod.id}
                  holidays={holidays}
                  onSelectPeriod={handleSelectPeriod}
                  onSelectPeriodAndOpenSheet={async (pid) => {
                    await handleSelectPeriod(pid);
                    setActiveTab('payroll');
                  }}
                  onCreatePeriod={handleCreatePeriod}
                  onUpdatePeriodStatus={handleUpdatePeriodStatus}
                  onDeletePeriod={handleDeletePeriod}
                />
              )}

              {activeTab === 'payroll' && (
                <PayrollSheetView
                  sites={sites}
                  employees={employees}
                  records={records}
                  benefitConfig={benefitConfig}
                  activePeriod={activePeriod}
                  holidays={holidays}
                  selectedSiteId={selectedSiteId}
                  onSelectSiteId={setSelectedSiteId}
                  onUpdateRecord={handleUpdateRecord}
                  onCreateRecord={handleCreateRecord}
                  onDeleteRecord={handleDeleteRecord}
                  onOpenPayslipForRecord={handleOpenPayslipForRecord}
                  onApplyPeriodHolidays={handleApplyPeriodHolidays}
                />
              )}

              {activeTab === 'sites' && (
                <SitesModule
                  sites={sites}
                  employees={employees}
                  records={records}
                  onCreateSite={handleCreateSite}
                  onUpdateSite={handleUpdateSite}
                  onDeleteSite={handleDeleteSite}
                  onJumpToSitePayroll={handleJumpToSite}
                />
              )}

              {activeTab === 'employees' && (
                <EmployeesModule
                  employees={employees}
                  sites={sites}
                  benefitConfig={benefitConfig}
                  onCreateEmployee={handleCreateEmployee}
                  onUpdateEmployee={handleUpdateEmployee}
                  onDeleteEmployee={handleDeleteEmployee}
                />
              )}

              {activeTab === 'benefits' && (
                <BenefitsModule
                  benefitConfig={benefitConfig}
                  employees={employees}
                  onSaveBenefitsConfig={handleSaveBenefitsConfig}
                  onUpdateEmployee={handleUpdateEmployee}
                />
              )}

              {activeTab === 'holidays' && (
                <HolidayCalendarModule
                  holidays={holidays}
                  activePeriod={activePeriod}
                  onUpsertHoliday={handleUpsertHoliday}
                  onDeleteHoliday={handleDeleteHoliday}
                  onApplyPeriodHolidays={handleApplyPeriodHolidays}
                />
              )}

              {activeTab === 'payslips' && (
                <PayslipsModule
                  sites={sites}
                  records={records}
                  activePeriod={activePeriod}
                  focusedRecordId={focusedPayslipRecordId}
                  onClearFocusedRecord={() => setFocusedPayslipRecordId(null)}
                />
              )}

              {activeTab === 'thirteenth' && <ThirteenthMonthModule sites={sites} />}

              {activeTab === 'leaves' && (
                <LeaveModule
                  employees={employees}
                  activePeriod={activePeriod}
                  userRole={userRole}
                  onLeavesApplied={(updatedRecords) => {
                    if (Array.isArray(updatedRecords) && updatedRecords.length) {
                      const map = {};
                      updatedRecords.forEach((r) => { map[r.id] = r; });
                      setRecords((prev) => prev.map((r) => map[r.id] || r));
                    }
                  }}
                />
              )}

              {activeTab === 'staff' && userRole === 'ADMIN' && <StaffAccountsModule />}
              {activeTab === 'audit' && userRole === 'ADMIN' && <AuditLogModule />}
              {activeTab === 'backup' && userRole === 'ADMIN' && (
                <BackupRestoreModule onRestored={() => loadData(selectedPeriodId)} />
              )}
            </>
          )}
        </main>
      </div>

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        variant={confirmState?.variant}
        onConfirm={confirmState?.onConfirm}
        onCancel={closeConfirm}
      />

      {holidayToast && (
        <div className={`holiday-toast no-print ${holidayToast.status === 'done' ? 'done' : ''}`}>
          <div style={{ marginTop: 2 }}>
            {holidayToast.status === 'applying' ? (
              <Sparkles size={20} color="#fbbf24" className="holiday-toast-spin" />
            ) : (
              <CheckCircle2 size={20} color="#4ade80" className="holiday-toast-pop" />
            )}
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: 13.5, color: '#fff' }}>
              {holidayToast.title}
            </div>
            <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 2, lineHeight: 1.4 }}>
              {holidayToast.detail}
            </div>
          </div>
          <button
            onClick={() => setHolidayToast(null)}
            style={{
              background: 'none',
              border: 'none',
              color: '#94a3b8',
              cursor: 'pointer',
              padding: 2,
            }}
            aria-label="Close notification"
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
