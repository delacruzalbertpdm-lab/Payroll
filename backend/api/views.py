import io
import json
from decimal import Decimal
from datetime import datetime, timedelta
from django.core.management import call_command
from django.db import connection
from django.http import JsonResponse, HttpResponse
from django.views.decorators.csrf import csrf_exempt
from django.utils import timezone
from .models import (
    Site, BenefitConfig, Employee, PayrollPeriod,
    PayrollRecord, Holiday, UserProfile, AuditLog,
    LeaveType, LeaveRequest
)
from .seed import seed_initial_data
import json

from django.http import JsonResponse
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.views.decorators.csrf import ensure_csrf_cookie, csrf_protect

def to_float(val):
    if val is None:
        return 0.0
    return float(val)


def to_dec(val, default='0.00'):
    if val is None or val == '':
        return Decimal(default)
    try:
        return Decimal(str(val))
    except Exception:
        return Decimal(default)

def create_audit_log(request, action, details=''):
    if request.user.is_authenticated:
        AuditLog.objects.create(
            user=request.user,
            action=action,
            details=details
        )

def serialize_site(s):
    return {
        'id': s.id,
        'code': s.code,
        'name': s.name,
        'full_title': f"{s.code} {s.name}".strip(),
        'project_in_charge': s.project_in_charge,
        'location': s.location,
        'is_active': s.is_active,
        'employee_count': s.employees.filter(is_active=True).count(),
    }


def serialize_benefit_config(cfg):
    return {
        'sss_contribution_default': to_float(cfg.sss_contribution_default),
        'phic_contribution_default': to_float(cfg.phic_contribution_default),
        'hdmf_contribution_default': to_float(cfg.hdmf_contribution_default),
        'gcash_charge_default': to_float(cfg.gcash_charge_default),
        'sss_rate_default': to_float(cfg.sss_rate_default),
        'abuloy_default': to_float(cfg.abuloy_default),
        'ot_hourly_multiplier': to_float(cfg.ot_hourly_multiplier),
        'night_diff_multiplier': to_float(cfg.night_diff_multiplier),
        'rest_day_multiplier': to_float(cfg.rest_day_multiplier),
        'rest_day_ot_multiplier': to_float(cfg.rest_day_ot_multiplier),
        'reg_holiday_multiplier': to_float(cfg.reg_holiday_multiplier),
        'reg_holiday_ot_multiplier': to_float(cfg.reg_holiday_ot_multiplier),
        'spec_holiday_multiplier': to_float(cfg.spec_holiday_multiplier),
        'spec_holiday_ot_multiplier': to_float(cfg.spec_holiday_ot_multiplier),
    }


def serialize_employee(e):
    return {
        'id': e.id,
        'full_name': e.full_name,
        'role': e.role,
        'site_id': e.site_id,
        'site_name': f"{e.site.code} {e.site.name}" if e.site else 'Unassigned',
        'daily_rate': to_float(e.daily_rate),
        'payment_method': e.payment_method,
        'gcash_number': e.gcash_number,
        'total_office_vale': to_float(e.total_office_vale),
        'default_office_vale_deduction': to_float(e.default_office_vale_deduction),
        'has_sss': e.has_sss,
        'has_phic': e.has_phic,
        'has_hdmf': e.has_hdmf,
        'has_gcash_charge': e.has_gcash_charge,
        'sss_salary_loan': to_float(e.sss_salary_loan),
        'sss_calamity_loan': to_float(e.sss_calamity_loan),
        'sss_emergency_loan': to_float(e.sss_emergency_loan),
        'sss_restructured': to_float(e.sss_restructured),
        'sss_condonation': to_float(e.sss_condonation),
        'hdmf_mpl': to_float(e.hdmf_mpl),
        'hdmf_cl': to_float(e.hdmf_cl),
        'is_active': e.is_active,
    }


def serialize_period(p):
    recs = list(p.records.all())
    total_gross = sum(to_float(r.gross_pay) for r in recs)
    total_net = sum(to_float(r.net_pay) for r in recs)
    signed_count = sum(1 for r in recs if r.is_signed)
    active_count = sum(1 for r in recs if to_float(r.days_worked) > 0)
    return {
        'id': p.id,
        'period_covered': p.period_covered,
        'start_date': p.start_date.isoformat() if p.start_date else '',
        'end_date': p.end_date.isoformat() if p.end_date else '',
        'status': p.status,
        'finance_note': p.finance_note,
        'prepared_by': p.prepared_by,
        'record_count': len(recs),
        'active_count': active_count,
        'signed_count': signed_count,
        'total_gross': round(total_gross, 2),
        'total_net': round(total_net, 2),
        'created_at': p.created_at.isoformat() if getattr(p, 'created_at', None) else '',
    }


def serialize_record(r):
    return {
        'id': r.id,
        'period_id': r.period_id,
        'period_covered': r.period.period_covered,
        'site_id': r.site_id,
        'site_code': r.site.code,
        'site_name': f"{r.site.code} {r.site.name}",
        'employee_id': r.employee_id,
        'employee_name': r.employee.full_name,
        'employee_role': r.employee.role,
        'payment_method': r.payment_method,
        'daily_rate': to_float(r.daily_rate),
        'days_worked': to_float(r.days_worked),
        'regular_amount': to_float(r.regular_amount),
        'ot_hours': to_float(r.ot_hours),
        'ot_amount': to_float(r.ot_amount),
        'is_night_shift': r.is_night_shift,
        'night_diff_hours': to_float(r.night_diff_hours),
        'night_diff_amount': to_float(r.night_diff_amount),
        'rest_day_days': to_float(r.rest_day_days),
        'rest_day_amount': to_float(r.rest_day_amount),
        'rest_day_ot_hours': to_float(r.rest_day_ot_hours),
        'rest_day_ot_amount': to_float(r.rest_day_ot_amount),
        'reg_holiday_days': to_float(r.reg_holiday_days),
        'reg_holiday_amount': to_float(r.reg_holiday_amount),
        'reg_holiday_ot_hours': to_float(r.reg_holiday_ot_hours),
        'reg_holiday_ot_amount': to_float(r.reg_holiday_ot_amount),
        'spec_holiday_days': to_float(r.spec_holiday_days),
        'spec_holiday_amount': to_float(r.spec_holiday_amount),
        'spec_holiday_ot_hours': to_float(r.spec_holiday_ot_hours),
        'spec_holiday_ot_amount': to_float(r.spec_holiday_ot_amount),
        'paid_holiday_days': to_float(r.paid_holiday_days),
        'paid_holiday_amount': to_float(r.paid_holiday_amount),
        'leave_hours': to_float(r.leave_hours),
        'leave_pay': to_float(r.leave_pay),
        'sss_rate': to_float(r.sss_rate),
        'gcash_charge': to_float(r.gcash_charge),
        'gross_pay': to_float(r.gross_pay),
        'total_office_vale': to_float(r.total_office_vale),
        'office_vale_deduction': to_float(r.office_vale_deduction),
        'office_vale_balance': to_float(r.office_vale_balance),
        'sss_contribution': to_float(r.sss_contribution),
        'sss_salary_loan': to_float(r.sss_salary_loan),
        'sss_calamity_loan': to_float(r.sss_calamity_loan),
        'sss_emergency_loan': to_float(r.sss_emergency_loan),
        'sss_restructured': to_float(r.sss_restructured),
        'sss_condonation': to_float(r.sss_condonation),
        'hdmf_contribution': to_float(r.hdmf_contribution),
        'hdmf_mpl': to_float(r.hdmf_mpl),
        'hdmf_cl': to_float(r.hdmf_cl),
        'phic_contribution': to_float(r.phic_contribution),
        'abuloy': to_float(r.abuloy),
        'site_vale': to_float(r.site_vale),
        'corpo': to_float(r.corpo),
        'others': to_float(r.others),
        'total_deductions': to_float(r.total_deductions),
        'net_pay': to_float(r.net_pay),
        'is_signed': r.is_signed,
        'remarks': r.remarks,
    }


@csrf_exempt
def bootstrap_view(request):
    from .seed import ensure_default_holidays
    seed_initial_data(force=False)
    ensure_default_holidays()
    sites = [serialize_site(s) for s in Site.objects.filter(is_deleted=False)]
    cfg = serialize_benefit_config(BenefitConfig.get_solo())
    employees = [serialize_employee(e) for e in Employee.objects.filter(is_deleted=False).select_related('site')]
    periods = [serialize_period(p) for p in PayrollPeriod.objects.filter(is_deleted=False)]
    holidays = [
        {
            'id': h.id,
            'date': h.date.isoformat(),
            'name': h.name,
            'holiday_type': h.holiday_type,
            'auto_apply': h.auto_apply,
        }
        for h in Holiday.objects.filter(is_deleted=False)
    ]
    active_period_id = periods[0]['id'] if periods else None

    return JsonResponse({
        'sites': sites,
        'benefit_config': cfg,
        'employees': employees,
        'periods': periods,
        'holidays': holidays,
        'active_period_id': active_period_id,
    })



@csrf_exempt
def sites_view(request, site_id=None):
    if request.method == 'GET':
        return JsonResponse({'sites': [serialize_site(s) for s in Site.objects.filter(is_deleted=False)]})

    if request.method == 'POST':
        data = json.loads(request.body)
        site = Site.objects.create(
            code=data.get('code', '').strip().upper(),
            name=data.get('name', '').strip().upper(),
            project_in_charge=data.get('project_in_charge', '').strip(),
            location=data.get('location', '').strip(),
            is_active=data.get('is_active', True),
        )

        create_audit_log(
            request,
            'Added Site',
            f'Added site: {site.code} {site.name}'
        )

        return JsonResponse({'site': serialize_site(site)}, status=201)

    if request.method in ('PUT', 'PATCH') and site_id:
        data = json.loads(request.body)
        site = Site.objects.get(pk=site_id)
        changes = []

        if 'code' in data:
            new_val = data['code'].strip().upper()
            if new_val != site.code:
                changes.append(f"code: {site.code} -> {new_val}")
            site.code = new_val
        if 'name' in data:
            new_val = data['name'].strip().upper()
            if new_val != site.name:
                changes.append(f"name: {site.name} -> {new_val}")
            site.name = new_val
        if 'project_in_charge' in data:
            new_val = data['project_in_charge'].strip()
            if new_val != site.project_in_charge:
                changes.append(f"in-charge: {site.project_in_charge} -> {new_val}")
            site.project_in_charge = new_val
        if 'location' in data:
            new_val = data['location'].strip()
            if new_val != site.location:
                changes.append(f"location: {site.location} -> {new_val}")
            site.location = new_val
        if 'is_active' in data:
            new_val = bool(data['is_active'])
            if new_val != site.is_active:
                changes.append(f"active: {site.is_active} -> {new_val}")
            site.is_active = new_val

        site.save()

        change_summary = f" ({', '.join(changes)})" if changes else ""
        create_audit_log(
            request,
            'Updated Site',
            f'Site [{site.code} {site.name}]{change_summary}'
        )

        return JsonResponse({'site': serialize_site(site)})

    if request.method == 'DELETE' and site_id:
        site = Site.objects.filter(pk=site_id).first()

        if not site:
            return JsonResponse({'error': 'Site not found'}, status=404)

        site_name = f'{site.code} {site.name}'
        site.is_deleted = True
        site.deleted_at = timezone.now()
        site.deleted_by = request.user.username if request.user.is_authenticated else 'system'
        site.save()

        create_audit_log(
            request,
            'Archived Site',
            f'Moved site to Backup & Restore: {site_name}'
        )

        return JsonResponse({'deleted': True})

    return JsonResponse({'error': 'Method not allowed'}, status=405)


@csrf_exempt
def employees_view(request, emp_id=None):
    if request.method == 'GET':
        return JsonResponse({
            'employees': [
                serialize_employee(e)
                for e in Employee.objects.filter(is_deleted=False).select_related('site')
            ]
        })

    if request.method == 'POST':
        data = json.loads(request.body)
        site_id = data.get('site_id') or None

        emp = Employee.objects.create(
            full_name=data.get('full_name', '').strip(),
            role=data.get('role', 'Site Worker').strip(),
            site_id=site_id,
            daily_rate=to_dec(data.get('daily_rate', 620)),
            payment_method=data.get('payment_method', 'GCASH'),
            gcash_number=data.get('gcash_number', '').strip(),
            total_office_vale=to_dec(data.get('total_office_vale', 0)),
            default_office_vale_deduction=to_dec(data.get('default_office_vale_deduction', 0)),
            has_sss=bool(data.get('has_sss', False)),
            has_phic=bool(data.get('has_phic', True)),
            has_hdmf=bool(data.get('has_hdmf', False)),
            has_gcash_charge=bool(data.get('has_gcash_charge', data.get('payment_method', 'GCASH') == 'GCASH')),
            sss_salary_loan=to_dec(data.get('sss_salary_loan', 0)),
            sss_calamity_loan=to_dec(data.get('sss_calamity_loan', 0)),
            sss_emergency_loan=to_dec(data.get('sss_emergency_loan', 0)),
            sss_restructured=to_dec(data.get('sss_restructured', 0)),
            sss_condonation=to_dec(data.get('sss_condonation', 0)),
            hdmf_mpl=to_dec(data.get('hdmf_mpl', 0)),
            hdmf_cl=to_dec(data.get('hdmf_cl', 0)),
            is_active=bool(data.get('is_active', True)),
        )

        if data.get('add_to_active_period') and emp.site_id:
            active_period = PayrollPeriod.objects.first()

            if active_period:
                cfg = BenefitConfig.get_solo()

                PayrollRecord.objects.create(
                    period=active_period,
                    site_id=emp.site_id,
                    employee=emp,
                    payment_method=emp.payment_method,
                    daily_rate=emp.daily_rate,
                    days_worked=to_dec(data.get('initial_days_worked', 0)),
                    ot_hours=to_dec(data.get('initial_ot_hours', 0)),
                    gcash_charge=cfg.gcash_charge_default if (emp.payment_method == 'GCASH' and emp.has_gcash_charge) else Decimal('0.00'),
                    total_office_vale=emp.total_office_vale,
                    office_vale_deduction=emp.default_office_vale_deduction,
                    sss_contribution=cfg.sss_contribution_default if emp.has_sss else Decimal('0.00'),
                    phic_contribution=cfg.phic_contribution_default if emp.has_phic else Decimal('0.00'),
                    hdmf_contribution=cfg.hdmf_contribution_default if emp.has_hdmf else Decimal('0.00'),
                    sss_salary_loan=emp.sss_salary_loan,
                    sss_calamity_loan=emp.sss_calamity_loan,
                    sss_emergency_loan=emp.sss_emergency_loan,
                    sss_restructured=emp.sss_restructured,
                    sss_condonation=emp.sss_condonation,
                    hdmf_mpl=emp.hdmf_mpl,
                    hdmf_cl=emp.hdmf_cl,
                )

        create_audit_log(
            request,
            'Added Employee',
            f'Added employee: {emp.full_name}'
        )

        return JsonResponse({'employee': serialize_employee(emp)}, status=201)

    if request.method in ('PUT', 'PATCH') and emp_id:
        data = json.loads(request.body)
        emp = Employee.objects.get(pk=emp_id)

        for field in ['full_name', 'role', 'payment_method', 'gcash_number']:
            if field in data:
                setattr(emp, field, str(data[field]).strip())

        if 'site_id' in data:
            emp.site_id = data['site_id'] or None

        for dec_field in [
            'daily_rate', 'total_office_vale', 'default_office_vale_deduction',
            'sss_salary_loan', 'sss_calamity_loan', 'sss_emergency_loan',
            'sss_restructured', 'sss_condonation', 'hdmf_mpl', 'hdmf_cl'
        ]:
            if dec_field in data:
                setattr(emp, dec_field, to_dec(data[dec_field]))

        for bool_field in ['has_sss', 'has_phic', 'has_hdmf', 'has_gcash_charge', 'is_active']:
            if bool_field in data:
                setattr(emp, bool_field, bool(data[bool_field]))

        emp.save()

        # Sync updated rate, payment method, or Office Vale to OPEN payroll records
        if any(k in data for k in ('daily_rate', 'payment_method', 'total_office_vale', 'default_office_vale_deduction')):
            open_recs = PayrollRecord.objects.filter(employee=emp, period__status='OPEN')
            for rec in open_recs:
                if 'daily_rate' in data:
                    rec.daily_rate = emp.daily_rate
                if 'payment_method' in data:
                    rec.payment_method = emp.payment_method
                if 'total_office_vale' in data:
                    rec.total_office_vale = emp.total_office_vale
                if 'default_office_vale_deduction' in data:
                    rec.office_vale_deduction = emp.default_office_vale_deduction
                rec.save()

        create_audit_log(
            request,
            'Updated Employee',
            f'Updated employee: {emp.full_name}'
        )

        return JsonResponse({'employee': serialize_employee(emp)})

    if request.method == 'DELETE' and emp_id:
        emp = Employee.objects.filter(pk=emp_id).first()

        if not emp:
            return JsonResponse({'error': 'Employee not found'}, status=404)

        employee_name = emp.full_name
        emp.is_deleted = True
        emp.deleted_at = timezone.now()
        emp.deleted_by = request.user.username if request.user.is_authenticated else 'system'
        emp.save()

        create_audit_log(
            request,
            'Archived Employee',
            f'Moved employee to Backup & Restore: {employee_name}'
        )

        return JsonResponse({'deleted': True})

    return JsonResponse({'error': 'Method not allowed'}, status=405)


@csrf_exempt
def benefits_view(request):
    if request.method == 'GET':
        cfg = BenefitConfig.get_solo()
        return JsonResponse({
            'benefit_config': serialize_benefit_config(cfg)
        })

    if request.method in ('PUT', 'PATCH', 'POST'):
        data = json.loads(request.body)
        cfg = BenefitConfig.get_solo()

        fields = [
            'sss_contribution_default',
            'phic_contribution_default',
            'hdmf_contribution_default',
            'gcash_charge_default',
            'sss_rate_default',
            'abuloy_default',
            'ot_hourly_multiplier',
            'night_diff_multiplier',
            'rest_day_multiplier',
            'rest_day_ot_multiplier',
            'reg_holiday_multiplier',
            'reg_holiday_ot_multiplier',
            'spec_holiday_multiplier',
            'spec_holiday_ot_multiplier',
        ]

        for field in fields:
            if field in data:
                setattr(cfg, field, to_dec(data[field]))

        cfg.save()

        create_audit_log(
            request,
            'Updated Benefits',
            'Updated benefit configuration.'
        )

        return JsonResponse({
            'benefit_config': serialize_benefit_config(cfg)
        })

    return JsonResponse({'error': 'Method not allowed'}, status=405)


@csrf_exempt
@csrf_exempt
def periods_view(request, period_id=None):
    if request.method == 'GET':
        return JsonResponse({'periods': [serialize_period(p) for p in PayrollPeriod.objects.filter(is_deleted=False)]})

    if request.method == 'POST':
        data = json.loads(request.body)
        start_d = None
        end_d = None
        if data.get('start_date'):
            start_d = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
        if data.get('end_date'):
            end_d = datetime.strptime(data['end_date'], '%Y-%m-%d').date()

        period = PayrollPeriod.objects.create(
            period_covered=data.get('period_covered', 'NEW PAYROLL PERIOD').strip().upper(),
            start_date=start_d,
            end_date=end_d,
            status='OPEN',
            finance_note=data.get(
                'finance_note',
                'NOTE: HINDI NI-DISBURSE, PAPALITAN NI BOSS SAKIN NG CHEQUE ENCASHMENT EVERY LAST WEEK OF THE MONTH'
            ),
            prepared_by=data.get('prepared_by', 'Payroll Admin'),
        )

        # Auto-generate template rows for all active employees assigned to sites
        if data.get('auto_populate_employees', True):
            cfg = BenefitConfig.get_solo()
            reg_count = 0
            spec_count = 0
            paid_count = 0
            if data.get('auto_apply_holidays', True) and start_d and end_d:
                active_holidays = [
                    h for h in Holiday.objects.filter(auto_apply=True)
                    if start_d <= h.date <= end_d
                ]
                reg_count = sum(1 for h in active_holidays if h.holiday_type == 'REGULAR')
                spec_count = sum(1 for h in active_holidays if h.holiday_type == 'SPECIAL')
                paid_count = sum(1 for h in active_holidays if h.holiday_type == 'PAID_HOLIDAY')

            for emp in Employee.objects.filter(is_active=True, site__isnull=False):
                PayrollRecord.objects.create(
                    period=period,
                    site=emp.site,
                    employee=emp,
                    payment_method=emp.payment_method,
                    daily_rate=emp.daily_rate,
                    days_worked=Decimal('5.00'),
                    ot_hours=Decimal('0.00'),
                    reg_holiday_days=Decimal(str(reg_count)),
                    spec_holiday_days=Decimal(str(spec_count)),
                    paid_holiday_days=Decimal(str(paid_count)),
                    gcash_charge=cfg.gcash_charge_default if (emp.payment_method == 'GCASH' and emp.has_gcash_charge) else Decimal('0.00'),
                    total_office_vale=emp.total_office_vale,
                    office_vale_deduction=emp.default_office_vale_deduction,
                    sss_contribution=cfg.sss_contribution_default if emp.has_sss else Decimal('0.00'),
                    phic_contribution=cfg.phic_contribution_default if emp.has_phic else Decimal('0.00'),
                    hdmf_contribution=cfg.hdmf_contribution_default if emp.has_hdmf else Decimal('0.00'),
                    sss_salary_loan=emp.sss_salary_loan,
                    sss_calamity_loan=emp.sss_calamity_loan,
                    sss_emergency_loan=emp.sss_emergency_loan,
                    sss_restructured=emp.sss_restructured,
                    sss_condonation=emp.sss_condonation,
                    hdmf_mpl=emp.hdmf_mpl,
                    hdmf_cl=emp.hdmf_cl,
                    abuloy=cfg.abuloy_default,
                )

        create_audit_log(
            request,
            'Added Payroll Period',
            f'Created payroll cutoff batch: {period.period_covered}'
        )

        return JsonResponse({'period': serialize_period(period)}, status=201)

    if period_id is not None and request.method in ('PUT', 'PATCH'):
        period = PayrollPeriod.objects.get(pk=period_id)
        data = json.loads(request.body)
        if 'period_covered' in data and data['period_covered']:
            period.period_covered = data['period_covered'].strip().upper()
        if 'start_date' in data:
            period.start_date = (
                datetime.strptime(data['start_date'], '%Y-%m-%d').date()
                if data['start_date'] else None
            )
        if 'end_date' in data:
            period.end_date = (
                datetime.strptime(data['end_date'], '%Y-%m-%d').date()
                if data['end_date'] else None
            )
        if 'status' in data and data['status'] in ('OPEN', 'APPROVED', 'RELEASED'):
            period.status = data['status']
        if 'finance_note' in data:
            period.finance_note = data['finance_note']
        if 'prepared_by' in data:
            period.prepared_by = data['prepared_by']
        period.save()

        create_audit_log(
            request,
            'Updated Payroll Period',
            f'Updated cutoff batch {period.period_covered} (Status: {period.status})'
        )
        return JsonResponse({'period': serialize_period(period)})

    if period_id is not None and request.method == 'DELETE':
        period = PayrollPeriod.objects.get(pk=period_id)
        label = period.period_covered
        period.is_deleted = True
        period.deleted_at = timezone.now()
        period.deleted_by = request.user.username if request.user.is_authenticated else 'system'
        period.save()
        create_audit_log(
            request,
            'Archived Payroll Period',
            f'Moved cutoff batch to Backup & Restore: {label}'
        )
        return JsonResponse({'deleted': True})

    return JsonResponse({'error': 'Method not allowed'}, status=405)


def build_summary_for_period(period):
    records = list(PayrollRecord.objects.filter(period=period, is_deleted=False).select_related('site', 'employee'))
    sites = list(Site.objects.filter(is_deleted=False))

    def summarize_by_method(method):
        rows = []
        totals = {
            'employee_count': 0,
            'man_hours_days': 0.0,
            'man_hours_ot': 0.0,
            'reg_holiday_hours': 0.0,
            'spec_holiday_hours': 0.0,
            'gross_pay': 0.0,
            'office_vale_deduction': 0.0,
            'sss_contribution': 0.0,
            'sss_salary_loan': 0.0,
            'sss_calamity_loan': 0.0,
            'sss_emergency_loan': 0.0,
            'sss_restructured': 0.0,
            'sss_condonation': 0.0,
            'hdmf_contribution': 0.0,
            'hdmf_mpl': 0.0,
            'hdmf_cl': 0.0,
            'phic_contribution': 0.0,
            'abuloy': 0.0,
            'site_vale': 0.0,
            'corpo': 0.0,
            'others': 0.0,
            'total_deductions': 0.0,
            'net_pay': 0.0,
            'deducted_to_gcash': 0.0,
        }

        for site in sites:
            site_recs = [r for r in records if r.site_id == site.id and r.payment_method == method]
            if not site_recs:
                continue

            # In the Excel, No. of Employees counts workers with regular days > 0 (or total rows if cash)
            emp_with_days = sum(1 for r in site_recs if r.days_worked > 0)
            man_hours_days = sum(to_float(r.days_worked) * 8.0 for r in site_recs)
            man_hours_ot = sum(to_float(r.ot_hours) for r in site_recs)
            reg_holiday_hours = sum(to_float(r.reg_holiday_days) * 8.0 for r in site_recs)
            spec_holiday_hours = sum(to_float(r.spec_holiday_days) * 8.0 for r in site_recs)
            gross = sum(to_float(r.gross_pay) for r in site_recs)
            office_vale = sum(to_float(r.office_vale_deduction) for r in site_recs)
            sss_c = sum(to_float(r.sss_contribution) for r in site_recs)
            sss_sl = sum(to_float(r.sss_salary_loan) for r in site_recs)
            sss_cl = sum(to_float(r.sss_calamity_loan) for r in site_recs)
            sss_el = sum(to_float(r.sss_emergency_loan) for r in site_recs)
            sss_res = sum(to_float(r.sss_restructured) for r in site_recs)
            sss_con = sum(to_float(r.sss_condonation) for r in site_recs)
            hdmf_c = sum(to_float(r.hdmf_contribution) for r in site_recs)
            hdmf_mpl = sum(to_float(r.hdmf_mpl) for r in site_recs)
            hdmf_cl = sum(to_float(r.hdmf_cl) for r in site_recs)
            phic_c = sum(to_float(r.phic_contribution) for r in site_recs)
            abuloy = sum(to_float(r.abuloy) for r in site_recs)
            site_vale = sum(to_float(r.site_vale) for r in site_recs)
            corpo = sum(to_float(r.corpo) for r in site_recs)
            others = sum(to_float(r.others) for r in site_recs)
            tot_ded = sum(to_float(r.total_deductions) for r in site_recs)
            net = sum(to_float(r.net_pay) for r in site_recs)
            deducted_gcash = gross - office_vale

            row = {
                'site_id': site.id,
                'project_name': f"{site.code} {site.name}",
                'employee_count': emp_with_days,
                'total_rows': len(site_recs),
                'man_hours_days': round(man_hours_days, 2),
                'man_hours_ot': round(man_hours_ot, 2),
                'reg_holiday_hours': round(reg_holiday_hours, 2),
                'spec_holiday_hours': round(spec_holiday_hours, 2),
                'gross_pay': round(gross, 2),
                'office_vale_deduction': round(office_vale, 2),
                'sss_contribution': round(sss_c, 2),
                'sss_salary_loan': round(sss_sl, 2),
                'sss_calamity_loan': round(sss_cl, 2),
                'sss_emergency_loan': round(sss_el, 2),
                'sss_restructured': round(sss_res, 2),
                'sss_condonation': round(sss_con, 2),
                'hdmf_contribution': round(hdmf_c, 2),
                'hdmf_mpl': round(hdmf_mpl, 2),
                'hdmf_cl': round(hdmf_cl, 2),
                'phic_contribution': round(phic_c, 2),
                'abuloy': round(abuloy, 2),
                'site_vale': round(site_vale, 2),
                'corpo': round(corpo, 2),
                'others': round(others, 2),
                'total_deductions': round(tot_ded, 2),
                'net_pay': round(net, 2),
                'deducted_to_gcash': round(deducted_gcash, 2),
            }
            rows.append(row)

            for k in totals:
                totals[k] = round(totals[k] + row[k], 2)

        return {'rows': rows, 'totals': totals}

    return {
        'gcash': summarize_by_method('GCASH'),
        'cash': summarize_by_method('CASH'),
    }


@csrf_exempt
def _sync_approved_leaves_for_period(period):
    if not period or period.status == 'RELEASED' or not period.start_date or not period.end_date:
        return 0, 0
    approved_leaves = LeaveRequest.objects.filter(
        status='APPROVED',
        leave_type__is_paid=True,
        start_date__lte=period.end_date,
        end_date__gte=period.start_date,
    ).select_related('leave_type', 'employee')

    emp_leave_hours = {}
    for lr in approved_leaves:
        total_days = max(1, (lr.end_date - lr.start_date).days + 1)
        overlap_start = max(lr.start_date, period.start_date)
        overlap_end = min(lr.end_date, period.end_date)
        overlap_days = max(0, (overlap_end - overlap_start).days + 1)
        if overlap_days <= 0:
            continue
        applied_hrs = (to_dec(lr.hours) * Decimal(overlap_days) / Decimal(total_days)).quantize(Decimal('0.01'))
        emp_leave_hours[lr.employee_id] = emp_leave_hours.get(lr.employee_id, Decimal('0.00')) + applied_hrs

    records = PayrollRecord.objects.filter(period=period).select_related('employee', 'site', 'period')
    updated_count = 0
    for rec in records:
        new_hrs = emp_leave_hours.get(rec.employee_id, Decimal('0.00'))
        if rec.leave_hours != new_hrs:
            rec.leave_hours = new_hrs
            rec.save()
            updated_count += 1

    return updated_count, len(emp_leave_hours)


def payroll_detail_view(request, period_id):
    period = PayrollPeriod.objects.get(pk=period_id)
    if period.status == 'OPEN':
        _sync_approved_leaves_for_period(period)
    records = [
        serialize_record(r)
        for r in PayrollRecord.objects.filter(period=period, is_deleted=False).select_related('site', 'employee', 'period')
    ]
    summary = build_summary_for_period(period)
    return JsonResponse({
        'period': serialize_period(period),
        'records': records,
        'summary': summary,
    })


@csrf_exempt
def records_view(request, record_id=None):
    if request.method == 'POST':
        data = json.loads(request.body)
        emp = Employee.objects.get(pk=data['employee_id'])
        cfg = BenefitConfig.get_solo()
        pay_method = data.get('payment_method', emp.payment_method)

        rec = PayrollRecord.objects.create(
            period_id=data['period_id'],
            site_id=data['site_id'],
            employee=emp,
            payment_method=pay_method,
            daily_rate=to_dec(data.get('daily_rate', emp.daily_rate)),
            days_worked=to_dec(data.get('days_worked', 0)),
            ot_hours=to_dec(data.get('ot_hours', 0)),
            night_diff_hours=to_dec(data.get('night_diff_hours', 0)),
            rest_day_days=to_dec(data.get('rest_day_days', 0)),
            rest_day_ot_hours=to_dec(data.get('rest_day_ot_hours', 0)),
            reg_holiday_days=to_dec(data.get('reg_holiday_days', 0)),
            reg_holiday_ot_hours=to_dec(data.get('reg_holiday_ot_hours', 0)),
            spec_holiday_days=to_dec(data.get('spec_holiday_days', 0)),
            spec_holiday_ot_hours=to_dec(data.get('spec_holiday_ot_hours', 0)),
            sss_rate=to_dec(data.get('sss_rate', cfg.sss_rate_default)),
            gcash_charge=to_dec(
                data.get(
                    'gcash_charge',
                    cfg.gcash_charge_default if (pay_method == 'GCASH' and emp.has_gcash_charge) else 0
                )
            ),
            total_office_vale=to_dec(data.get('total_office_vale', emp.total_office_vale)),
            office_vale_deduction=to_dec(data.get('office_vale_deduction', emp.default_office_vale_deduction)),
            sss_contribution=to_dec(data.get('sss_contribution', cfg.sss_contribution_default if emp.has_sss else 0)),
            sss_salary_loan=to_dec(data.get('sss_salary_loan', emp.sss_salary_loan)),
            sss_calamity_loan=to_dec(data.get('sss_calamity_loan', emp.sss_calamity_loan)),
            sss_emergency_loan=to_dec(data.get('sss_emergency_loan', emp.sss_emergency_loan)),
            sss_restructured=to_dec(data.get('sss_restructured', emp.sss_restructured)),
            sss_condonation=to_dec(data.get('sss_condonation', emp.sss_condonation)),
            hdmf_contribution=to_dec(data.get('hdmf_contribution', cfg.hdmf_contribution_default if emp.has_hdmf else 0)),
            hdmf_mpl=to_dec(data.get('hdmf_mpl', emp.hdmf_mpl)),
            hdmf_cl=to_dec(data.get('hdmf_cl', emp.hdmf_cl)),
            phic_contribution=to_dec(data.get('phic_contribution', cfg.phic_contribution_default if emp.has_phic else 0)),
            abuloy=to_dec(data.get('abuloy', cfg.abuloy_default)),
            site_vale=to_dec(data.get('site_vale', 0)),
            corpo=to_dec(data.get('corpo', 0)),
            others=to_dec(data.get('others', 0)),
            is_signed=bool(data.get('is_signed', True)),
            remarks=data.get('remarks', '').strip(),
                )

        create_audit_log(
            request,
            'Added Payroll Record',
            f'Added payroll record for {emp.full_name} - Period ID: {rec.period_id}'
        )

        return JsonResponse({'record': serialize_record(rec)}, status=201)

    if request.method in ('PUT', 'PATCH') and record_id:
        data = json.loads(request.body)
        rec = PayrollRecord.objects.select_related('site', 'employee', 'period').get(pk=record_id)

        dec_fields = [
            'daily_rate', 'days_worked', 'ot_hours', 'night_diff_hours',
            'rest_day_days', 'rest_day_ot_hours', 'reg_holiday_days', 'reg_holiday_ot_hours',
            'spec_holiday_days', 'spec_holiday_ot_hours', 'paid_holiday_days',
            'sss_rate', 'gcash_charge',
            'total_office_vale', 'office_vale_deduction', 'sss_contribution',
            'sss_salary_loan', 'sss_calamity_loan', 'sss_emergency_loan',
            'sss_restructured', 'sss_condonation', 'hdmf_contribution',
            'hdmf_mpl', 'hdmf_cl', 'phic_contribution', 'abuloy',
            'site_vale', 'corpo', 'others'
        ]
        changes = []
        for f in dec_fields:
            if f in data:
                old_val = getattr(rec, f)
                new_val = to_dec(data[f])
                if old_val != new_val:
                    changes.append(f"{f}: {old_val} -> {new_val}")
                setattr(rec, f, new_val)

        if 'payment_method' in data and data['payment_method'] != rec.payment_method:
            changes.append(f"payment: {rec.payment_method} -> {data['payment_method']}")
            rec.payment_method = data['payment_method']
        if 'site_id' in data and data['site_id'] != rec.site_id:
            changes.append(f"site_id: {rec.site_id} -> {data['site_id']}")
            rec.site_id = data['site_id']
        if 'is_night_shift' in data and bool(data['is_night_shift']) != rec.is_night_shift:
            changes.append(f"night_shift: {rec.is_night_shift} -> {bool(data['is_night_shift'])}")
            rec.is_night_shift = bool(data['is_night_shift'])
        if 'is_signed' in data and bool(data['is_signed']) != rec.is_signed:
            changes.append(f"signed: {rec.is_signed} -> {bool(data['is_signed'])}")
            rec.is_signed = bool(data['is_signed'])
        if 'remarks' in data and str(data['remarks']).strip() != rec.remarks:
            changes.append(f"remarks: '{rec.remarks}' -> '{str(data['remarks']).strip()}'")
            rec.remarks = str(data['remarks']).strip()

        rec.save()

        change_summary = f" | Changes: {', '.join(changes)}" if changes else ""
        create_audit_log(
            request,
            'Updated Payroll Record',
            f'Site [{rec.site.code} {rec.site.name}] - {rec.employee.full_name}{change_summary} (Net: ₱{rec.net_pay})'
        )

        return JsonResponse({'record': serialize_record(rec)})

    
    if request.method == 'DELETE' and record_id:
        rec = PayrollRecord.objects.select_related('employee').filter(pk=record_id).first()

        if not rec:
            return JsonResponse({'error': 'Payroll record not found'}, status=404)

        employee_name = rec.employee.full_name
        period_id = rec.period_id

        rec.is_deleted = True
        rec.deleted_at = timezone.now()
        rec.deleted_by = request.user.username if request.user.is_authenticated else 'system'
        rec.save()

        create_audit_log(
            request,
            'Archived Payroll Record',
            f'Moved payroll record for {employee_name} (Period ID: {period_id}) to Backup & Restore'
        )

        return JsonResponse({'deleted': True})


    return JsonResponse({'error': 'Method not allowed'}, status=405)




@csrf_exempt
def holidays_view(request, holiday_id=None):
    if request.method == 'GET':
        from .seed import ensure_default_holidays
        ensure_default_holidays()
        items = [
            {
                'id': h.id,
                'date': h.date.isoformat(),
                'name': h.name,
                'holiday_type': h.holiday_type,
                'auto_apply': h.auto_apply,
            }
            for h in Holiday.objects.filter(is_deleted=False)
        ]
        return JsonResponse({'holidays': items})

    if request.method == 'POST':
        data = json.loads(request.body)
        d = datetime.strptime(data['date'], '%Y-%m-%d').date()

        holiday, created = Holiday.objects.update_or_create(
            date=d,
            defaults={
                'name': data.get('name', 'Holiday').strip(),
                'holiday_type': data.get('holiday_type', 'REGULAR'),
                'auto_apply': bool(data.get('auto_apply', True)),
                'is_deleted': False,
                'deleted_at': None,
                'deleted_by': '',
            }
        )

        action = 'Added Holiday' if created else 'Updated Holiday'

        create_audit_log(
            request,
            action,
            f'{action}: {holiday.name} - {holiday.date}'
        )

        return JsonResponse({
            'holiday': {
                'id': holiday.id,
                'date': holiday.date.isoformat(),
                'name': holiday.name,
                'holiday_type': holiday.holiday_type,
                'auto_apply': holiday.auto_apply,
            }
        }, status=201)

    if request.method == 'DELETE' and holiday_id:
        holiday = Holiday.objects.filter(pk=holiday_id).first()

        if holiday:
            holiday_name = holiday.name
            holiday_date = holiday.date
            holiday.is_deleted = True
            holiday.deleted_at = timezone.now()
            holiday.deleted_by = request.user.username if request.user.is_authenticated else 'system'
            holiday.save()

            create_audit_log(
                request,
                'Archived Holiday',
                f'Moved holiday to Backup & Restore: {holiday_name} - {holiday_date}'
            )

        return JsonResponse({'deleted': True})

    return JsonResponse({'error': 'Method not allowed'}, status=405)



@csrf_exempt
def apply_holidays_view(request, period_id):
    if request.method != 'POST':
        return JsonResponse({'error': 'Method not allowed'}, status=405)

    period = PayrollPeriod.objects.get(pk=period_id)
    if period.start_date and period.end_date:
        holidays = list(Holiday.objects.filter(
            date__gte=period.start_date,
            date__lte=period.end_date,
            auto_apply=True
        ))
    else:
        holidays = []

    reg_count = sum(1 for h in holidays if h.holiday_type == 'REGULAR')
    spec_count = sum(1 for h in holidays if h.holiday_type == 'SPECIAL')
    paid_count = sum(1 for h in holidays if h.holiday_type == 'PAID_HOLIDAY')

    updated = []
    for rec in PayrollRecord.objects.filter(period=period).select_related('site', 'employee', 'period'):
        if rec.days_worked > 0:
            rec.reg_holiday_days = Decimal(str(reg_count))
            rec.spec_holiday_days = Decimal(str(spec_count))
            rec.paid_holiday_days = Decimal(str(paid_count))
        else:
            rec.reg_holiday_days = Decimal('0.00')
            rec.spec_holiday_days = Decimal('0.00')
            rec.paid_holiday_days = Decimal(str(paid_count))
        rec.save()
        updated.append(serialize_record(rec))

    return JsonResponse({
        'applied_holidays': len(holidays),
        'reg_count': reg_count,
        'spec_count': spec_count,
        'paid_count': paid_count,
        'records': updated,
    })

@ensure_csrf_cookie
def auth_csrf_view(request):
    return JsonResponse({'success': True})




@csrf_protect
def signup_view(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'POST required'}, status=405)

    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Only Admin can create new accounts.'}, status=401)

    requester_profile, _ = UserProfile.objects.get_or_create(
        user=request.user,
        defaults={'role': 'HR_STAFF'}
    )
    if requester_profile.role != 'ADMIN':
        return JsonResponse({'error': 'Admin access required to create accounts.'}, status=403)

    try:
        data = json.loads(request.body)

        username = data.get('username', '').strip()
        password = data.get('password', '')
        confirm_password = data.get('confirm_password', '')
        role = data.get('role', 'HR_STAFF').upper()

        if not username or not password:
            return JsonResponse({'error': 'All fields are required.'}, status=400)

        if len(password) < 8:
            return JsonResponse(
                {'error': 'Password must be at least 8 characters.'},
                status=400
            )

        if password != confirm_password:
            return JsonResponse({'error': 'Passwords do not match.'}, status=400)

        if role not in ['ADMIN', 'HR_STAFF']:
            return JsonResponse({'error': 'Invalid role.'}, status=400)

        if User.objects.filter(username__iexact=username).exists():
            return JsonResponse({'error': 'Username already exists.'}, status=400)

        user = User.objects.create_user(
            username=username,
            password=password
        )

        UserProfile.objects.create(
            user=user,
            role=role
        )

        AuditLog.objects.create(
            user=request.user,
            action='Created Account',
            details=f'Admin [{request.user.username}] created account: {username} - Role: {role}'
        )

        return JsonResponse({
            'success': True,
            'username': user.username,
            'role': role
        })

    except (json.JSONDecodeError, TypeError):
        return JsonResponse({'error': 'Invalid request.'}, status=400)





@csrf_protect
@csrf_exempt
def login_view(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'POST required'}, status=405)

    try:
        from .seed import ensure_default_users
        ensure_default_users()
        data = json.loads(request.body)

        username = data.get('username', '').strip()
        password = data.get('password', '')

        matched = User.objects.filter(username__iexact=username).first()
        user = authenticate(
            request,
            username=matched.username if matched else username,
            password=password
        )

        if user is None:
            if matched and not matched.is_active and matched.check_password(password):
                return JsonResponse(
                    {'error': 'This account has been deactivated by the Administrator.'},
                    status=403
                )
            return JsonResponse(
                {'error': 'Invalid username or password.'},
                status=401
            )

        profile, _ = UserProfile.objects.get_or_create(
            user=user,
            defaults={'role': 'ADMIN' if user.is_superuser else 'HR_STAFF'}
        )

        login(request, user)

        AuditLog.objects.create(
            user=user,
            action='Logged In',
            details=f'{user.username} logged in.'
        )

        return JsonResponse({
            'success': True,
            'username': user.username,
            'role': profile.role
        })

    except (json.JSONDecodeError, TypeError):
        return JsonResponse({'error': 'Invalid request.'}, status=400)



def auth_status_view(request):
    if request.user.is_authenticated:
        profile, _ = UserProfile.objects.get_or_create(
            user=request.user,
            defaults={'role': 'ADMIN' if request.user.is_superuser else 'HR_STAFF'}
        )

        return JsonResponse({
            'authenticated': True,
            'username': request.user.username,
            'role': profile.role
        })

    return JsonResponse({'authenticated': False}, status=401)



@csrf_protect
def logout_view(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'POST required'}, status=405)

    if request.user.is_authenticated:
        username = request.user.username

        create_audit_log(
            request,
            'Logged Out',
            f'{username} logged out.'
        )

    logout(request)

    return JsonResponse({'success': True})



@csrf_protect
def audit_log_view(request):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required.'}, status=401)

    profile, _ = UserProfile.objects.get_or_create(
        user=request.user,
        defaults={'role': 'HR_STAFF'}
    )

    if request.method == 'GET':
        if profile.role != 'ADMIN':
            return JsonResponse({'error': 'Admin access only.'}, status=403)

        logs = AuditLog.objects.select_related('user', 'user__profile').all()

        return JsonResponse({
            'logs': [
                {
                    'id': log.id,
                    'username': log.user.username if log.user else 'Unknown',
                    'role': log.user.profile.role if (log.user and hasattr(log.user, 'profile')) else 'HR_STAFF',
                    'action': log.action,
                    'details': log.details,
                    'created_at': log.created_at.isoformat(),
                }
                for log in logs
            ]
        })

    if request.method == 'POST':
        data = json.loads(request.body)

        action = data.get('action', '').strip()
        details = data.get('details', '').strip()

        if not action:
            return JsonResponse({'error': 'Action is required.'}, status=400)

        AuditLog.objects.create(
            user=request.user,
            action=action[:100],
            details=details
        )

        return JsonResponse({'success': True}, status=201)

    return JsonResponse({'error': 'Method not allowed'}, status=405)



@csrf_protect
def users_view(request, user_id=None):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required.'}, status=401)

    requester_profile, _ = UserProfile.objects.get_or_create(
        user=request.user,
        defaults={'role': 'HR_STAFF'}
    )
    if requester_profile.role != 'ADMIN':
        return JsonResponse({'error': 'Admin access only.'}, status=403)

    if request.method == 'GET':
        users = User.objects.select_related('profile').all().order_by('username')
        visible_users = [
            u for u in users
            if not (hasattr(u, 'profile') and u.profile.is_deleted)
        ]
        return JsonResponse({
            'users': [
                {
                    'id': u.id,
                    'username': u.username,
                    'role': u.profile.role if hasattr(u, 'profile') else ('ADMIN' if u.is_superuser else 'HR_STAFF'),
                    'is_active': u.is_active,
                    'date_joined': u.date_joined.isoformat() if u.date_joined else '',
                    'last_login': u.last_login.isoformat() if u.last_login else '',
                }
                for u in visible_users
            ]
        })

    if request.method == 'POST':
        data = json.loads(request.body)
        username = data.get('username', '').strip()
        password = data.get('password', '')
        confirm_password = data.get('confirm_password', password)
        role = data.get('role', 'HR_STAFF').upper()

        if not username or not password:
            return JsonResponse({'error': 'Username and password are required.'}, status=400)
        if len(password) < 8:
            return JsonResponse({'error': 'Password must be at least 8 characters.'}, status=400)
        if password != confirm_password:
            return JsonResponse({'error': 'Passwords do not match.'}, status=400)
        if role not in ['ADMIN', 'HR_STAFF']:
            return JsonResponse({'error': 'Invalid role.'}, status=400)
        if User.objects.filter(username__iexact=username).exists():
            return JsonResponse({'error': 'Username already exists.'}, status=400)

        new_user = User.objects.create_user(username=username, password=password)
        UserProfile.objects.create(user=new_user, role=role)
        create_audit_log(
            request,
            'Created Account',
            f'Created {role} account: {username}'
        )
        return JsonResponse({
            'user': {
                'id': new_user.id,
                'username': new_user.username,
                'role': role,
                'is_active': new_user.is_active,
                'date_joined': new_user.date_joined.isoformat() if new_user.date_joined else '',
                'last_login': '',
            }
        }, status=201)

    if request.method in ('PUT', 'PATCH') and user_id:
        target = User.objects.filter(pk=user_id).first()
        if not target:
            return JsonResponse({'error': 'Account not found.'}, status=404)

        data = json.loads(request.body)
        profile, _ = UserProfile.objects.get_or_create(user=target, defaults={'role': 'HR_STAFF'})
        changes = []

        if 'is_active' in data:
            new_active = bool(data['is_active'])
            if target.id == request.user.id and not new_active:
                return JsonResponse({'error': 'You cannot deactivate your own active admin account.'}, status=400)
            if target.is_active != new_active:
                changes.append(f"active: {target.is_active} -> {new_active}")
                target.is_active = new_active

        if 'role' in data:
            new_role = str(data['role']).upper()
            if new_role in ['ADMIN', 'HR_STAFF'] and profile.role != new_role:
                changes.append(f"role: {profile.role} -> {new_role}")
                profile.role = new_role
                profile.save()

        if data.get('password'):
            pw = data['password']
            if len(pw) < 8:
                return JsonResponse({'error': 'Password must be at least 8 characters.'}, status=400)
            target.set_password(pw)
            changes.append('password reset')

        target.save()
        if changes:
            create_audit_log(
                request,
                'Updated Account',
                f'Account [{target.username}] ({", ".join(changes)})'
            )
        return JsonResponse({
            'user': {
                'id': target.id,
                'username': target.username,
                'role': profile.role,
                'is_active': target.is_active,
                'date_joined': target.date_joined.isoformat() if target.date_joined else '',
                'last_login': target.last_login.isoformat() if target.last_login else '',
            }
        })

    if request.method == 'DELETE' and user_id:
        target = User.objects.filter(pk=user_id).first()
        if not target:
            return JsonResponse({'error': 'Account not found.'}, status=404)
        if target.id == request.user.id:
            return JsonResponse({'error': 'You cannot delete your own active admin account.'}, status=400)
        uname = target.username
        profile, _ = UserProfile.objects.get_or_create(user=target, defaults={'role': 'HR_STAFF'})
        profile.is_deleted = True
        profile.deleted_at = timezone.now()
        profile.deleted_by = request.user.username if request.user.is_authenticated else 'admin'
        profile.save()
        target.is_active = False
        target.save()
        create_audit_log(request, 'Archived Account', f'Moved account to Backup & Restore: {uname}')
        return JsonResponse({'deleted': True})

    return JsonResponse({'error': 'Method not allowed'}, status=405)


@csrf_exempt
def thirteenth_month_view(request):
    if request.method != 'GET':
        return JsonResponse({'error': 'GET required'}, status=405)

    try:
        year = int(request.GET.get('year', 2026))
    except (TypeError, ValueError):
        year = 2026

    periods = list(PayrollPeriod.objects.filter(is_deleted=False))
    year_periods = []
    period_month_map = {}

    for p in periods:
        ref_date = p.end_date or p.start_date
        if ref_date:
            p_year = ref_date.year
            p_month = ref_date.month
        else:
            p_year = year
            p_month = 11
        if p_year == year:
            year_periods.append(p)
            period_month_map[p.id] = p_month

    records = list(
        PayrollRecord.objects.filter(period__in=year_periods, is_deleted=False)
        .select_related('employee', 'site', 'period')
    )
    emp_records_map = {}
    for r in records:
        emp_records_map.setdefault(r.employee_id, []).append(r)

    employees = list(Employee.objects.filter(is_deleted=False).select_related('site'))
    rows = []
    for emp in employees:
        emp_recs = emp_records_map.get(emp.id, [])
        if not emp.is_active and not emp_recs:
            continue

        months = [0.0] * 12
        batches = []
        for r in emp_recs:
            m_idx = max(1, min(12, period_month_map.get(r.period_id, 1))) - 1
            net_val = round(to_float(r.net_pay), 2)
            months[m_idx] = round(months[m_idx] + net_val, 2)
            batches.append({
                'period_id': r.period_id,
                'period_covered': r.period.period_covered,
                'start_date': r.period.start_date.isoformat() if r.period.start_date else '',
                'end_date': r.period.end_date.isoformat() if r.period.end_date else '',
                'month': m_idx + 1,
                'status': r.period.status,
                'site_name': f'{r.site.code} {r.site.name}' if r.site else '',
                'net_pay': net_val,
            })

        total_net = round(sum(months), 2)
        thirteenth = round(total_net / 12.0, 2)
        rows.append({
            'employee_id': emp.id,
            'employee_name': emp.full_name,
            'role': emp.role,
            'site_id': emp.site_id,
            'site_name': f'{emp.site.code} {emp.site.name}' if emp.site else 'Unassigned',
            'months': months,
            'total_net_received': total_net,
            'thirteenth_month_pay': thirteenth,
            'batches': batches,
        })

    return JsonResponse({
        'year': year,
        'period_count': len(year_periods),
        'rows': rows,
    })


def _get_role(user):
    if not user or not user.is_authenticated:
        return None
    if user.is_superuser:
        return 'ADMIN'
    profile = getattr(user, 'profile', None)
    return profile.role if profile else 'HR_STAFF'


def _ensure_default_leave_types():
    if LeaveType.objects.exists():
        return
    defaults = [
        ('Sick Leave', 'SL', Decimal('40.00'), True),
        ('Vacation Leave', 'VL', Decimal('40.00'), True),
        ('Emergency Leave', 'EL', Decimal('24.00'), True),
        ('Leave Without Pay', 'LWOP', Decimal('0.00'), False),
    ]
    for name, code, limit_hrs, is_paid in defaults:
        LeaveType.objects.create(
            name=name,
            code=code,
            annual_limit_hours=limit_hrs,
            is_paid=is_paid,
        )


def _serialize_leave_type(lt):
    return {
        'id': lt.id,
        'name': lt.name,
        'code': lt.code,
        'annual_limit_hours': to_float(lt.annual_limit_hours),
        'is_paid': lt.is_paid,
        'is_active': lt.is_active,
    }


def _serialize_leave_request(lr):
    return {
        'id': lr.id,
        'employee_id': lr.employee_id,
        'employee_name': lr.employee.full_name,
        'site_name': f"{lr.employee.site.code} {lr.employee.site.name}" if lr.employee.site else 'Unassigned',
        'leave_type_id': lr.leave_type_id,
        'leave_type_name': lr.leave_type.name,
        'leave_type_code': lr.leave_type.code,
        'is_paid': lr.leave_type.is_paid,
        'start_date': lr.start_date.isoformat(),
        'end_date': lr.end_date.isoformat(),
        'hours': to_float(lr.hours),
        'status': lr.status,
        'reason': lr.reason,
        'created_by': lr.created_by.username if lr.created_by else '',
        'approved_by': lr.approved_by.username if lr.approved_by else '',
        'approved_at': lr.approved_at.isoformat() if lr.approved_at else None,
        'created_at': lr.created_at.isoformat(),
    }


def _compute_employee_leave_used(employee_id, leave_type_id, year):
    approved = LeaveRequest.objects.filter(
        employee_id=employee_id,
        leave_type_id=leave_type_id,
        status='APPROVED',
        is_deleted=False,
        start_date__year=year,
    )
    return sum((to_dec(r.hours) for r in approved), Decimal('0.00'))


@csrf_exempt
def leave_types_view(request, type_id=None):
    _ensure_default_leave_types()
    if request.method == 'GET':
        items = LeaveType.objects.filter(is_active=True, is_deleted=False)
        return JsonResponse({'leave_types': [_serialize_leave_type(lt) for lt in items]})

    role = _get_role(request.user)
    if role != 'ADMIN':
        return JsonResponse({'error': 'Only Admin can manage leave types.'}, status=403)

    if request.method == 'POST':
        try:
            data = json.loads(request.body or '{}')
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON'}, status=400)
        name = (data.get('name') or '').strip()
        code = (data.get('code') or '').strip().upper()
        if not name or not code:
            return JsonResponse({'error': 'Name and Code are required.'}, status=400)
        if LeaveType.objects.filter(code=code).exists():
            return JsonResponse({'error': f'Leave code "{code}" already exists.'}, status=400)
        lt = LeaveType.objects.create(
            name=name,
            code=code,
            annual_limit_hours=to_dec(data.get('annual_limit_hours', 40)),
            is_paid=bool(data.get('is_paid', True)),
        )
        create_audit_log(request, 'LEAVE_TYPE_CREATED', f'Created leave type {lt.code} ({lt.name}), limit={lt.annual_limit_hours}h')
        return JsonResponse({'leave_type': _serialize_leave_type(lt)}, status=201)

    if not type_id:
        return JsonResponse({'error': 'Leave type ID required'}, status=400)
    try:
        lt = LeaveType.objects.get(id=type_id)
    except LeaveType.DoesNotExist:
        return JsonResponse({'error': 'Leave type not found'}, status=404)

    if request.method in ('PATCH', 'PUT'):
        data = json.loads(request.body or '{}')
        if 'name' in data:
            lt.name = (data['name'] or '').strip() or lt.name
        if 'annual_limit_hours' in data:
            lt.annual_limit_hours = to_dec(data['annual_limit_hours'])
        if 'is_paid' in data:
            lt.is_paid = bool(data['is_paid'])
        lt.save()
        create_audit_log(request, 'LEAVE_TYPE_UPDATED', f'Updated leave type {lt.code} (limit={lt.annual_limit_hours}h)')
        return JsonResponse({'leave_type': _serialize_leave_type(lt)})

    if request.method == 'DELETE':
        code = lt.code
        lt.is_active = False
        lt.is_deleted = True
        lt.deleted_at = timezone.now()
        lt.deleted_by = request.user.username if request.user.is_authenticated else 'admin'
        lt.save()
        create_audit_log(request, 'Archived Leave Type', f'Moved leave type to Backup & Restore: {code}')
        return JsonResponse({'ok': True})

    return JsonResponse({'error': 'Method not allowed'}, status=405)


@csrf_exempt
def leave_requests_view(request):
    _ensure_default_leave_types()
    if request.method == 'GET':
        try:
            year = int(request.GET.get('year', datetime.now().year))
        except (TypeError, ValueError):
            year = datetime.now().year

        leave_types = list(LeaveType.objects.filter(is_active=True, is_deleted=False))
        requests_qs = LeaveRequest.objects.filter(is_deleted=False).select_related(
            'employee', 'employee__site', 'leave_type', 'created_by', 'approved_by'
        )

        approved_qs = LeaveRequest.objects.filter(status='APPROVED', is_deleted=False, start_date__year=year)
        used_map = {}
        for lr in approved_qs:
            key = (lr.employee_id, lr.leave_type_id)
            used_map[key] = used_map.get(key, Decimal('0.00')) + to_dec(lr.hours)

        employees = Employee.objects.filter(is_active=True, is_deleted=False).select_related('site').order_by('full_name')
        balances = []
        for emp in employees:
            type_balances = []
            for lt in leave_types:
                used = to_float(used_map.get((emp.id, lt.id), Decimal('0.00')))
                limit_h = to_float(lt.annual_limit_hours)
                remaining = round(max(0.0, limit_h - used), 2) if limit_h > 0 else None
                type_balances.append({
                    'leave_type_id': lt.id,
                    'code': lt.code,
                    'name': lt.name,
                    'is_paid': lt.is_paid,
                    'limit_hours': limit_h,
                    'used_hours': round(used, 2),
                    'remaining_hours': remaining,
                })
            balances.append({
                'employee_id': emp.id,
                'employee_name': emp.full_name,
                'site_name': f"{emp.site.code} {emp.site.name}" if emp.site else 'Unassigned',
                'balances': type_balances,
            })

        return JsonResponse({
            'year': year,
            'leave_types': [_serialize_leave_type(lt) for lt in leave_types],
            'requests': [_serialize_leave_request(lr) for lr in requests_qs],
            'balances': balances,
        })

    if request.method == 'POST':
        if not request.user.is_authenticated:
            return JsonResponse({'error': 'Authentication required'}, status=401)
        try:
            data = json.loads(request.body or '{}')
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON'}, status=400)

        emp_id = data.get('employee_id')
        lt_id = data.get('leave_type_id')
        start_str = data.get('start_date')
        end_str = data.get('end_date') or start_str
        hours = to_dec(data.get('hours', 8))
        reason = (data.get('reason') or '').strip()

        if not emp_id or not lt_id or not start_str:
            return JsonResponse({'error': 'Employee, Leave Type, and Start Date are required.'}, status=400)
        if hours <= 0:
            return JsonResponse({'error': 'Leave hours must be greater than 0.'}, status=400)

        try:
            start_d = datetime.strptime(start_str, '%Y-%m-%d').date()
            end_d = datetime.strptime(end_str, '%Y-%m-%d').date()
        except ValueError:
            return JsonResponse({'error': 'Invalid date format (YYYY-MM-DD expected).'}, status=400)
        if end_d < start_d:
            return JsonResponse({'error': 'End date cannot be earlier than start date.'}, status=400)

        try:
            emp = Employee.objects.get(id=emp_id)
            lt = LeaveType.objects.get(id=lt_id, is_active=True)
        except (Employee.DoesNotExist, LeaveType.DoesNotExist):
            return JsonResponse({'error': 'Employee or Leave Type not found.'}, status=404)

        if lt.annual_limit_hours > 0:
            used = _compute_employee_leave_used(emp.id, lt.id, start_d.year)
            remaining = lt.annual_limit_hours - used
            if hours > remaining:
                return JsonResponse({
                    'error': f'Insufficient {lt.name} balance for {emp.full_name}. Remaining: {to_float(remaining)} hrs ({to_float(remaining)/8:.1f} days).'
                }, status=400)

        lr = LeaveRequest.objects.create(
            employee=emp,
            leave_type=lt,
            start_date=start_d,
            end_date=end_d,
            hours=hours,
            status='PENDING',
            reason=reason,
            created_by=request.user,
        )
        create_audit_log(
            request,
            'LEAVE_FILED',
            f'{request.user.username} filed {lt.code} ({hours}h, {start_d} to {end_d}) for {emp.full_name}'
        )
        return JsonResponse({'request': _serialize_leave_request(lr)}, status=201)

    return JsonResponse({'error': 'Method not allowed'}, status=405)


@csrf_exempt
def leave_request_action_view(request, leave_id):
    try:
        lr = LeaveRequest.objects.select_related('employee', 'leave_type').get(id=leave_id)
    except LeaveRequest.DoesNotExist:
        return JsonResponse({'error': 'Leave request not found'}, status=404)

    role = _get_role(request.user)

    if request.method == 'DELETE':
        if lr.status != 'PENDING' and role != 'ADMIN':
            return JsonResponse({'error': 'Only Admin can delete processed leaves.'}, status=403)
        desc = f'{lr.employee.full_name} {lr.leave_type.code} ({lr.hours}h)'
        lr_start, lr_end = lr.start_date, lr.end_date
        lr.is_deleted = True
        lr.deleted_at = timezone.now()
        lr.deleted_by = request.user.username if request.user.is_authenticated else 'system'
        lr.save()
        for p in PayrollPeriod.objects.filter(status='OPEN', is_deleted=False, start_date__lte=lr_end, end_date__gte=lr_start):
            _sync_approved_leaves_for_period(p)
        create_audit_log(request, 'Archived Leave Request', f'Moved leave request to Backup & Restore: {desc}')
        return JsonResponse({'ok': True})

    if request.method != 'POST':
        return JsonResponse({'error': 'POST required'}, status=405)

    if role != 'ADMIN':
        return JsonResponse({'error': 'Only Admin can approve or reject leave requests.'}, status=403)

    data = json.loads(request.body or '{}')
    action = (data.get('action') or '').lower()
    if action not in ('approve', 'reject'):
        return JsonResponse({'error': 'Invalid action. Use "approve" or "reject".'}, status=400)

    if action == 'approve':
        if lr.leave_type.annual_limit_hours > 0 and lr.status != 'APPROVED':
            used = _compute_employee_leave_used(lr.employee_id, lr.leave_type_id, lr.start_date.year)
            remaining = lr.leave_type.annual_limit_hours - used
            if lr.hours > remaining:
                return JsonResponse({
                    'error': f'Cannot approve: {lr.employee.full_name} only has {to_float(remaining)} hrs remaining for {lr.leave_type.name}.'
                }, status=400)
        lr.status = 'APPROVED'
        lr.approved_by = request.user
        lr.approved_at = timezone.now()
        lr.save()
        create_audit_log(
            request,
            'LEAVE_APPROVED',
            f'Admin {request.user.username} APPROVED {lr.leave_type.code} ({lr.hours}h) for {lr.employee.full_name}'
        )
    else:
        lr.status = 'REJECTED'
        lr.approved_by = request.user
        lr.approved_at = timezone.now()
        lr.save()
        create_audit_log(
            request,
            'LEAVE_REJECTED',
            f'Admin {request.user.username} REJECTED {lr.leave_type.code} ({lr.hours}h) for {lr.employee.full_name}'
        )

    for p in PayrollPeriod.objects.filter(status='OPEN', start_date__lte=lr.end_date, end_date__gte=lr.start_date):
        _sync_approved_leaves_for_period(p)

    return JsonResponse({'request': _serialize_leave_request(lr)})


@csrf_exempt
def apply_leaves_view(request, period_id):
    if request.method != 'POST':
        return JsonResponse({'error': 'POST required'}, status=405)

    try:
        period = PayrollPeriod.objects.get(id=period_id)
    except PayrollPeriod.DoesNotExist:
        return JsonResponse({'error': 'Payroll period not found'}, status=404)

    if period.status == 'RELEASED':
        return JsonResponse({'error': 'Cannot modify a RELEASED payroll batch.'}, status=400)

    if not period.start_date or not period.end_date:
        return JsonResponse({'error': 'Payroll period must have start_date and end_date.'}, status=400)

    updated_count, matched_employees = _sync_approved_leaves_for_period(period)

    create_audit_log(
        request,
        'LEAVES_APPLIED_TO_PAYROLL',
        f'Applied approved paid leaves to batch {period.period_covered}: {updated_count} record(s) updated'
    )

    refreshed = PayrollRecord.objects.filter(period=period, is_deleted=False).select_related('employee', 'site', 'period')
    return JsonResponse({
        'ok': True,
        'updated_count': updated_count,
        'matched_employees': matched_employees,
        'records': [serialize_record(r) for r in refreshed],
    })


# ============================================================
# Backup & Restore (30-Day Retention Archive)
# ============================================================
RETENTION_DAYS = 30


def _purge_expired_archives():
    cutoff = timezone.now() - timedelta(days=RETENTION_DAYS)
    purged = 0
    for model_cls in (PayrollRecord, LeaveRequest, LeaveType, Holiday, PayrollPeriod, Employee, Site):
        qs = model_cls.objects.filter(is_deleted=True, deleted_at__lte=cutoff)
        cnt = qs.count()
        if cnt:
            qs.delete()
            purged += cnt
    expired_profiles = UserProfile.objects.filter(is_deleted=True, deleted_at__lte=cutoff).select_related('user')
    for prof in expired_profiles:
        u = prof.user
        prof.delete()
        if u:
            u.delete()
        purged += 1
    return purged


def _days_remaining(deleted_at):
    if not deleted_at:
        return RETENTION_DAYS
    elapsed = (timezone.now() - deleted_at).days
    return max(0, RETENTION_DAYS - elapsed)


@csrf_exempt
def backup_restore_view(request):
    if request.method != 'GET':
        return JsonResponse({'error': 'GET required'}, status=405)

    role = _get_role(request.user)
    if role != 'ADMIN':
        return JsonResponse({'error': 'Admin access only.'}, status=403)

    purged_count = _purge_expired_archives()
    items = []

    for s in Site.objects.filter(is_deleted=True):
        items.append({
            'model_type': 'site',
            'module_label': 'Project Site',
            'id': s.id,
            'title': f'{s.code} {s.name}',
            'subtitle': s.location or s.project_in_charge or 'Construction Site',
            'deleted_at': s.deleted_at.isoformat() if s.deleted_at else '',
            'deleted_by': s.deleted_by,
            'days_remaining': _days_remaining(s.deleted_at),
        })

    for e in Employee.objects.filter(is_deleted=True).select_related('site'):
        items.append({
            'model_type': 'employee',
            'module_label': 'Employee',
            'id': e.id,
            'title': e.full_name,
            'subtitle': f'{e.role} • {e.site.code if e.site else "Unassigned"} • ₱{to_float(e.daily_rate)}/day',
            'deleted_at': e.deleted_at.isoformat() if e.deleted_at else '',
            'deleted_by': e.deleted_by,
            'days_remaining': _days_remaining(e.deleted_at),
        })

    for p in PayrollPeriod.objects.filter(is_deleted=True):
        items.append({
            'model_type': 'period',
            'module_label': 'Cutoff Batch',
            'id': p.id,
            'title': p.period_covered,
            'subtitle': f'Status: {p.status} • {p.start_date or ""} to {p.end_date or ""}',
            'deleted_at': p.deleted_at.isoformat() if p.deleted_at else '',
            'deleted_by': p.deleted_by,
            'days_remaining': _days_remaining(p.deleted_at),
        })

    for r in PayrollRecord.objects.filter(is_deleted=True).select_related('employee', 'site', 'period'):
        items.append({
            'model_type': 'record',
            'module_label': 'Payroll Entry',
            'id': r.id,
            'title': r.employee.full_name if r.employee else f'Record #{r.id}',
            'subtitle': f'{r.site.code if r.site else ""} • {r.period.period_covered if r.period else ""} • Net ₱{to_float(r.net_pay)}',
            'deleted_at': r.deleted_at.isoformat() if r.deleted_at else '',
            'deleted_by': r.deleted_by,
            'days_remaining': _days_remaining(r.deleted_at),
        })

    for h in Holiday.objects.filter(is_deleted=True):
        items.append({
            'model_type': 'holiday',
            'module_label': 'Holiday',
            'id': h.id,
            'title': h.name,
            'subtitle': f'{h.date.isoformat()} • {h.holiday_type}',
            'deleted_at': h.deleted_at.isoformat() if h.deleted_at else '',
            'deleted_by': h.deleted_by,
            'days_remaining': _days_remaining(h.deleted_at),
        })

    for lt in LeaveType.objects.filter(is_deleted=True):
        items.append({
            'model_type': 'leave_type',
            'module_label': 'Leave Type',
            'id': lt.id,
            'title': f'{lt.code} - {lt.name}',
            'subtitle': f'Limit: {to_float(lt.annual_limit_hours)}h/yr • {"Paid" if lt.is_paid else "Unpaid"}',
            'deleted_at': lt.deleted_at.isoformat() if lt.deleted_at else '',
            'deleted_by': lt.deleted_by,
            'days_remaining': _days_remaining(lt.deleted_at),
        })

    for lr in LeaveRequest.objects.filter(is_deleted=True).select_related('employee', 'leave_type'):
        items.append({
            'model_type': 'leave_request',
            'module_label': 'Leave Request',
            'id': lr.id,
            'title': f'{lr.employee.full_name if lr.employee else ""} ({lr.leave_type.code if lr.leave_type else ""})',
            'subtitle': f'{lr.start_date} to {lr.end_date} • {to_float(lr.hours)}h • {lr.status}',
            'deleted_at': lr.deleted_at.isoformat() if lr.deleted_at else '',
            'deleted_by': lr.deleted_by,
            'days_remaining': _days_remaining(lr.deleted_at),
        })

    for prof in UserProfile.objects.filter(is_deleted=True).select_related('user'):
        items.append({
            'model_type': 'user',
            'module_label': 'Staff Account',
            'id': prof.user_id,
            'title': prof.user.username if prof.user else f'User #{prof.user_id}',
            'subtitle': f'Role: {prof.role}',
            'deleted_at': prof.deleted_at.isoformat() if prof.deleted_at else '',
            'deleted_by': prof.deleted_by,
            'days_remaining': _days_remaining(prof.deleted_at),
        })

    items.sort(key=lambda x: x['deleted_at'] or '', reverse=True)
    return JsonResponse({
        'retention_days': RETENTION_DAYS,
        'purged_expired': purged_count,
        'items': items,
    })


@csrf_exempt
def backup_restore_action_view(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'POST required'}, status=405)

    role = _get_role(request.user)
    if role != 'ADMIN':
        return JsonResponse({'error': 'Admin access only.'}, status=403)

    data = json.loads(request.body or '{}')
    action = (data.get('action') or '').lower()
    model_type = data.get('model_type')
    item_id = data.get('id')

    if action not in ('restore', 'purge') or not model_type or not item_id:
        return JsonResponse({'error': 'action, model_type, and id are required.'}, status=400)

    model_map = {
        'site': Site,
        'employee': Employee,
        'period': PayrollPeriod,
        'record': PayrollRecord,
        'holiday': Holiday,
        'leave_type': LeaveType,
        'leave_request': LeaveRequest,
    }

    if model_type == 'user':
        prof = UserProfile.objects.filter(user_id=item_id, is_deleted=True).select_related('user').first()
        if not prof:
            return JsonResponse({'error': 'Archived account not found.'}, status=404)
        uname = prof.user.username if prof.user else str(item_id)
        if action == 'restore':
            prof.is_deleted = False
            prof.deleted_at = None
            prof.deleted_by = ''
            prof.save()
            if prof.user:
                prof.user.is_active = True
                prof.user.save()
            create_audit_log(request, 'Restored Account', f'Restored account from Backup & Restore: {uname}')
        else:
            u = prof.user
            prof.delete()
            if u:
                u.delete()
            create_audit_log(request, 'Permanently Deleted Account', f'Permanently deleted account: {uname}')
        return JsonResponse({'ok': True})

    model_cls = model_map.get(model_type)
    if not model_cls:
        return JsonResponse({'error': 'Invalid model_type.'}, status=400)

    obj = model_cls.objects.filter(pk=item_id, is_deleted=True).first()
    if not obj:
        return JsonResponse({'error': 'Archived item not found.'}, status=404)

    label = str(obj)
    if action == 'restore':
        obj.is_deleted = False
        obj.deleted_at = None
        obj.deleted_by = ''
        if model_type == 'leave_type':
            obj.is_active = True
        obj.save()
        create_audit_log(request, 'Restored from Backup', f'Restored {model_type}: {label}')
    else:
        obj.delete()
        create_audit_log(request, 'Permanently Deleted', f'Permanently deleted {model_type}: {label}')

    return JsonResponse({'ok': True})


def _build_sql_dump():
    if connection.vendor == 'sqlite':
        connection.ensure_connection()
        return '\n'.join(connection.connection.iterdump()) + '\n'

    lines = [
        '-- G.F FABIAN CONSTRUCTION Payroll Full SQL Backup',
        f'-- Generated: {timezone.now().isoformat()}',
        'BEGIN;',
    ]
    tables = [
        t for t in connection.introspection.table_names()
        if t == 'auth_user' or t.startswith('api_')
    ]
    with connection.cursor() as cursor:
        for tbl in tables:
            cursor.execute(f'SELECT * FROM "{tbl}"')
            cols = [col[0] for col in cursor.description]
            col_list = ', '.join(f'"{c}"' for c in cols)
            for row in cursor.fetchall():
                vals = []
                for v in row:
                    if v is None:
                        vals.append('NULL')
                    elif isinstance(v, bool):
                        vals.append('TRUE' if v else 'FALSE')
                    elif isinstance(v, (int, float, Decimal)):
                        vals.append(str(v))
                    else:
                        escaped = str(v).replace("'", "''")
                        vals.append(f"'{escaped}'")
                lines.append(f'INSERT INTO "{tbl}" ({col_list}) VALUES ({", ".join(vals)});')
    lines.append('COMMIT;')
    return '\n'.join(lines) + '\n'


@csrf_exempt
def download_database_backup_view(request):
    if request.method != 'GET':
        return JsonResponse({'error': 'GET required'}, status=405)

    role = _get_role(request.user)
    if role != 'ADMIN':
        return JsonResponse({'error': 'Admin access only.'}, status=403)

    fmt = (request.GET.get('format') or 'json').lower()
    timestamp = timezone.now().strftime('%Y-%m-%d_%H%M')

    if fmt == 'sql':
        sql_text = _build_sql_dump()
        filename = f'gf_fabian_payroll_db_backup_{timestamp}.sql'
        create_audit_log(request, 'Downloaded SQL Database Backup', f'Exported SQL backup: {filename}')
        response = HttpResponse(sql_text, content_type='application/sql; charset=utf-8')
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        return response

    buf = io.StringIO()
    call_command('dumpdata', 'api', 'auth.user', indent=2, stdout=buf)
    filename = f'gf_fabian_payroll_db_backup_{timestamp}.json'

    create_audit_log(
        request,
        'Downloaded JSON Database Backup',
        f'Exported JSON backup: {filename}'
    )

    response = HttpResponse(buf.getvalue(), content_type='application/json; charset=utf-8')
    response['Content-Disposition'] = f'attachment; filename="{filename}"'
    return response
