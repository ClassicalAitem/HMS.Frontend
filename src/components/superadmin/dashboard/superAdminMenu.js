import { LuBaby, LuBadgeCheck, LuBedDouble, LuCalendarClock, LuCalendarDays, LuChartColumn, LuClock, LuCreditCard, LuFootprints, LuHandCoins, LuIdCard, LuLayoutDashboard, LuMicroscope, LuPackage, LuScissors, LuSettings, LuTriangleAlert, LuUserCheck, LuUserCog, LuUserPlus, LuUsers } from "react-icons/lu";

/** The hospital pages. The super admin and the developer share this list. */
export const getSuperAdminMenu = (pathname) => {
  return [
    {
      icon: LuLayoutDashboard,
      label: 'Dashboard',
      path: '/dashboard/superadmin',
      active: pathname === '/dashboard/superadmin'
    },
    {
      icon: LuChartColumn,
      label: 'Generate Reports',
      path: '/superadmin/reports',
      active: pathname === '/superadmin/reports'
    },
    {
      icon: LuUserCog,
      label: 'Manage Users',
      path: '/superadmin/users',
      active: pathname === '/superadmin/users'
    },
    {
      icon: LuCalendarDays,
      label: 'Rota & Leave',
      path: '/staff/rota',
      active: pathname.startsWith('/staff/rota'),
    },
    {
      icon: LuTriangleAlert,
      label: 'Critical results',
      path: '/critical-results',
      active: pathname === '/critical-results',
    },
    {
      icon: LuClock,
      label: 'Attendance',
      path: '/dashboard/hr/attendance',
      active: pathname.startsWith('/dashboard/hr/attendance'),
    },
    {
      icon: LuUsers,
      label: 'Patients',
      path: '/superadmin/patients',
      active: pathname === '/superadmin/patients' || pathname.startsWith('/superadmin/patients/')
    },
    {
      icon: LuUserCheck,
      label: 'Attended Today',
      path: '/superadmin/attended-today',
      active: pathname === '/superadmin/attended-today',
    },
    {
      icon: LuCreditCard,
      label: 'Patient Billings',
      path: '/superadmin/billings',
      active: pathname.startsWith('/superadmin/billings')
    },
    {
      icon: LuHandCoins,
      label: 'Owed to Patients',
      path: '/superadmin/owed',
      active: pathname === '/superadmin/owed'
    },
    {
      icon: LuBedDouble,
      label: 'Admission',
      path: '/superadmin/admitted',
      count: 'admitted',
      active: pathname.startsWith('/superadmin/admitted')
    },
    {
      icon: LuScissors,
      label: 'Surgeries',
      path: '/dashboard/admin/surgeries',
      active: pathname.startsWith('/dashboard/admin/surgeries'),
    },
    {
      icon: LuMicroscope,
      label: 'Lab & Scans',
      path: '/dashboard/admin/diagnostics',
      active: pathname.startsWith('/dashboard/admin/diagnostics'),
    },
    {
      icon: LuBaby,
      label: 'Antenatal',
      path: '/dashboard/admin/antenatal',
      active: pathname.startsWith('/dashboard/admin/antenatal'),
    },
    {
      icon: LuFootprints,
      label: 'Walk-in Patients',
      path: '/dashboard/admin/opd',
      active: pathname.startsWith('/dashboard/admin/opd'),
    },
    {
      icon: LuIdCard,
      label: 'HMO Attendance',
      path: '/dashboard/admin/hmo-attendance',
      active: pathname.startsWith('/dashboard/admin/hmo-attendance'),
    },
    {
      icon: LuPackage,
      label: 'Supplies',
      path: '/dashboard/admin/supplies',
      active: pathname.startsWith('/dashboard/admin/supplies'),
    },
    {
      icon: LuBadgeCheck,
      label: 'Approvals',
      path: '/superadmin/approvals',
      active: pathname.startsWith('/superadmin/approvals')
    },
    {
      icon: LuCalendarClock,
      label: 'Appointments',
      path: '/superadmin/appointments',
      active: pathname.startsWith('/superadmin/appointments')
    },
    {
      icon: LuUserPlus,
      label: 'Registration',
      path: '/superadmin/registration',
      active: pathname === '/superadmin/registration'
    },
    {
      icon: LuSettings,
      label: 'Settings',
      path: '/superadmin/settings',
      active: pathname.startsWith('/superadmin/settings')
    }
  ];
};
