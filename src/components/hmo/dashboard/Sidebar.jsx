import React from 'react';
import { useLocation } from 'react-router-dom';
import { FaClipboardCheck, FaThLarge, FaBed } from 'react-icons/fa';
import { FaSuitcaseMedical, FaVials } from 'react-icons/fa6';
import { useNotifications } from '@/contexts/NotificationContext';
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();
  const { incomingCount, labReadyCount } = useNotifications();



  const isOnIncoming = location.pathname.startsWith('/dashboard/hmo/incoming');

  const menuItems = [
    { icon: FaThLarge, label: "Dashboard", path: "/dashboard/hmo",  active: location.pathname === '/dashboard/hmo' },
    { icon: FaSuitcaseMedical, label: "Incoming", path: "/dashboard/hmo/incoming", active: isOnIncoming, badge: incomingCount },
    { icon: FaBed, label: "Admissions", path: '/dashboard/hmo/admissions', active: location.pathname.startsWith('/dashboard/hmo/admissions') },
    { icon: FaClipboardCheck, label: "Hmo Patients", path: '/dashboard/hmo/patients', active: location.pathname === '/dashboard/hmo/patients' },
    { icon: FaVials, label: "Lab Results", path: '/dashboard/hmo/lab-results', active: location.pathname.startsWith('/dashboard/hmo/lab-results'), badge: labReadyCount }
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;
