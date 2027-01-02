import React from "react";
import { LuBaby, LuBadgePercent, LuBedDouble, LuCalendarDays, LuFootprints, LuIdCard, LuLayoutDashboard, LuMicroscope, LuPackage, LuScissors, LuTriangleAlert, LuUserCheck, LuUserCog, LuUsers } from "react-icons/lu";
import { useLocation } from "react-router-dom";
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();

  const menuItems = [
    {
      icon: LuLayoutDashboard,
      label: "Dashboard",
      path: "/dashboard/admin",
      active: location.pathname === "/dashboard/admin",
    },
    {
      icon: LuUsers,
      label: "Registered Patients",
      path: "/dashboard/admin/patients",
      active: location.pathname.startsWith("/dashboard/admin/patients"),
    },
    {
      icon: LuUserCheck,
      label: "Attended Today",
      path: "/dashboard/admin/attended-today",
      active: location.pathname === "/dashboard/admin/attended-today",
    },
    {
      icon: LuFootprints,
      label: "OPD Patients",
      path: "/dashboard/admin/opd",
      active: location.pathname.startsWith("/dashboard/admin/opd"),
    },
    {
      icon: LuBedDouble,
      label: "Admissions",
      path: "/dashboard/admin/admissions",
      count: "admitted",
      active: location.pathname.startsWith("/dashboard/admin/admissions"),
    },
    {
      icon: LuScissors,
      label: "Surgeries",
      path: "/dashboard/admin/surgeries",
      active: location.pathname.startsWith("/dashboard/admin/surgeries"),
    },
    {
      icon: LuMicroscope,
      label: "Diagnostics & Scans",
      path: "/dashboard/admin/diagnostics",
      active: location.pathname.startsWith("/dashboard/admin/diagnostics"),
    },
    {
      icon: LuBaby,
      label: "Antenatal & Neonatal",
      path: "/dashboard/admin/antenatal",
      active:
        location.pathname.startsWith("/dashboard/admin/antenatal") ||
        location.pathname.startsWith("/dashboard/admin/phototherapy"),
    },
    {
      icon: LuIdCard,
      label: "HMO Attendance",
      path: "/dashboard/admin/hmo-attendance",
      active: location.pathname.startsWith("/dashboard/admin/hmo-attendance"),
    },
    {
      icon: LuUserCog,
      label: "Staff & Rosters",
      path: "/dashboard/admin/staff",
      active:
        location.pathname.startsWith("/dashboard/admin/staff") ||
        location.pathname.startsWith("/dashboard/admin/users"),
    },
    {
      icon: LuCalendarDays,
      label: "Rota & Leave",
      path: "/staff/rota",
      active: location.pathname.startsWith("/staff/rota"),
    },
    {
      icon: LuTriangleAlert,
      label: "Critical results",
      path: "/critical-results",
      active: location.pathname === "/critical-results",
    },
    {
      icon: LuPackage,
      label: "Supplies & Inventory",
      path: "/dashboard/admin/supplies",
      active:
        location.pathname.startsWith("/dashboard/admin/supplies") ||
        location.pathname.startsWith("/dashboard/admin/stocks"),
    },
    {
      icon: LuBadgePercent,
      label: "Discounts",
      path: "/dashboard/admin/discounts",
      active: location.pathname.startsWith("/dashboard/admin/discounts"),
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;
