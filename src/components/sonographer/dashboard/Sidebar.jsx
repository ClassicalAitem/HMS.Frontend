import React from "react";
import { FaInbox, FaThLarge, FaUsers, FaBed } from "react-icons/fa";
import { FaHistory } from "react-icons/fa";
import { useLocation } from "react-router-dom";
import { useNotifications } from "@/contexts/NotificationContext";
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();
  const { incomingCount } = useNotifications();

  const isOnIncoming = location.pathname.startsWith('/dashboard/sonographer/incoming');
  const isOnPatients = location.pathname === '/dashboard/sonographer/patients';

  const menuItems = [
    { icon: FaThLarge, label: "Dashboard", path: "/dashboard/sonographer", active: location.pathname === "/dashboard/sonographer" },
    { icon: FaInbox, label: "Incoming", path: "/dashboard/sonographer/incoming", active: isOnIncoming, badge: incomingCount },
    { icon: FaUsers, label: "Patients", path: "/dashboard/sonographer/patients", active: isOnPatients },
    { icon: FaBed, label: "Admitted", path: "/dashboard/sonographer/admitted", active: location.pathname.startsWith("/dashboard/sonographer/admitted") },
    { icon: FaHistory, label: "Scan History", path: "/dashboard/sonographer/scan-history", active: location.pathname.startsWith("/dashboard/sonographer/scan-history") },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;
