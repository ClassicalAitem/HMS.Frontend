import React from "react";
import { FaThLarge, FaUsers, FaBed } from "react-icons/fa";
import { RiCalendarScheduleLine } from "react-icons/ri";
import { GiHospitalCross } from "react-icons/gi";
import { LuListChecks } from "react-icons/lu";
import { useLocation } from "react-router-dom";
import { useNotifications } from '@/contexts/NotificationContext';
import SidebarShell from "@/components/common/shell/SidebarShell";

const LaboratorySidebar = ({ onCloseSidebar }) => {
  const location = useLocation();
    const { incomingCount } = useNotifications();
  



  const isOnIncoming = location.pathname === '/dashboard/laboratory/incoming' || location.pathname.startsWith('/dashboard/laboratory/patient-details');

  const menuItems = [
    {
      icon: FaThLarge,
      label: "Dashboard",
      path: "/dashboard/laboratory",
      active: location.pathname === "/dashboard/laboratory",
    },
    {
      icon: GiHospitalCross,
      label: "Incoming",
      path: "/dashboard/laboratory/incoming",
      active: isOnIncoming,
      badge: incomingCount,
    },
    {
      icon: FaBed,
      label: "Admitted",
      path: "/dashboard/laboratory/admitted",
      active: location.pathname.startsWith("/dashboard/laboratory/admitted"),
    },
    {
      icon: FaUsers,
      label: "Patients",
      path: "/dashboard/laboratory/patients",
      active: location.pathname.startsWith("/dashboard/laboratory/patients"),
    },
    {
      icon: LuListChecks,
      label: "Ordered Lab",
      path: "/dashboard/laboratory/ordered",
      active: location.pathname === "/dashboard/laboratory/ordered",
    },
    // {
    //   icon: RiCalendarScheduleLine,
    //   label: "Incoming scan",
    //   path: "/dashboard/laboratory/incoming-scan",
    //   active: location.pathname === "/dashboard/laboratory/incoming-scan",
    // },
    {
      icon: RiCalendarScheduleLine,
      label: "Inventory&Stocks",
      path: "/dashboard/laboratory/inventory&stocks",
      active: location.pathname === "/dashboard/laboratory/inventory&stocks",
    },
    {
      icon: LuListChecks,
      label: "Lab Results History",
      path: "/dashboard/laboratory/results/history",
      active: location.pathname === "/dashboard/laboratory/results/history",
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default LaboratorySidebar;
