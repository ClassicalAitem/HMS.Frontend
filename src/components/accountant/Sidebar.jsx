import React from "react";
import { LuBedDouble, LuBookOpen, LuHandCoins, LuLayoutDashboard, LuPill, LuTrendingUp, LuUsers, LuWallet } from "react-icons/lu";
import { useLocation } from "react-router-dom";
import SidebarShell from "@/components/common/shell/SidebarShell";

const Sidebar = ({ onCloseSidebar }) => {
  const location = useLocation();

  const menuItems = [
    {
      icon: LuLayoutDashboard,
      label: "Dashboard",
      path: "/accountant/dashboard",
      active: location.pathname === "/accountant/dashboard",
    },
    {
      icon: LuTrendingUp,
      label: "Revenue & Channels",
      path: "/accountant/revenue",
      active: location.pathname === "/accountant/revenue",
    },
    {
      icon: LuWallet,
      label: "Expenses",
      path: "/accountant/expenses",
      active: location.pathname === "/accountant/expenses",
    },
    {
      icon: LuHandCoins,
      label: "Owed to Patients",
      path: "/accountant/owed",
      active: location.pathname === "/accountant/owed",
    },
    {
      icon: LuBookOpen,
      label: "Account Ledger",
      path: "/accountant/ledger",
      active: location.pathname === "/accountant/ledger",
    },
    {
      icon: LuUsers,
      label: "Patients & Dependants",
      path: "/accountant/patients",
      active: location.pathname.startsWith("/accountant/patients"),
    },
    {
      icon: LuBedDouble,
      label: "Admitted",
      path: "/admitted-patients",
      active: location.pathname === "/admitted-patients",
      count: "admitted",
    },
    {
      icon: LuPill,
      label: "Drugs & Consumables",
      path: "/accountant/inventory-balance",
      active: location.pathname === "/accountant/inventory-balance",
    },
  ];

  return <SidebarShell items={menuItems} onCloseSidebar={onCloseSidebar} />;
};

export default Sidebar;
