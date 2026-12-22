import React from "react";
import { useLocation } from "react-router-dom";
import { FaThLarge, FaUsers, FaBoxes, FaUserInjured, FaBed, FaProcedures, FaVial, FaIdCard, FaStethoscope, FaPercent, FaCalendarAlt, FaExclamationTriangle } from "react-icons/fa";
import { MdPregnantWoman } from "react-icons/md";
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();

  const menuItems = [
    {
      icon: FaThLarge,
      label: "Dashboard",
      path: "/dashboard/admin",
      active: location.pathname === "/dashboard/admin",
    },
    {
      icon: FaUsers,
      label: "Registered Patients",
      path: "/dashboard/admin/patients",
      active: location.pathname.startsWith("/dashboard/admin/patients"),
    },
    {
      icon: FaUserInjured,
      label: "OPD Patients",
      path: "/dashboard/admin/opd",
      active: location.pathname.startsWith("/dashboard/admin/opd"),
    },
    {
      icon: FaBed,
      label: "Admissions",
      path: "/dashboard/admin/admissions",
      active: location.pathname.startsWith("/dashboard/admin/admissions"),
    },
    {
      icon: FaProcedures,
      label: "Surgeries",
      path: "/dashboard/admin/surgeries",
      active: location.pathname.startsWith("/dashboard/admin/surgeries"),
    },
    {
      icon: FaVial,
      label: "Diagnostics & Scans",
      path: "/dashboard/admin/diagnostics",
      active: location.pathname.startsWith("/dashboard/admin/diagnostics"),
    },
    {
      icon: MdPregnantWoman,
      label: "Antenatal & Neonatal",
      path: "/dashboard/admin/antenatal",
      active:
        location.pathname.startsWith("/dashboard/admin/antenatal") ||
        location.pathname.startsWith("/dashboard/admin/phototherapy"),
    },
    {
      icon: FaIdCard,
      label: "HMO Attendance",
      path: "/dashboard/admin/hmo-attendance",
      active: location.pathname.startsWith("/dashboard/admin/hmo-attendance"),
    },
    {
      icon: FaStethoscope,
      label: "Staff & Rosters",
      path: "/dashboard/admin/staff",
      active:
        location.pathname.startsWith("/dashboard/admin/staff") ||
        location.pathname.startsWith("/dashboard/admin/users"),
    },
    {
      icon: FaCalendarAlt,
      label: "Rota & Leave",
      path: "/staff/rota",
      active: location.pathname.startsWith("/staff/rota"),
    },
    {
      icon: FaExclamationTriangle,
      label: "Critical results",
      path: "/critical-results",
      active: location.pathname === "/critical-results",
    },
    {
      icon: FaBoxes,
      label: "Supplies & Inventory",
      path: "/dashboard/admin/supplies",
      active:
        location.pathname.startsWith("/dashboard/admin/supplies") ||
        location.pathname.startsWith("/dashboard/admin/stocks"),
    },
    {
      icon: FaPercent,
      label: "Discounts",
      path: "/dashboard/admin/discounts",
      active: location.pathname.startsWith("/dashboard/admin/discounts"),
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;
