import React from "react";
import { LuBadgePercent, LuBedDouble, LuCalendarDays, LuClock, LuHeartPulse, LuLayoutDashboard, LuStethoscope, LuUserCheck, LuUserCog, LuUsers } from "react-icons/lu";
import { useLocation } from "react-router-dom";
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();

  const menuItems = [
    {
      icon: LuLayoutDashboard,
      label: "HR Dashboard",
      path: "/dashboard/hr",
      active: location.pathname === "/dashboard/hr",
    },
    {
      icon: LuStethoscope,
      label: "Doctor Queue",
      path: "/dashboard/hr/doctor-queue",
      active: location.pathname === "/dashboard/hr/doctor-queue",
    },
    {
      icon: LuHeartPulse,
      label: "Nurse / Vitals Queue",
      path: "/dashboard/hr/nurse-queue",
      active: location.pathname === "/dashboard/hr/nurse-queue",
    },
    {
      icon: LuUsers,
      label: "Patient Directory",
      path: "/dashboard/hr/patients",
      active: location.pathname.startsWith("/dashboard/hr/patients"),
    },
    {
      icon: LuUserCheck,
      label: "Attended Today",
      path: "/dashboard/hr/attended-today",
      active: location.pathname === "/dashboard/hr/attended-today",
    },
    {
      icon: LuBedDouble,
      label: "Admitted",
      path: "/admitted-patients",
      active: location.pathname === "/admitted-patients",
      count: "admitted",
    },
    {
      icon: LuUserCog,
      label: "Staff & Leave Management",
      path: "/dashboard/hr/staff",
      active: location.pathname.startsWith("/dashboard/hr/staff"),
    },
    {
      icon: LuCalendarDays,
      label: "Rota & Leave",
      path: "/staff/rota",
      active: location.pathname.startsWith("/staff/rota"),
    },
    {
      icon: LuClock,
      label: "Staff Attendance Logs",
      path: "/dashboard/hr/attendance",
      active: location.pathname === "/dashboard/hr/attendance",
    },
    {
      icon: LuBadgePercent,
      label: "Discounts",
      path: "/dashboard/hr/discounts",
      active: location.pathname === "/dashboard/hr/discounts",
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;
