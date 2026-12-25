import { MdOutlineDashboard, MdSupervisorAccount, MdSecurity, MdSettings, MdAnalytics, MdCalendarMonth, MdPregnantWoman, MdBiotech, MdEventNote, MdAccessTime, MdDirectionsWalk, MdInventory2 } from "react-icons/md";
import { FaBed, FaFileInvoiceDollar, FaClipboardCheck, FaProcedures, FaIdCard, FaExclamationTriangle, FaHandHoldingUsd } from "react-icons/fa";

/** The hospital pages. The super admin and the developer share this list. */
export const getSuperAdminMenu = (pathname) => {
  return [
    {
      icon: MdOutlineDashboard,
      label: 'Dashboard',
      path: '/dashboard/superadmin',
      active: pathname === '/dashboard/superadmin'
    },
    {
      icon: MdAnalytics,
      label: 'Generate Reports',
      path: '/superadmin/reports',
      active: pathname === '/superadmin/reports'
    },
    {
      icon: MdSupervisorAccount,
      label: 'Manage Users',
      path: '/superadmin/users',
      active: pathname === '/superadmin/users'
    },
    {
      icon: MdEventNote,
      label: 'Rota & Leave',
      path: '/staff/rota',
      active: pathname.startsWith('/staff/rota'),
    },
    {
      icon: FaExclamationTriangle,
      label: 'Critical results',
      path: '/critical-results',
      active: pathname === '/critical-results',
    },
    {
      icon: MdAccessTime,
      label: 'Attendance',
      path: '/dashboard/hr/attendance',
      active: pathname.startsWith('/dashboard/hr/attendance'),
    },
    {
      icon: MdSupervisorAccount,
      label: 'Patients',
      path: '/superadmin/patients',
      active: pathname === '/superadmin/patients' || pathname.startsWith('/superadmin/patients/')
    },
    {
      icon: FaFileInvoiceDollar,
      label: 'Patient Billings',
      path: '/superadmin/billings',
      active: pathname.startsWith('/superadmin/billings')
    },
    {
      icon: FaHandHoldingUsd,
      label: 'Owed to Patients',
      path: '/superadmin/owed',
      active: pathname === '/superadmin/owed'
    },
    {
      icon: FaBed,
      label: 'Admission',
      path: '/superadmin/admitted',
      active: pathname.startsWith('/superadmin/admitted')
    },
    {
      icon: FaProcedures,
      label: 'Surgeries',
      path: '/dashboard/admin/surgeries',
      active: pathname.startsWith('/dashboard/admin/surgeries'),
    },
    {
      icon: MdBiotech,
      label: 'Lab & Scans',
      path: '/dashboard/admin/diagnostics',
      active: pathname.startsWith('/dashboard/admin/diagnostics'),
    },
    {
      icon: MdPregnantWoman,
      label: 'Antenatal',
      path: '/dashboard/admin/antenatal',
      active: pathname.startsWith('/dashboard/admin/antenatal'),
    },
    {
      icon: MdDirectionsWalk,
      label: 'Walk-in Patients',
      path: '/dashboard/admin/opd',
      active: pathname.startsWith('/dashboard/admin/opd'),
    },
    {
      icon: FaIdCard,
      label: 'HMO Attendance',
      path: '/dashboard/admin/hmo-attendance',
      active: pathname.startsWith('/dashboard/admin/hmo-attendance'),
    },
    {
      icon: MdInventory2,
      label: 'Supplies',
      path: '/dashboard/admin/supplies',
      active: pathname.startsWith('/dashboard/admin/supplies'),
    },
    {
      icon: FaClipboardCheck,
      label: 'Approvals',
      path: '/superadmin/approvals',
      active: pathname.startsWith('/superadmin/approvals')
    },
    {
      icon: MdCalendarMonth,
      label: 'Appointments',
      path: '/superadmin/appointments',
      active: pathname.startsWith('/superadmin/appointments')
    },
    {
      icon: MdSecurity,
      label: 'Registration',
      path: '/superadmin/registration',
      active: pathname === '/superadmin/registration'
    },
    {
      icon: MdSettings,
      label: 'Settings',
      path: '/superadmin/settings',
      active: pathname.startsWith('/superadmin/settings')
    }
  ];
};
