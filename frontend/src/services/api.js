import {
  buildInitialDataset,
  computeRecordFormulas,
  computeFinanceSummary,
  INITIAL_HOLIDAYS,
  getHolidaysInPeriod,
} from '../data/initialPayrollData';

const STORAGE_KEY = 'buildcore_construction_payroll_v1';
const rawApiBase = (import.meta.env?.VITE_API_URL || '/api').replace(/\/+$/, '');
const API_BASE = rawApiBase === '/api' || rawApiBase.endsWith('/api') ? rawApiBase : `${rawApiBase}/api`;

function loadLocalStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.sites) && Array.isArray(parsed.records)) {
        if (!Array.isArray(parsed.holidays) || parsed.holidays.length < 10) {
          parsed.holidays = [...INITIAL_HOLIDAYS];
        }
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to parse local store, resetting to default', e);
  }
  const initial = buildInitialDataset();
  saveLocalStore(initial);
  return initial;
}

function saveLocalStore(store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (e) {
    console.warn('Could not save to localStorage', e);
  }
}

async function tryFetch(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1800);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      signal: controller.signal,
      ...options,
    });
    clearTimeout(timeout);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch {
    clearTimeout(timeout);
    return null;
  }
}

function enrichPeriodsWithStats(periods, records) {
  return (periods || []).map((p) => {
    const recs = (records || []).filter((r) => Number(r.period_id) === Number(p.id));
    const totalGross = recs.reduce((a, r) => a + (parseFloat(r.gross_pay) || 0), 0);
    const totalNet = recs.reduce((a, r) => a + (parseFloat(r.net_pay) || 0), 0);
    const signedCount = recs.filter((r) => Boolean(r.is_signed)).length;
    const activeCount = recs.filter((r) => (parseFloat(r.days_worked) || 0) > 0).length;
    return {
      ...p,
      record_count: p.record_count ?? recs.length,
      active_count: p.active_count ?? activeCount,
      signed_count: p.signed_count ?? signedCount,
      total_gross: p.total_gross ?? Math.round(totalGross * 100) / 100,
      total_net: p.total_net ?? Math.round(totalNet * 100) / 100,
    };
  });
}

export async function fetchBootstrapAndPayroll(periodId = null) {
  const remoteBoot = await tryFetch('/bootstrap/');
  if (remoteBoot && remoteBoot.active_period_id) {
    const targetPeriodId = periodId || remoteBoot.active_period_id;
    const remotePayroll = await tryFetch(`/payroll/${targetPeriodId}/`);
    if (remotePayroll) {
      const store = {
        sites: remoteBoot.sites,
        benefit_config: remoteBoot.benefit_config,
        employees: remoteBoot.employees,
        periods: remoteBoot.periods,
        holidays: remoteBoot.holidays?.length ? remoteBoot.holidays : INITIAL_HOLIDAYS,
        records: remotePayroll.records,
      };
      saveLocalStore(store);
      return {
        ...store,
        active_period_id: targetPeriodId,
        summary: remotePayroll.summary,
        backendConnected: true,
      };
    }
  }

  const local = loadLocalStore();
  const targetExists = periodId && local.periods.some((p) => Number(p.id) === Number(periodId));
  const activePeriodId = targetExists ? Number(periodId) : local.periods[0]?.id || 1;
  const periodRecords = local.records.filter((r) => Number(r.period_id) === Number(activePeriodId));
  return {
    ...local,
    periods: enrichPeriodsWithStats(local.periods, local.records),
    active_period_id: activePeriodId,
    records: periodRecords,
    summary: computeFinanceSummary(local.sites, periodRecords),
    backendConnected: false,
  };
}

export async function createSiteApi(payload) {
  const remote = await tryFetch('/sites/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  const store = loadLocalStore();
  const newSite = remote?.site || {
    id: Date.now(),
    code: (payload.code || '').trim().toUpperCase(),
    name: (payload.name || '').trim().toUpperCase(),
    full_title: `${(payload.code || '').trim().toUpperCase()} ${(payload.name || '').trim().toUpperCase()}`.trim(),
    project_in_charge: (payload.project_in_charge || '').trim(),
    location: (payload.location || '').trim(),
    is_active: true,
    employee_count: 0,
  };
  store.sites.push(newSite);
  saveLocalStore(store);
  return newSite;
}

export async function updateSiteApi(siteId, payload) {
  await tryFetch(`/sites/${siteId}/`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

  const store = loadLocalStore();
  store.sites = store.sites.map((s) => {
    if (Number(s.id) !== Number(siteId)) return s;
    const code = payload.code !== undefined ? payload.code.trim().toUpperCase() : s.code;
    const name = payload.name !== undefined ? payload.name.trim().toUpperCase() : s.name;
    return {
      ...s,
      ...payload,
      code,
      name,
      full_title: `${code} ${name}`.trim(),
    };
  });
  saveLocalStore(store);
  return store.sites.find((s) => Number(s.id) === Number(siteId));
}

export async function deleteSiteApi(siteId) {
  await tryFetch(`/sites/${siteId}/`, { method: 'DELETE' });
  const store = loadLocalStore();
  store.sites = store.sites.filter((s) => Number(s.id) !== Number(siteId));
  store.records = store.records.filter((r) => Number(r.site_id) !== Number(siteId));
  saveLocalStore(store);
  return true;
}

export async function createEmployeeApi(payload) {
  const remote = await tryFetch('/employees/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  const store = loadLocalStore();
  const site = store.sites.find((s) => Number(s.id) === Number(payload.site_id));
  const emp = remote?.employee || {
    id: Date.now(),
    full_name: (payload.full_name || '').trim().toUpperCase(),
    role: (payload.role || 'Site Worker').trim(),
    site_id: Number(payload.site_id) || null,
    site_name: site ? site.full_title : 'Unassigned',
    daily_rate: parseFloat(payload.daily_rate) || 620,
    payment_method: payload.payment_method || 'GCASH',
    gcash_number: (payload.gcash_number || '').trim(),
    total_office_vale: parseFloat(payload.total_office_vale) || 0,
    default_office_vale_deduction: parseFloat(payload.default_office_vale_deduction) || 0,
    has_sss: Boolean(payload.has_sss),
    has_phic: payload.has_phic !== undefined ? Boolean(payload.has_phic) : true,
    has_hdmf: Boolean(payload.has_hdmf),
    has_gcash_charge:
      payload.has_gcash_charge !== undefined
        ? Boolean(payload.has_gcash_charge)
        : (payload.payment_method || 'GCASH') === 'GCASH',
    sss_salary_loan: parseFloat(payload.sss_salary_loan) || 0,
    sss_calamity_loan: parseFloat(payload.sss_calamity_loan) || 0,
    sss_emergency_loan: parseFloat(payload.sss_emergency_loan) || 0,
    sss_restructured: parseFloat(payload.sss_restructured) || 0,
    sss_condonation: parseFloat(payload.sss_condonation) || 0,
    hdmf_mpl: parseFloat(payload.hdmf_mpl) || 0,
    hdmf_cl: parseFloat(payload.hdmf_cl) || 0,
    is_active: true,
  };

  store.employees.push(emp);

  let createdRecord = null;
  if (payload.add_to_active_period && emp.site_id && site) {
    const cfg = store.benefit_config;
    const activePeriod = store.periods[0];
    createdRecord = computeRecordFormulas(
      {
        id: Date.now() + 1,
        period_id: activePeriod.id,
        period_covered: activePeriod.period_covered,
        site_id: site.id,
        site_code: site.code,
        site_name: site.full_title,
        employee_id: emp.id,
        employee_name: emp.full_name,
        employee_role: emp.role,
        payment_method: emp.payment_method,
        daily_rate: emp.daily_rate,
        days_worked: parseFloat(payload.initial_days_worked) || 5,
        ot_hours: parseFloat(payload.initial_ot_hours) || 0,
        night_diff_hours: 0,
        rest_day_days: 0,
        rest_day_ot_hours: 0,
        reg_holiday_days: 0,
        reg_holiday_ot_hours: 0,
        spec_holiday_days: 0,
        spec_holiday_ot_hours: 0,
        sss_rate: cfg.sss_rate_default || 0,
        gcash_charge:
          emp.payment_method === 'GCASH' && emp.has_gcash_charge ? cfg.gcash_charge_default : 0,
        total_office_vale: emp.total_office_vale,
        office_vale_deduction: emp.default_office_vale_deduction,
        sss_contribution: emp.has_sss ? cfg.sss_contribution_default : 0,
        sss_salary_loan: emp.sss_salary_loan,
        sss_calamity_loan: emp.sss_calamity_loan,
        sss_emergency_loan: emp.sss_emergency_loan,
        sss_restructured: emp.sss_restructured,
        sss_condonation: emp.sss_condonation,
        hdmf_contribution: emp.has_hdmf ? cfg.hdmf_contribution_default : 0,
        hdmf_mpl: emp.hdmf_mpl,
        hdmf_cl: emp.hdmf_cl,
        phic_contribution: emp.has_phic ? cfg.phic_contribution_default : 0,
        abuloy: cfg.abuloy_default || 0,
        site_vale: 0,
        corpo: 0,
        others: 0,
        is_signed: true,
        remarks: '',
      },
      cfg
    );
    store.records.push(createdRecord);
  }

  saveLocalStore(store);
  return { employee: emp, createdRecord };
}

export async function updateEmployeeApi(empId, payload) {
  await tryFetch(`/employees/${empId}/`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

  const store = loadLocalStore();
  const cfg = store.benefit_config;
  const site = store.sites.find((s) => Number(s.id) === Number(payload.site_id));

  store.employees = store.employees.map((e) => {
    if (Number(e.id) !== Number(empId)) return e;
    return {
      ...e,
      ...payload,
      site_id: payload.site_id !== undefined ? Number(payload.site_id) || null : e.site_id,
      site_name:
        payload.site_id !== undefined ? (site ? site.full_title : 'Unassigned') : e.site_name,
    };
  });

  const updatedEmp = store.employees.find((e) => Number(e.id) === Number(empId));

  // Sync updated daily_rate, payment_method, or Office Vale to active payroll records
  if (
    updatedEmp &&
    (payload.daily_rate !== undefined ||
      payload.payment_method !== undefined ||
      payload.total_office_vale !== undefined ||
      payload.default_office_vale_deduction !== undefined)
  ) {
    store.records = store.records.map((r) => {
      if (Number(r.employee_id) !== Number(empId)) return r;
      return computeRecordFormulas(
        {
          ...r,
          daily_rate: payload.daily_rate !== undefined ? parseFloat(payload.daily_rate) || 0 : r.daily_rate,
          payment_method: payload.payment_method !== undefined ? payload.payment_method : r.payment_method,
          total_office_vale:
            payload.total_office_vale !== undefined
              ? parseFloat(payload.total_office_vale) || 0
              : r.total_office_vale,
          office_vale_deduction:
            payload.default_office_vale_deduction !== undefined
              ? parseFloat(payload.default_office_vale_deduction) || 0
              : r.office_vale_deduction,
        },
        cfg
      );
    });
  }

  saveLocalStore(store);
  return { employee: updatedEmp, records: store.records };
}

export async function deleteEmployeeApi(empId) {
  await tryFetch(`/employees/${empId}/`, { method: 'DELETE' });
  const store = loadLocalStore();
  store.employees = store.employees.filter((e) => Number(e.id) !== Number(empId));
  store.records = store.records.filter((r) => Number(r.employee_id) !== Number(empId));
  saveLocalStore(store);
  return true;
}

export async function updateBenefitsConfigApi(payload) {
  await tryFetch('/benefits/', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

  const store = loadLocalStore();
  const nextCfg = {
    ...store.benefit_config,
    ...payload,
  };
  delete nextCfg.apply_to_open_period;
  delete nextCfg.period_id;

  store.benefit_config = nextCfg;

  if (payload.apply_to_open_period) {
    const empMap = {};
    store.employees.forEach((e) => {
      empMap[e.id] = e;
    });

    store.records = store.records.map((rec) => {
      const emp = empMap[rec.employee_id];
      const updated = { ...rec };
      if (emp) {
        updated.sss_contribution = emp.has_sss ? parseFloat(nextCfg.sss_contribution_default) || 0 : 0;
        updated.phic_contribution = emp.has_phic ? parseFloat(nextCfg.phic_contribution_default) || 0 : 0;
        updated.hdmf_contribution = emp.has_hdmf ? parseFloat(nextCfg.hdmf_contribution_default) || 0 : 0;
        if (updated.payment_method === 'GCASH' && emp.has_gcash_charge && updated.days_worked > 0) {
          updated.gcash_charge = parseFloat(nextCfg.gcash_charge_default) || 0;
        }
      }
      return computeRecordFormulas(updated, nextCfg);
    });
  } else {
    store.records = store.records.map((rec) => computeRecordFormulas(rec, nextCfg));
  }

  saveLocalStore(store);
  return {
    benefit_config: store.benefit_config,
    records: store.records,
  };
}

export async function createRecordApi(payload) {
  const remote = await tryFetch('/records/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  const store = loadLocalStore();
  const cfg = store.benefit_config;
  const site = store.sites.find((s) => Number(s.id) === Number(payload.site_id));
  const emp = store.employees.find((e) => Number(e.id) === Number(payload.employee_id));
  const period = store.periods.find((p) => Number(p.id) === Number(payload.period_id)) || store.periods[0];

  const payMethod = payload.payment_method || emp?.payment_method || 'GCASH';

  const newRec =
    remote?.record ||
    computeRecordFormulas(
      {
        id: Date.now(),
        period_id: period.id,
        period_covered: period.period_covered,
        site_id: site.id,
        site_code: site.code,
        site_name: site.full_title,
        employee_id: emp.id,
        employee_name: emp.full_name,
        employee_role: emp.role,
        payment_method: payMethod,
        daily_rate: payload.daily_rate !== undefined ? payload.daily_rate : emp.daily_rate,
        days_worked: payload.days_worked ?? 5,
        ot_hours: payload.ot_hours ?? 0,
        night_diff_hours: payload.night_diff_hours ?? 0,
        rest_day_days: payload.rest_day_days ?? 0,
        rest_day_ot_hours: payload.rest_day_ot_hours ?? 0,
        reg_holiday_days: payload.reg_holiday_days ?? 0,
        reg_holiday_ot_hours: payload.reg_holiday_ot_hours ?? 0,
        spec_holiday_days: payload.spec_holiday_days ?? 0,
        spec_holiday_ot_hours: payload.spec_holiday_ot_hours ?? 0,
        sss_rate: payload.sss_rate ?? cfg.sss_rate_default ?? 0,
        gcash_charge:
          payload.gcash_charge !== undefined
            ? payload.gcash_charge
            : payMethod === 'GCASH' && emp.has_gcash_charge
              ? cfg.gcash_charge_default
              : 0,
        total_office_vale: payload.total_office_vale ?? emp.total_office_vale ?? 0,
        office_vale_deduction: payload.office_vale_deduction ?? emp.default_office_vale_deduction ?? 0,
        sss_contribution:
          payload.sss_contribution !== undefined
            ? payload.sss_contribution
            : emp.has_sss
              ? cfg.sss_contribution_default
              : 0,
        sss_salary_loan: payload.sss_salary_loan ?? emp.sss_salary_loan ?? 0,
        sss_calamity_loan: payload.sss_calamity_loan ?? emp.sss_calamity_loan ?? 0,
        sss_emergency_loan: payload.sss_emergency_loan ?? emp.sss_emergency_loan ?? 0,
        sss_restructured: payload.sss_restructured ?? emp.sss_restructured ?? 0,
        sss_condonation: payload.sss_condonation ?? emp.sss_condonation ?? 0,
        hdmf_contribution:
          payload.hdmf_contribution !== undefined
            ? payload.hdmf_contribution
            : emp.has_hdmf
              ? cfg.hdmf_contribution_default
              : 0,
        hdmf_mpl: payload.hdmf_mpl ?? emp.hdmf_mpl ?? 0,
        hdmf_cl: payload.hdmf_cl ?? emp.hdmf_cl ?? 0,
        phic_contribution:
          payload.phic_contribution !== undefined
            ? payload.phic_contribution
            : emp.has_phic
              ? cfg.phic_contribution_default
              : 0,
        abuloy: payload.abuloy ?? cfg.abuloy_default ?? 0,
        site_vale: payload.site_vale ?? 0,
        corpo: payload.corpo ?? 0,
        others: payload.others ?? 0,
        is_signed: true,
        remarks: payload.remarks || '',
      },
      cfg
    );

  store.records.push(newRec);
  saveLocalStore(store);
  return newRec;
}

export async function updateRecordApi(recordId, patch) {
  await tryFetch(`/records/${recordId}/`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });

  const store = loadLocalStore();
  const cfg = store.benefit_config;
  let updatedRecord = null;

  store.records = store.records.map((r) => {
    if (Number(r.id) !== Number(recordId)) return r;
    updatedRecord = computeRecordFormulas({ ...r, ...patch }, cfg);
    return updatedRecord;
  });

  saveLocalStore(store);
  return updatedRecord;
}

export async function deleteRecordApi(recordId) {
  await tryFetch(`/records/${recordId}/`, { method: 'DELETE' });
  const store = loadLocalStore();
  store.records = store.records.filter((r) => Number(r.id) !== Number(recordId));
  saveLocalStore(store);
  return true;
}

export function resetToSampleExcelData() {
  localStorage.removeItem(STORAGE_KEY);
  return loadLocalStore();
}

export async function upsertHolidayApi(payload) {
  const remote = await tryFetch('/holidays/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  const store = loadLocalStore();
  if (!Array.isArray(store.holidays) || store.holidays.length === 0) {
    store.holidays = [...INITIAL_HOLIDAYS];
  }

  const holidayObj = remote?.holiday || {
    id: Date.now(),
    date: payload.date,
    name: (payload.name || 'Holiday').trim(),
    holiday_type: payload.holiday_type || 'REGULAR',
    auto_apply: payload.auto_apply !== undefined ? Boolean(payload.auto_apply) : true,
  };

  const idx = store.holidays.findIndex((h) => h.date === holidayObj.date);
  if (idx >= 0) {
    store.holidays[idx] = { ...store.holidays[idx], ...holidayObj };
  } else {
    store.holidays.push(holidayObj);
  }
  store.holidays.sort((a, b) => a.date.localeCompare(b.date));
  saveLocalStore(store);
  return store.holidays;
}

export async function deleteHolidayApi(holidayId) {
  await tryFetch(`/holidays/${holidayId}/`, { method: 'DELETE' });
  const store = loadLocalStore();
  if (!Array.isArray(store.holidays) || store.holidays.length === 0) {
    store.holidays = [...INITIAL_HOLIDAYS];
  }
  store.holidays = store.holidays.filter((h) => Number(h.id) !== Number(holidayId));
  saveLocalStore(store);
  return store.holidays;
}

export async function applyPeriodHolidaysApi(periodId) {
  const remote = await tryFetch(`/periods/${periodId}/apply-holidays/`, {
    method: 'POST',
  });

  const store = loadLocalStore();
  const cfg = store.benefit_config;
  const period = store.periods.find((p) => Number(p.id) === Number(periodId)) || store.periods[0];

  if (remote?.records) {
    store.records = remote.records;
    saveLocalStore(store);
    return {
      records: store.records,
      applied_holidays: remote.applied_holidays,
      reg_count: remote.reg_count,
      spec_count: remote.spec_count,
      paid_count: remote.paid_count,
    };
  }

  const start = period?.start_date || '2026-10-30';
  const end = period?.end_date || '2026-11-05';
  const activeHolidays = getHolidaysInPeriod(store.holidays || INITIAL_HOLIDAYS, start, end).filter(
    (h) => h.auto_apply !== false
  );

  const reg_count = activeHolidays.filter((h) => h.holiday_type === 'REGULAR').length;
  const spec_count = activeHolidays.filter((h) => h.holiday_type === 'SPECIAL').length;
  const paid_count = activeHolidays.filter((h) => h.holiday_type === 'PAID_HOLIDAY').length;

  store.records = store.records.map((r) => {
    if (Number(r.period_id) !== Number(period.id)) return r;
    const worked = (parseFloat(r.days_worked) || 0) > 0;
    return computeRecordFormulas(
      {
        ...r,
        reg_holiday_days: worked ? reg_count : 0,
        spec_holiday_days: worked ? spec_count : 0,
        paid_holiday_days: paid_count,
      },
      cfg
    );
  });

  saveLocalStore(store);
  return {
    records: store.records,
    applied_holidays: activeHolidays.length,
    reg_count,
    spec_count,
    paid_count,
  };
}

const AUTH_API = API_BASE;
const AUTH_STORAGE_KEY = 'buildcore_auth_v1';

function getLocalAuthStore() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.users)) return parsed;
    }
  } catch {
    // ignore
  }
  const initial = {
    users: [
      { id: 1, username: 'admin', password: 'Admin@2026', role: 'ADMIN', is_active: true, date_joined: new Date().toISOString() },
      { id: 2, username: 'hrstaff', password: 'HrStaff@2026', role: 'HR_STAFF', is_active: true, date_joined: new Date().toISOString() },
    ],
    currentUser: null,
    logs: [],
  };
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

function saveLocalAuthStore(data) {
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

async function parseJsonSafe(response) {
  const ct = response.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    return { __noBackend: true };
  }
  try {
    return await response.json();
  } catch {
    return { __noBackend: true };
  }
}

async function getCsrfToken() {
  try {
    await fetch(`${AUTH_API}/auth/csrf/`, { credentials: 'include' });
    const cookie = document.cookie
      .split('; ')
      .find((row) => row.startsWith('csrftoken='));
    return cookie ? cookie.split('=')[1] : '';
  } catch {
    return '';
  }
}

async function authRequest(endpoint, payload = {}) {
  try {
    const csrfToken = await getCsrfToken();
    const response = await fetch(`${AUTH_API}/auth/${endpoint}/`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': csrfToken,
      },
      body: JSON.stringify(payload),
    });

    const data = await parseJsonSafe(response);
    if (data.__noBackend) {
      return { __noBackend: true };
    }
    if (!response.ok) {
      throw new Error(data.error || 'Request failed.');
    }
    return data;
  } catch (err) {
    if (err instanceof TypeError || err.message?.includes('Failed to fetch')) {
      return { __noBackend: true };
    }
    throw err;
  }
}

export async function loginApi(username, password) {
  const remote = await authRequest('login', { username, password });
  if (!remote.__noBackend) return remote;

  const store = getLocalAuthStore();
  const user = store.users.find(
    (u) => u.username.toLowerCase() === String(username).trim().toLowerCase() && u.password === password
  );
  if (!user) {
    throw new Error('Invalid username or password.');
  }
  if (user.is_active === false) {
    throw new Error('This account has been deactivated by the Administrator.');
  }
  store.currentUser = { username: user.username, role: user.role };
  store.logs.unshift({
    id: Date.now(),
    username: user.username,
    role: user.role,
    action: 'Login',
    details: `${user.username} logged in.`,
    created_at: new Date().toISOString(),
  });
  saveLocalAuthStore(store);
  return { success: true, username: user.username, role: user.role };
}

export async function signupApi(username, password, confirm_password, role = 'HR_STAFF') {
  const remote = await authRequest('signup', { username, password, confirm_password, role });
  if (!remote.__noBackend) return remote;

  const cleanUser = String(username || '').trim();
  if (!cleanUser || !password) throw new Error('All fields are required.');
  if (password.length < 8) throw new Error('Password must be at least 8 characters.');
  if (password !== confirm_password) throw new Error('Passwords do not match.');

  const store = getLocalAuthStore();
  if (store.users.some((u) => u.username.toLowerCase() === cleanUser.toLowerCase())) {
    throw new Error('Username already exists.');
  }
  store.users.push({ username: cleanUser, password, role });
  store.logs.unshift({
    id: Date.now(),
    username: cleanUser,
    role,
    action: 'Registered User',
    details: `New account registered: ${cleanUser} - Role: ${role}`,
    created_at: new Date().toISOString(),
  });
  saveLocalAuthStore(store);
  return { success: true, username: cleanUser, role };
}

export async function checkAuthApi() {
  try {
    const response = await fetch(`${AUTH_API}/auth/status/`, { credentials: 'include' });
    const data = await parseJsonSafe(response);
    if (!data.__noBackend) {
      if (!response.ok) return { authenticated: false };
      return data;
    }
  } catch {
    // fallback to local auth store
  }

  const store = getLocalAuthStore();
  if (store.currentUser) {
    return {
      authenticated: true,
      username: store.currentUser.username,
      role: store.currentUser.role,
    };
  }
  return { authenticated: false };
}

export async function logoutApi() {
  const remote = await authRequest('logout');
  if (!remote.__noBackend) return remote;

  const store = getLocalAuthStore();
  if (store.currentUser) {
    store.logs.unshift({
      id: Date.now(),
      username: store.currentUser.username,
      role: store.currentUser.role,
      action: 'Logout',
      details: `${store.currentUser.username} logged out.`,
      created_at: new Date().toISOString(),
    });
  }
  store.currentUser = null;
  saveLocalAuthStore(store);
  return { success: true };
}

export async function fetchAuditLogsApi() {
  try {
    const response = await fetch(`${API_BASE}/audit-logs/`, {
      method: 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    const data = await parseJsonSafe(response);
    if (!data.__noBackend) {
      if (!response.ok) throw new Error(data.error || 'Failed to fetch audit logs.');
      return data;
    }
  } catch (err) {
    if (!(err instanceof TypeError) && !err.message?.includes('Failed to fetch')) {
      throw err;
    }
  }

  const store = getLocalAuthStore();
  return { logs: store.logs || [] };
}

export async function createAuditLogApi(action, details = '') {
  try {
    const csrfToken = await getCsrfToken();
    const response = await fetch(`${API_BASE}/audit-logs/`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': csrfToken,
      },
      body: JSON.stringify({ action, details }),
    });
    const data = await parseJsonSafe(response);
    if (!data.__noBackend) {
      if (!response.ok) throw new Error(data.error || 'Failed to create audit log.');
      return data;
    }
  } catch {
    // fallback below
  }

  const store = getLocalAuthStore();
  store.logs.unshift({
    id: Date.now(),
    username: store.currentUser?.username || 'admin',
    role: store.currentUser?.role || 'ADMIN',
    action,
    details,
    created_at: new Date().toISOString(),
  });
  saveLocalAuthStore(store);
  return { success: true };
}


export async function fetchUsersApi() {
  try {
    const response = await fetch(`${API_BASE}/users/`, {
      method: 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    const data = await parseJsonSafe(response);
    if (!data.__noBackend) {
      if (!response.ok) throw new Error(data.error || 'Failed to load accounts.');
      return data;
    }
  } catch (err) {
    if (!(err instanceof TypeError) && !err.message?.includes('Failed to fetch')) {
      throw err;
    }
  }

  const store = getLocalAuthStore();
  return {
    users: store.users.map((u, idx) => ({
      id: u.id || idx + 1,
      username: u.username,
      role: u.role,
      is_active: u.is_active !== false,
      date_joined: u.date_joined || '',
      last_login: u.last_login || '',
    })),
  };
}

export async function createUserAccountApi(payload) {
  try {
    const csrfToken = await getCsrfToken();
    const response = await fetch(`${API_BASE}/users/`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': csrfToken,
      },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe(response);
    if (!data.__noBackend) {
      if (!response.ok) throw new Error(data.error || 'Failed to create account.');
      return data;
    }
  } catch (err) {
    if (!(err instanceof TypeError) && !err.message?.includes('Failed to fetch')) {
      throw err;
    }
  }

  const store = getLocalAuthStore();
  const cleanUser = String(payload.username || '').trim();
  if (!cleanUser || !payload.password) throw new Error('Username and password are required.');
  if (payload.password.length < 8) throw new Error('Password must be at least 8 characters.');
  if (payload.password !== payload.confirm_password) throw new Error('Passwords do not match.');
  if (store.users.some((u) => u.username.toLowerCase() === cleanUser.toLowerCase())) {
    throw new Error('Username already exists.');
  }

  const newUser = {
    id: Date.now(),
    username: cleanUser,
    password: payload.password,
    role: payload.role || 'HR_STAFF',
    is_active: true,
    date_joined: new Date().toISOString(),
  };
  store.users.push(newUser);
  store.logs.unshift({
    id: Date.now() + 1,
    username: store.currentUser?.username || 'admin',
    role: 'ADMIN',
    action: 'Created Account',
    details: `Created ${newUser.role} account: ${newUser.username}`,
    created_at: new Date().toISOString(),
  });
  saveLocalAuthStore(store);
  return { user: { id: newUser.id, username: newUser.username, role: newUser.role, is_active: true, date_joined: newUser.date_joined } };
}

export async function updateUserAccountApi(userId, patch) {
  try {
    const csrfToken = await getCsrfToken();
    const response = await fetch(`${API_BASE}/users/${userId}/`, {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': csrfToken,
      },
      body: JSON.stringify(patch),
    });
    const data = await parseJsonSafe(response);
    if (!data.__noBackend) {
      if (!response.ok) throw new Error(data.error || 'Failed to update account.');
      return data;
    }
  } catch (err) {
    if (!(err instanceof TypeError) && !err.message?.includes('Failed to fetch')) {
      throw err;
    }
  }

  const store = getLocalAuthStore();
  let updated = null;
  store.users = store.users.map((u, idx) => {
    const uid = u.id || idx + 1;
    if (Number(uid) !== Number(userId)) return u;
    updated = { ...u, ...patch };
    return updated;
  });
  if (updated) {
    store.logs.unshift({
      id: Date.now(),
      username: store.currentUser?.username || 'admin',
      role: 'ADMIN',
      action: 'Updated Account',
      details: `Updated account [${updated.username}]`,
      created_at: new Date().toISOString(),
    });
  }
  saveLocalAuthStore(store);
  return { user: updated };
}

export async function deleteUserAccountApi(userId) {
  try {
    const csrfToken = await getCsrfToken();
    const response = await fetch(`${API_BASE}/users/${userId}/`, {
      method: 'DELETE',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': csrfToken,
      },
    });
    const data = await parseJsonSafe(response);
    if (!data.__noBackend) {
      if (!response.ok) throw new Error(data.error || 'Failed to delete account.');
      return data;
    }
  } catch (err) {
    if (!(err instanceof TypeError) && !err.message?.includes('Failed to fetch')) {
      throw err;
    }
  }

  const store = getLocalAuthStore();
  store.users = store.users.filter((u, idx) => Number(u.id || idx + 1) !== Number(userId));
  saveLocalAuthStore(store);
  return { deleted: true };
}

export async function createPeriodApi(payload) {
  const remote = await tryFetch('/periods/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (remote && remote.period) return remote;

  const store = loadLocalStore();
  const nextId = Math.max(0, ...(store.periods || []).map((p) => Number(p.id) || 0)) + 1;
  const newPeriod = {
    id: nextId,
    period_covered: String(payload.period_covered || 'NEW PAYROLL BATCH').trim().toUpperCase(),
    start_date: payload.start_date || '',
    end_date: payload.end_date || '',
    status: 'OPEN',
    finance_note:
      payload.finance_note ||
      'NOTE: HINDI NI-DISBURSE, PAPALITAN NI BOSS SAKIN NG CHEQUE ENCASHMENT EVERY LAST WEEK OF THE MONTH',
    prepared_by: payload.prepared_by || 'Payroll Admin',
    created_at: new Date().toISOString(),
  };

  if (payload.auto_populate_employees !== false) {
    const cfg = store.benefit_config || DEFAULT_BENEFIT_CONFIG;
    let regCount = 0;
    let specCount = 0;
    let paidCount = 0;
    if (payload.auto_apply_holidays !== false && newPeriod.start_date && newPeriod.end_date) {
      const activeHolidays = getHolidaysInPeriod(
        store.holidays || INITIAL_HOLIDAYS,
        newPeriod.start_date,
        newPeriod.end_date
      ).filter((h) => h.auto_apply !== false);
      regCount = activeHolidays.filter((h) => h.holiday_type === 'REGULAR').length;
      specCount = activeHolidays.filter((h) => h.holiday_type === 'SPECIAL').length;
      paidCount = activeHolidays.filter((h) => h.holiday_type === 'PAID_HOLIDAY').length;
    }

    let nextRecId = Math.max(0, ...(store.records || []).map((r) => Number(r.id) || 0)) + 1;
    const activeEmps = (store.employees || []).filter((e) => e.is_active !== false && e.site_id);
    activeEmps.forEach((emp) => {
      const site = (store.sites || []).find((s) => Number(s.id) === Number(emp.site_id));
      const base = computeRecordFormulas(
        {
          id: nextRecId++,
          period_id: newPeriod.id,
          period_covered: newPeriod.period_covered,
          site_id: emp.site_id,
          site_name: site ? `${site.code} ${site.name}` : '',
          employee_id: emp.id,
          employee_name: emp.full_name,
          employee_role: emp.role || 'Worker',
          payment_method: emp.payment_method || 'GCASH',
          daily_rate: emp.daily_rate || 620,
          days_worked: 5,
          ot_hours: 0,
          reg_holiday_days: regCount,
          spec_holiday_days: specCount,
          paid_holiday_days: paidCount,
          gcash_charge:
            emp.payment_method === 'GCASH' && emp.has_gcash_charge !== false
              ? cfg.gcash_charge_default
              : 0,
          total_office_vale: emp.total_office_vale || 0,
          office_vale_deduction: emp.default_office_vale_deduction || 0,
          sss_contribution: emp.has_sss ? cfg.sss_contribution_default : 0,
          phic_contribution: emp.has_phic !== false ? cfg.phic_contribution_default : 0,
          hdmf_contribution: emp.has_hdmf ? cfg.hdmf_contribution_default : 0,
          sss_salary_loan: emp.sss_salary_loan || 0,
          sss_calamity_loan: emp.sss_calamity_loan || 0,
          sss_emergency_loan: emp.sss_emergency_loan || 0,
          sss_restructured: emp.sss_restructured || 0,
          sss_condonation: emp.sss_condonation || 0,
          hdmf_mpl: emp.hdmf_mpl || 0,
          hdmf_cl: emp.hdmf_cl || 0,
          abuloy: cfg.abuloy_default || 0,
          is_signed: false,
          remarks: '',
        },
        cfg
      );
      store.records.push(base);
    });
  }

  store.periods = [newPeriod, ...(store.periods || [])];
  saveLocalStore(store);
  return { period: newPeriod };
}

export async function updatePeriodApi(periodId, payload) {
  const remote = await tryFetch(`/periods/${periodId}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (remote && remote.period) return remote;

  const store = loadLocalStore();
  let updated = null;
  store.periods = (store.periods || []).map((p) => {
    if (Number(p.id) !== Number(periodId)) return p;
    updated = { ...p, ...payload };
    return updated;
  });
  saveLocalStore(store);
  return { period: updated };
}

export async function deletePeriodApi(periodId) {
  const remote = await tryFetch(`/periods/${periodId}/`, {
    method: 'DELETE',
  });
  if (remote && remote.deleted) return remote;

  const store = loadLocalStore();
  store.periods = (store.periods || []).filter((p) => Number(p.id) !== Number(periodId));
  store.records = (store.records || []).filter((r) => Number(r.period_id) !== Number(periodId));
  saveLocalStore(store);
  return { deleted: true };
}

export async function fetchThirteenthMonthApi(year = 2026) {
  const remote = await tryFetch(`/thirteenth-month/?year=${encodeURIComponent(year)}`);
  if (remote && Array.isArray(remote.rows)) return remote;

  const store = loadLocalStore();
  const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const targetYear = Number(year) || 2026;
  const periodMap = {};
  const yearPeriods = [];

  (store.periods || []).forEach((p) => {
    const ref = p.end_date || p.start_date || '';
    let pYear = targetYear;
    let pMonth = 11;
    if (ref && /^\d{4}-\d{2}-\d{2}$/.test(ref)) {
      pYear = Number(ref.slice(0, 4));
      pMonth = Number(ref.slice(5, 7));
    }
    if (pYear === targetYear) {
      yearPeriods.push(p);
      periodMap[p.id] = { period: p, month: pMonth };
    }
  });

  const empRecsMap = {};
  (store.records || []).forEach((r) => {
    if (!periodMap[r.period_id]) return;
    if (!empRecsMap[r.employee_id]) empRecsMap[r.employee_id] = [];
    empRecsMap[r.employee_id].push(r);
  });

  const siteLookup = {};
  (store.sites || []).forEach((s) => {
    siteLookup[s.id] = `${s.code} ${s.name}`;
  });

  const rows = (store.employees || [])
    .filter((e) => e.is_active !== false || (empRecsMap[e.id] && empRecsMap[e.id].length > 0))
    .map((emp) => {
      const empRecs = empRecsMap[emp.id] || [];
      const months = new Array(12).fill(0);
      const batches = empRecs.map((r) => {
        const meta = periodMap[r.period_id];
        const mIdx = Math.max(1, Math.min(12, meta?.month || 1)) - 1;
        const netVal = round2(parseFloat(r.net_pay) || 0);
        months[mIdx] = round2(months[mIdx] + netVal);
        return {
          period_id: r.period_id,
          period_covered: meta?.period?.period_covered || r.period_covered || '',
          start_date: meta?.period?.start_date || '',
          end_date: meta?.period?.end_date || '',
          month: mIdx + 1,
          status: meta?.period?.status || 'OPEN',
          site_name: r.site_name || siteLookup[r.site_id] || '',
          net_pay: netVal,
        };
      });
      const totalNet = round2(months.reduce((a, b) => a + b, 0));
      return {
        employee_id: emp.id,
        employee_name: emp.full_name,
        role: emp.role || 'Worker',
        site_id: emp.site_id,
        site_name: siteLookup[emp.site_id] || 'Unassigned',
        months,
        total_net_received: totalNet,
        thirteenth_month_pay: round2(totalNet / 12),
        batches,
      };
    });

  return {
    year: targetYear,
    period_count: yearPeriods.length,
    rows,
  };
}

// ============================================================
// Leave Management APIs (with localStorage fallback)
// ============================================================
const DEFAULT_LEAVE_TYPES = [
  { id: 1, name: 'Sick Leave', code: 'SL', annual_limit_hours: 40, is_paid: true, is_active: true },
  { id: 2, name: 'Vacation Leave', code: 'VL', annual_limit_hours: 40, is_paid: true, is_active: true },
  { id: 3, name: 'Emergency Leave', code: 'EL', annual_limit_hours: 24, is_paid: true, is_active: true },
  { id: 4, name: 'Leave Without Pay', code: 'LWOP', annual_limit_hours: 0, is_paid: false, is_active: true },
];

function ensureLeaveStore(store) {
  if (!Array.isArray(store.leave_types) || store.leave_types.length === 0) {
    store.leave_types = [...DEFAULT_LEAVE_TYPES];
  }
  if (!Array.isArray(store.leave_requests)) {
    store.leave_requests = [];
  }
  return store;
}

async function apiJsonOrThrow(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchLeavesApi(year = new Date().getFullYear()) {
  try {
    const res = await tryFetch(`/leaves/?year=${encodeURIComponent(year)}`);
    if (res && Array.isArray(res.leave_types)) return res;
  } catch {
    // fallback below
  }
  const store = ensureLeaveStore(loadLocalStore());
  saveLocalStore(store);
  const activeTypes = store.leave_types.filter((t) => t.is_active !== false);
  const usedMap = {};
  store.leave_requests
    .filter((r) => r.status === 'APPROVED' && String(r.start_date || '').startsWith(`${year}-`))
    .forEach((r) => {
      const k = `${r.employee_id}_${r.leave_type_id}`;
      usedMap[k] = (usedMap[k] || 0) + (parseFloat(r.hours) || 0);
    });

  const siteLookup = {};
  (store.sites || []).forEach((s) => { siteLookup[s.id] = `${s.code} ${s.name}`; });

  const balances = (store.employees || [])
    .filter((e) => e.is_active !== false)
    .map((emp) => ({
      employee_id: emp.id,
      employee_name: emp.full_name,
      site_name: siteLookup[emp.site_id] || 'Unassigned',
      balances: activeTypes.map((lt) => {
        const used = Math.round((usedMap[`${emp.id}_${lt.id}`] || 0) * 100) / 100;
        const limit = parseFloat(lt.annual_limit_hours) || 0;
        return {
          leave_type_id: lt.id,
          code: lt.code,
          name: lt.name,
          is_paid: lt.is_paid,
          limit_hours: limit,
          used_hours: used,
          remaining_hours: limit > 0 ? Math.max(0, Math.round((limit - used) * 100) / 100) : null,
        };
      }),
    }));

  return {
    year,
    leave_types: activeTypes,
    requests: store.leave_requests,
    balances,
  };
}

export async function createLeaveTypeApi(payload) {
  try {
    return await apiJsonOrThrow('/leave-types/', { method: 'POST', body: JSON.stringify(payload) });
  } catch (err) {
    if (err.message && !err.message.includes('Failed to fetch')) throw err;
    const store = ensureLeaveStore(loadLocalStore());
    const item = { id: Date.now(), ...payload, is_active: true };
    store.leave_types.push(item);
    saveLocalStore(store);
    return { leave_type: item };
  }
}

export async function updateLeaveTypeApi(typeId, payload) {
  try {
    return await apiJsonOrThrow(`/leave-types/${typeId}/`, { method: 'PATCH', body: JSON.stringify(payload) });
  } catch (err) {
    if (err.message && !err.message.includes('Failed to fetch')) throw err;
    const store = ensureLeaveStore(loadLocalStore());
    store.leave_types = store.leave_types.map((t) => (Number(t.id) === Number(typeId) ? { ...t, ...payload } : t));
    saveLocalStore(store);
    return { ok: true };
  }
}

export async function deleteLeaveTypeApi(typeId) {
  try {
    return await apiJsonOrThrow(`/leave-types/${typeId}/`, { method: 'DELETE' });
  } catch (err) {
    if (err.message && !err.message.includes('Failed to fetch')) throw err;
    const store = ensureLeaveStore(loadLocalStore());
    store.leave_types = store.leave_types.map((t) => (Number(t.id) === Number(typeId) ? { ...t, is_active: false } : t));
    saveLocalStore(store);
    return { ok: true };
  }
}

export async function createLeaveRequestApi(payload) {
  try {
    return await apiJsonOrThrow('/leaves/', { method: 'POST', body: JSON.stringify(payload) });
  } catch (err) {
    if (err.message && !err.message.includes('Failed to fetch')) throw err;
    const store = ensureLeaveStore(loadLocalStore());
    const emp = store.employees.find((e) => Number(e.id) === Number(payload.employee_id));
    const lt = store.leave_types.find((t) => Number(t.id) === Number(payload.leave_type_id));
    const site = store.sites.find((s) => Number(s.id) === Number(emp?.site_id));
    const req = {
      id: Date.now(),
      employee_id: emp?.id,
      employee_name: emp?.full_name || 'Employee',
      site_name: site ? `${site.code} ${site.name}` : 'Unassigned',
      leave_type_id: lt?.id,
      leave_type_name: lt?.name || '',
      leave_type_code: lt?.code || '',
      is_paid: lt?.is_paid ?? true,
      start_date: payload.start_date,
      end_date: payload.end_date || payload.start_date,
      hours: parseFloat(payload.hours) || 8,
      status: 'PENDING',
      reason: payload.reason || '',
      created_by: 'hr_staff',
      approved_by: '',
      created_at: new Date().toISOString(),
    };
    store.leave_requests.unshift(req);
    saveLocalStore(store);
    return { request: req };
  }
}

export async function actionLeaveRequestApi(leaveId, action) {
  const method = action === 'delete' ? 'DELETE' : 'POST';
  try {
    return await apiJsonOrThrow(`/leaves/${leaveId}/action/`, {
      method,
      body: method === 'POST' ? JSON.stringify({ action }) : undefined,
    });
  } catch (err) {
    if (err.message && !err.message.includes('Failed to fetch')) throw err;
    const store = ensureLeaveStore(loadLocalStore());
    if (action === 'delete') {
      store.leave_requests = store.leave_requests.filter((r) => Number(r.id) !== Number(leaveId));
    } else {
      store.leave_requests = store.leave_requests.map((r) =>
        Number(r.id) === Number(leaveId)
          ? { ...r, status: action === 'approve' ? 'APPROVED' : 'REJECTED', approved_by: 'admin' }
          : r
      );
    }
    saveLocalStore(store);
    return { ok: true };
  }
}

export async function applyPeriodLeavesApi(periodId) {
  try {
    const res = await apiJsonOrThrow(`/periods/${periodId}/apply-leaves/`, { method: 'POST' });
    if (res?.records) {
      const store = loadLocalStore();
      const map = {};
      res.records.forEach((r) => { map[r.id] = r; });
      store.records = (store.records || []).map((r) => map[r.id] || r);
      saveLocalStore(store);
    }
    return res;
  } catch (err) {
    if (err.message && !err.message.includes('Failed to fetch')) throw err;
    const store = ensureLeaveStore(loadLocalStore());
    const period = (store.periods || []).find((p) => Number(p.id) === Number(periodId));
    if (!period) throw new Error('Payroll period not found.');
    const empHrs = {};
    store.leave_requests
      .filter((r) => r.status === 'APPROVED' && r.is_paid && r.start_date <= period.end_date && r.end_date >= period.start_date)
      .forEach((r) => {
        empHrs[r.employee_id] = (empHrs[r.employee_id] || 0) + (parseFloat(r.hours) || 0);
      });
    let updatedCount = 0;
    store.records = (store.records || []).map((r) => {
      if (Number(r.period_id) !== Number(periodId)) return r;
      const hrs = empHrs[r.employee_id] || 0;
      if ((parseFloat(r.leave_hours) || 0) !== hrs) updatedCount += 1;
      return computeRecordFormulas({ ...r, leave_hours: hrs }, store.benefit_config);
    });
    saveLocalStore(store);
    return { ok: true, updated_count: updatedCount, matched_employees: Object.keys(empHrs).length, records: store.records.filter((r) => Number(r.period_id) === Number(periodId)) };
  }
}

export async function fetchBackupRestoreApi() {
  return await apiJsonOrThrow('/backup-restore/', { method: 'GET' });
}

export async function backupRestoreActionApi(payload) {
  return await apiJsonOrThrow('/backup-restore/action/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

async function triggerBackupDownload(format) {
  const res = await fetch(`${API_BASE}/backup-restore/download/?format=${encodeURIComponent(format)}`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Download failed (${res.status})`);
  }
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match ? match[1] : `gf_fabian_payroll_db_backup_${new Date().toISOString().slice(0, 10)}.${format}`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return filename;
}

export async function downloadDatabaseBackupApi() {
  const jsonFile = await triggerBackupDownload('json');
  await new Promise((r) => setTimeout(r, 300));
  const sqlFile = await triggerBackupDownload('sql');
  return { jsonFile, sqlFile };
}
