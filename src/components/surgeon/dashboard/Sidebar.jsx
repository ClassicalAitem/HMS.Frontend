import React from "react";
import { LuBedDouble, LuCalendarClock, LuInbox, LuLayoutDashboard, LuListTodo, LuNotebookPen } from "react-icons/lu";
import { useLocation } from "react-router-dom";
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();



  const fromIncoming = location.state && location.state.from === 'incoming';

  const menuItems = [
    {
      icon: LuLayoutDashboard,
      label: "Dashboard",
      path: "/dashboard/surgeon",
      active: location.pathname === "/dashboard/surgeon",
    },
    {
      icon: LuInbox,
      label: "Incoming",
      path: "/dashboard/surgeon/incoming",
      active: fromIncoming || location.pathname.startsWith("/dashboard/surgeon/incoming"),
    },
    {
      icon: LuBedDouble,
      label: "Admitted",
      path: "/admitted-patients",
      active: location.pathname === "/admitted-patients",
      count: "admitted",
    },
    {
      icon: LuListTodo,
      label: "Nurse Tasks",
      path: "/dashboard/surgeon/assignedTask",
      active: location.pathname.startsWith("/dashboard/surgeon/assignedTask"),
    },
    {
      icon: LuCalendarClock,
      label: "Appointments",
      path: "/dashboard/surgeon/appointments",
      active: location.pathname.startsWith("/dashboard/surgeon/appointments"),
    },
    {
      icon: LuNotebookPen,
      label: "Surgical Notes",
      path: "/dashboard/surgeon/surgical-notes",
      active: location.pathname.startsWith("/dashboard/surgeon/surgical-notes"),
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;
