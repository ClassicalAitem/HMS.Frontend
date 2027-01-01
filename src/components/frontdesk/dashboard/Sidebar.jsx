import React from 'react';
import { LuBedDouble, LuCalendarClock, LuFootprints, LuLayoutDashboard, LuReceipt, LuUserPlus, LuUsers } from "react-icons/lu";
import { useLocation } from 'react-router-dom';
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();



  const menuItems = [
    {
      icon: LuLayoutDashboard,
      label: 'Dashboard',
      path: '/frontdesk/dashboard',
      active: location.pathname === '/frontdesk/dashboard'
    },
    {
      icon: LuUsers,
      label: 'Patients',
      path: '/frontdesk/patients',
      active: location.pathname.startsWith('/frontdesk/patients')
    },
    {
      icon: LuFootprints,
      label: 'OPD Patients',
      path: '/frontdesk/opd-patients',
      active: location.pathname.startsWith('/frontdesk/opd-patients')
    },
    {
      icon: LuBedDouble,
      label: 'Admitted',
      path: '/admitted-patients',
      active: location.pathname === '/admitted-patients',
      count: 'admitted',
    },
    {
      icon: LuUserPlus,
      label: 'Registration',
      path: '/frontdesk/registration',
      active: location.pathname === '/frontdesk/registration'
    },
    {
      icon: LuCalendarClock,
      label: 'Appointments',
      path: '/frontdesk/appointments',
      active: location.pathname === '/frontdesk/appointments'
    },
    {
      icon: LuReceipt,
      label: 'Payment Records',
      path: '/frontdesk/payment-records',
      active: location.pathname === '/frontdesk/payment-records'
    }
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;
