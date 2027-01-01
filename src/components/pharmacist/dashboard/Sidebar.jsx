import React from 'react';
import { LuBedDouble, LuChartColumn, LuInbox, LuLayoutDashboard, LuPackage, LuPill, LuUserCheck, LuUsers } from "react-icons/lu";
import { useLocation } from 'react-router-dom';
import { useNotifications } from "@/contexts/NotificationContext";
import useStockAlerts from "@/hooks/useStockAlerts";
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();
  const { incomingCount } = useNotifications();
  const stockAlerts = useStockAlerts();

  const isOnIncoming = location.pathname === '/dashboard/pharmacist/incoming' || location.pathname.startsWith('/dashboard/pharmacist/incoming/');

  const menuItems = [
    {
      icon: LuLayoutDashboard,
      label: 'Dashboard',
      path: '/dashboard/pharmacist',
      active: location.pathname === '/dashboard/pharmacist'
    },
    {
      icon: LuInbox,
      label: 'Incoming',
      path: '/dashboard/pharmacist/incoming',
      active: isOnIncoming,
      badge: incomingCount,
    },
    {
      icon: LuUsers,
      label: 'Patients',
      path: '/dashboard/pharmacist/patients',
      active: location.pathname === '/dashboard/pharmacist/patients'
    },
    {
      icon: LuBedDouble,
      label: 'Admissions',
      path: '/dashboard/pharmacist/admissions',
      count: 'admitted',
      active: location.pathname === '/dashboard/pharmacist/admissions' || location.pathname.startsWith('/dashboard/pharmacist/admissions/')
    },
    {
      icon: LuUserCheck,
      label: 'Attended Today',
      path: '/dashboard/pharmacist/attended-today',
      active: location.pathname === '/dashboard/pharmacist/attended-today'
    },
    {
      icon: LuPackage,
      label: 'Inventory & Stocks',
      path: '/dashboard/pharmacist/Inventory&stocks',
      active: location.pathname === '/dashboard/pharmacist/Inventory&stocks',
      badge: stockAlerts?.items.length
    },
    {
      icon: LuPill,
      label: 'Drug Dispensation',
      path: '/dashboard/pharmacist/DrugDispensation',
      active: location.pathname === '/dashboard/pharmacist/DrugDispensation'
    },
    {
      icon: LuChartColumn,
      label: 'Reports',
      path: '/dashboard/pharmacist/Reports',
      active: location.pathname === '/dashboard/pharmacist/Reports'
    }
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;
