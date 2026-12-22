import React from 'react';
import { MdOutlineDashboard } from "react-icons/md";
import { GoArrowDownLeft, GoPerson, GoCreditCard } from "react-icons/go";
import { IoReceiptOutline } from "react-icons/io5";
import { FaUserInjured, FaBed } from "react-icons/fa";
import { useLocation } from 'react-router-dom';
import { useNotifications } from '@/contexts/NotificationContext';
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();
  const { incomingCount } = useNotifications();



  const isOnIncoming = location.pathname === '/cashier/incoming' || location.pathname.startsWith('/cashier/patient-details');

  const menuItems = [
    {
      icon: MdOutlineDashboard,
      label: 'Dashboard',
      path: '/cashier/dashboard',
      active: location.pathname === '/cashier/dashboard' || location.pathname === '/cashier/dashboard'
    },
    {
      icon: GoArrowDownLeft,
      label: 'Incoming',
      path: '/cashier/incoming',
      active: isOnIncoming,
      badge: incomingCount,
    },
    {
      icon: GoPerson,
      label: 'Patients',
      path: '/cashier/patients',
      active: location.pathname === '/cashier/patients'
    },
    {
      icon: FaBed,
      label: 'Admissions',
      path: '/cashier/admissions',
      active: location.pathname === '/cashier/admissions' || location.pathname.startsWith('/cashier/admissions/')
    },
    {
      icon: FaUserInjured,
      label: 'OPD Patients',
      path: '/cashier/opd-patients',
      active: location.pathname === '/cashier/opd-patients' || location.pathname.startsWith('/cashier/opd-patient')
    },
    {
      icon: GoCreditCard,
      label: 'Billing Record',
      path: '/cashier/billing-records',
      active: location.pathname === '/cashier/billing-records'
    },
    {
      icon: IoReceiptOutline,
      label: 'Payment Receipt',
      path: '/cashier/receipt-records',
      active: location.pathname === '/cashier/receipt-records'
    }
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;
