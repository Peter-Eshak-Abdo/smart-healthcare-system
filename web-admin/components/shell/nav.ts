import type { AppRole } from '@smarthealth/contracts';
import {
  Activity, BadgeCheck, Banknote, Building2, CalendarDays, CalendarOff, ClipboardCheck, ClipboardList, FileText, Fingerprint, HeartPulse, Landmark, ListOrdered, PackageSearch, Pill,
  Plug, ScanLine, Server, Settings2, ShieldAlert, ShieldCheck, ShoppingCart, Sparkles, Star, Timer, UserRound, Users, Wallet, type LucideIcon,
} from 'lucide-react';

export type PortalKind = 'patient' | 'doctor' | 'desk' | 'pharmacy' | 'er' | 'admin';
export interface NavItem {
  /** Path inside the site, without the language. */
  path: string;
  /** Key in `nav` or `patientPortal.nav`. */
  label: string;
  icon: LucideIcon;
}

const item = (path: string, label: string, icon: LucideIcon): NavItem => ({ path, label, icon });

const NAV: Record<Exclude<PortalKind, 'pharmacy'>, NavItem[]> = {
  patient: [
    item('/patient', 'patient.overview', Activity),
    item('/patient/prescriptions', 'patient.prescriptions', FileText),
    item('/patient/appointments', 'patient.appointments', CalendarDays),
    item('/patient/medicines', 'patient.medicines', Pill),
    item('/patient/pharmacies', 'patient.pharmacies', ShoppingCart),
    item('/patient/orders', 'patient.orders', PackageSearch),
    item('/patient/payments', 'patient.payments', Wallet),
    item('/patient/health', 'patient.health', HeartPulse),
    item('/patient/history', 'patient.history', ClipboardCheck),
    item('/patient/access', 'patient.access', ShieldCheck),
    item('/patient/contacts', 'patient.contacts', Users),
    item('/patient/assistant', 'patient.assistant', ShieldAlert),
    item('/patient/security', 'patient.security', Fingerprint),
    item('/patient/scanner', 'patient.scanner', ScanLine),
    item('/patient/profile', 'common.profile', UserRound),
  ],
  doctor: [
    item('/doctor', 'doctor.dashboard', Activity),
    item('/doctor/clinic', 'doctor.clinic', CalendarDays),
    item('/doctor/patients', 'doctor.patients', Users),
    item('/doctor/access/redeem', 'doctor.redeem', ShieldCheck),
    item('/doctor/prescriptions', 'doctor.prescriptions', FileText),
    item('/doctor/formulary', 'doctor.formulary', Star),
    item('/doctor/payments', 'doctor.payments', Banknote),
    item('/doctor/ask', 'common.ask', Sparkles),
    item('/doctor/profile', 'common.profile', UserRound),
  ],
  desk: [
    item('/desk', 'desk.queue', ListOrdered),
    item('/desk/payments', 'desk.payments', Banknote),
    item('/desk/leaves', 'desk.leaves', CalendarOff),
    item('/desk/profile', 'common.profile', UserRound),
  ],
  er: [item('/er', 'er.console', ShieldAlert), item('/er/profile', 'common.profile', UserRound)],
  admin: [
    item('/admin', 'admin.overview', Activity),
    item('/admin/users', 'admin.users', Users),
    item('/admin/facilities', 'admin.facilities', Building2),
    item('/admin/finance', 'admin.finance', Landmark),
    item('/admin/audit', 'admin.audit', FileText),
    item('/admin/emergency-review', 'admin.emergencyReview', ShieldAlert),
    item('/admin/security-flags', 'admin.securityFlags', ShieldCheck),
    item('/admin/system', 'admin.system', Server),
    item('/admin/profile', 'common.profile', UserRound),
  ],
};

/** What a person of the pharmacy sees follows the rights of the account. An outage gives no rights, so: the basics. */
function pharmacyNav(role: AppRole, rights: readonly string[]): NavItem[] {
  const can = (right: string) => rights.length === 0 || rights.includes(right);
  const manager = role === 'pharmacy_manager';
  return [
    item('/pharmacy', manager || role === 'pharmacy_staff' ? 'pharmacy.home' : 'pharmacy.verify', manager ? Activity : ClipboardCheck),
    ...(can('pharmacy:orders') ? [item('/pharmacy/orders', 'pharmacy.orders', ClipboardList)] : []),
    ...(can('payment:desk') ? [item('/pharmacy/payments', 'pharmacy.payments', Banknote)] : []),
    ...(can('pharmacy:inventory') ? [item('/pharmacy/stock', 'pharmacy.stock', Pill)] : []),
    ...(can('pharmacy:shift') ? [item('/pharmacy/shifts', 'pharmacy.shifts', Timer)] : []),
    ...(can('prescription:dispense') ? [item('/pharmacy/history', 'pharmacy.history', FileText)] : []),
    ...(manager
      ? [item('/pharmacy/team', 'pharmacy.team', BadgeCheck), item('/pharmacy/settings', 'pharmacy.settings', Settings2), item('/pharmacy/pos', 'pharmacy.pos', Plug)]
      : []),
    ...(can('drug_catalog:read') ? [item('/pharmacy/ask', 'common.ask', Sparkles)] : []),
    item('/pharmacy/profile', 'common.profile', UserRound),
  ];
}

export const navFor = (portal: PortalKind, role: AppRole, rights: readonly string[]): NavItem[] =>
  portal === 'pharmacy' ? pharmacyNav(role, rights) : NAV[portal];
