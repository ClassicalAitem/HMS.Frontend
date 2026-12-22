import React from "react";
import { FaThLarge } from "react-icons/fa";
import { TbCalendarPlus } from "react-icons/tb";
import { GrTask } from "react-icons/gr";
import { BsArrowDownLeft } from "react-icons/bs";
import { FaFileMedical } from "react-icons/fa";
import { useLocation } from "react-router-dom";
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();



  const fromIncoming = location.state && location.state.from === 'incoming';

  const menuItems = [
    {
      icon: FaThLarge,
      label: "Dashboard",
      path: "/dashboard/surgeon",
      active: location.pathname === "/dashboard/surgeon",
    },
    {
      icon: BsArrowDownLeft,
      label: "Incoming",
      path: "/dashboard/surgeon/incoming",
      active: fromIncoming || location.pathname.startsWith("/dashboard/surgeon/incoming"),
    },
    {
      icon: GrTask,
      label: "Assigned Task",
      path: "/dashboard/surgeon/assignedTask",
      active: location.pathname.startsWith("/dashboard/surgeon/assignedTask"),
    },
    {
      icon: TbCalendarPlus,
      label: "Appointments",
      path: "/dashboard/surgeon/appointments",
      active: location.pathname.startsWith("/dashboard/surgeon/appointments"),
    },
    {
      icon: FaFileMedical,
      label: "Surgical Notes",
      path: "/dashboard/surgeon/surgical-notes",
      active: location.pathname.startsWith("/dashboard/surgeon/surgical-notes"),
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;
