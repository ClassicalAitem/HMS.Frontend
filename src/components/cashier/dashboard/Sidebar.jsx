import React from 'react';
import { LuBedDouble, LuCreditCard, LuFootprints, LuInbox, LuLayoutDashboard, LuReceipt, LuUsers } from "react-icons/lu";
import { useLocation } from 'react-router-dom';
import { useNotifications } from '@/contexts/NotificationContext';
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();
  const { incomingCount } = useNotifications();



  const isOnIncoming = location.pathname === '/cashier/incoming' || location.pathname.startsWith('/cashier/patient-details');

  const menuItems = [
    {
      icon: LuLayoutDashboard,
      label: 'Dashboard',
      path: '/cashier/dashboard',
      active: location.pathname === '/cashier/dashboard' || location.pathname === '/cashier/dashboard'
    },
    {
      icon: LuInbox,
      label: 'Incoming',
      path: '/cashier/incoming',
      active: isOnIncoming,
      badge: incomingCount,
    },
    {
      icon: LuUsers,
      label: 'Patients',
      path: '/cashier/patients',
      active: location.pathname === '/cashier/patients'
    },
    {
      icon: LuBedDouble,
      label: 'Admissions',
      path: '/cashier/admissions',
      count: 'admitted',
      active: location.pathname === '/cashier/admissions' || location.pathname.startsWith('/cashier/admissions/')
    },
    {
      icon: LuFootprints,
      label: 'OPD Patients',
      path: '/cashier/opd-patients',
      active: location.pathname === '/cashier/opd-patients' || location.pathname.startsWith('/cashier/opd-patient')
    },
    {
      icon: LuCreditCard,
      label: 'Billing Record',
      path: '/cashier/billing-records',
      active: location.pathname === '/cashier/billing-records'
    },
    {
      icon: LuReceipt,
      label: 'Payment Receipt',
      path: '/cashier/receipt-records',
      active: location.pathname === '/cashier/receipt-records'
    }
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;
