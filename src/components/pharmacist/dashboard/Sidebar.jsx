import React from 'react';
import { MdOutlineDashboard } from "react-icons/md";
import { GoArrowDownLeft } from "react-icons/go";
import { GiMedicines } from "react-icons/gi";
import { PiWarehouseLight } from "react-icons/pi";
import { IoPauseCircleSharp } from "react-icons/io5";
import { TbReportAnalytics } from "react-icons/tb";
import { FaUserCheck, FaBed } from "react-icons/fa";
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
      icon: MdOutlineDashboard,
      label: 'Dashboard',
      path: '/dashboard/pharmacist',
      active: location.pathname === '/dashboard/pharmacist'
    },
    {
      icon: GoArrowDownLeft,
      label: 'Incoming',
      path: '/dashboard/pharmacist/incoming',
      active: isOnIncoming,
      badge: incomingCount,
    },
    {
      icon: IoPauseCircleSharp,
      label: 'Patients',
      path: '/dashboard/pharmacist/patients',
      active: location.pathname === '/dashboard/pharmacist/patients'
    },
    {
      icon: FaBed,
      label: 'Admissions',
      path: '/dashboard/pharmacist/admissions',
      active: location.pathname === '/dashboard/pharmacist/admissions' || location.pathname.startsWith('/dashboard/pharmacist/admissions/')
    },
    {
      icon: FaUserCheck,
      label: 'Attended Today',
      path: '/dashboard/pharmacist/attended-today',
      active: location.pathname === '/dashboard/pharmacist/attended-today'
    },
    {
      icon: PiWarehouseLight,
      label: 'Inventory & Stocks',
      path: '/dashboard/pharmacist/Inventory&stocks',
      active: location.pathname === '/dashboard/pharmacist/Inventory&stocks',
      badge: stockAlerts?.items.length
    },
    {
      icon: GiMedicines,
      label: 'Drug Dispensation',
      path: '/dashboard/pharmacist/DrugDispensation',
      active: location.pathname === '/dashboard/pharmacist/DrugDispensation'
    },
    {
      icon: TbReportAnalytics,
      label: 'Reports',
      path: '/dashboard/pharmacist/Reports',
      active: location.pathname === '/dashboard/pharmacist/Reports'
    }
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;
