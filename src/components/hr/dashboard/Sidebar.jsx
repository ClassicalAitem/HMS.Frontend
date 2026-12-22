import React from "react";
import { useLocation } from "react-router-dom";
import { FaThLarge, FaUsers, FaUserMd, FaUserNurse, FaIdBadge, FaUserFriends, FaPercent, FaCalendarAlt } from "react-icons/fa";
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();

  const menuItems = [
    {
      icon: FaThLarge,
      label: "HR Dashboard",
      path: "/dashboard/hr",
      active: location.pathname === "/dashboard/hr",
    },
    {
      icon: FaUserMd,
      label: "Doctor Queue",
      path: "/dashboard/hr/doctor-queue",
      active: location.pathname === "/dashboard/hr/doctor-queue",
    },
    {
      icon: FaUserNurse,
      label: "Nurse / Vitals Queue",
      path: "/dashboard/hr/nurse-queue",
      active: location.pathname === "/dashboard/hr/nurse-queue",
    },
    {
      icon: FaUserFriends,
      label: "Patient Directory",
      path: "/dashboard/hr/patients",
      active: location.pathname.startsWith("/dashboard/hr/patients"),
    },
    {
      icon: FaUsers,
      label: "Staff & Leave Management",
      path: "/dashboard/hr/staff",
      active: location.pathname.startsWith("/dashboard/hr/staff"),
    },
    {
      icon: FaCalendarAlt,
      label: "Rota & Leave",
      path: "/staff/rota",
      active: location.pathname.startsWith("/staff/rota"),
    },
    {
      icon: FaIdBadge,
      label: "Staff Attendance Logs",
      path: "/dashboard/hr/attendance",
      active: location.pathname === "/dashboard/hr/attendance",
    },
    {
      icon: FaPercent,
      label: "Discounts",
      path: "/dashboard/hr/discounts",
      active: location.pathname === "/dashboard/hr/discounts",
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;
