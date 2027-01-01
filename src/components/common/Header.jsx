import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { FaBell } from "react-icons/fa";
import { FiMenu, FiMessageSquare, FiRefreshCw, FiSearch, FiSidebar } from "react-icons/fi";
import { useAppSelector } from "@/store/hooks";
import HospitalFavicon from "@/assets/images/favicon.svg";
import useChatSocket from "@/hook/useChatSocket";
import ChatDrawer from "@/components/chat/ChatDrawer";
import { getRoleLabel } from "@/utils/rolePaths";
import { openEmergencyCall } from "@/utils/emergencyCall";
import ThemeSwitcher from "./ThemeSwitcher";
import CommandPalette from "./shell/CommandPalette";
import { NotificationMenu, UserMenu } from "./shell/HeaderMenus";
import { openCommandPalette, toggleRail, useShell } from "./shell/shellStore";

export const getRolePatientsPath = (role = "") => {
  const norm = (role || "").toLowerCase().trim().replace(/_/g, "-");
  switch (norm) {
    case "doctor":
      return "/dashboard/doctor/patientshistory";
    case "nurse":
      return "/dashboard/nurse/patient";
    case "front-desk":
    case "frontdesk":
    case "receptionist":
      return "/frontdesk/patients";
    case "cashier":
      return "/cashier/patients";
    case "accountant":
    case "account-officer":
      return "/accountant/patients";
    case "hmo":
      return "/dashboard/hmo/patients";
    case "admin":
      return "/dashboard/admin/patients";
    case "super-admin":
    case "developer":
    case "superadmin":
      return "/superadmin/patients";
    case "pharmacist":
      return "/dashboard/pharmacist/patients";
    case "medical-director":
    case "medical_director":
      return "/dashboard/medical-director/patients";
    case "medical-laboratory":
    case "laboratory":
    case "lab-technician":
      return "/dashboard/laboratory/patients";
    case "sonographer":
      return "/dashboard/sonographer/patients";
    case "human-resource":
    case "hr":
      return "/dashboard/hr/patients";
    case "surgeon":
      return "/dashboard/surgeon/incoming";
    default:
      return "/frontdesk/patients";
  }
};

const SHARED_PAGES = [
  ["/profile", "Profile"],
  ["/messages", "Messages"],
  ["/tickets", "Support and tickets"],
  ["/change-password", "Change password"],
];

const Header = ({ onToggleSidebar }) => {
  const { pathname } = useLocation();
  const { user } = useAppSelector((state) => state.auth);
  const nav = useShell("nav");
  const collapsed = useShell("collapsed");
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [requestedChat, setRequestedChat] = useState(null);
  const { unreadCount } = useChatSocket();
  const navigate = useNavigate();
  const isNurse = String(user?.role || user?.accountType || "").toLowerCase().trim() === "nurse";

  // A click on a message pop-up opens that chat beside the page, so nothing being typed is lost.
  useEffect(() => {
    const open = ({ detail }) => {
      if (pathname.startsWith("/messages")) {
        navigate(`/messages?conversationId=${encodeURIComponent(detail.conversationId)}`);
        return;
      }
      setRequestedChat({ id: detail.conversationId });
      setIsChatOpen(true);
    };
    window.addEventListener("hms:open-chat", open);
    return () => window.removeEventListener("hms:open-chat", open);
  }, [pathname, navigate]);

  const shared = SHARED_PAGES.find(([path]) => pathname.startsWith(path));
  const current = shared ? null : nav.find((item) => item.active);
  const title = shared?.[1] || current?.label || "Kolak Hospital";
  const isSubPage = current && current.path !== pathname;

  return (
    <div className="h-16 shrink-0">
      <header className="fixed inset-x-0 top-0 z-[60] flex h-16 items-center border-b border-base-300 bg-base-100">
        <div className="shell-brand hidden h-full shrink-0 items-center gap-2.5 overflow-hidden border-r border-base-300 px-4 lg:flex">
          <img src={HospitalFavicon} alt="Kolak Hospital" className="h-9 w-auto shrink-0" />
          <div className="shell-label leading-tight">
            <span className="block text-lg font-bold text-base-content">Kolak</span>
            <span className="block text-xs text-base-content/60">Hospital</span>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-2 px-3 lg:px-4">
          <button type="button" onClick={onToggleSidebar} className="header-icon lg:hidden" aria-label={unreadCount ? `Open menu, ${unreadCount} unread messages` : "Open menu"}>
            <FiMenu className="h-5 w-5" />
            {unreadCount > 0 && <span className="header-dot">{unreadCount > 9 ? "9+" : unreadCount}</span>}
          </button>
          <button
            type="button"
            onClick={toggleRail}
            className="header-icon hidden lg:inline-flex"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <FiSidebar className="h-[1.1rem] w-[1.1rem]" />
          </button>

          <div className="min-w-0 leading-tight">
            <p className="hidden truncate text-xs text-base-content/60 sm:block">{getRoleLabel(user)}</p>
            <p className="truncate text-sm font-semibold text-base-content sm:text-base">
              {isSubPage ? (
                <>
                  <Link to={current.path} className="hover:text-primary hover:underline">{title}</Link>
                  <span className="font-normal text-base-content/50"> / Details</span>
                </>
              ) : (
                title
              )}
            </p>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
            <button
              type="button"
              onClick={openCommandPalette}
              aria-label="Search patients and pages"
              className="header-icon md:mr-2 md:w-60 md:justify-start md:gap-2 md:rounded-xl md:border md:border-base-300 md:bg-base-200/60 md:px-3 xl:w-80"
            >
              <FiSearch className="h-[1.1rem] w-[1.1rem] shrink-0" />
              <span className="hidden flex-1 truncate text-left text-sm font-normal md:inline">Search patients or pages</span>
            </button>
            {isNurse && (
              <button
                type="button"
                onClick={() => openEmergencyCall()}
                className="btn btn-error btn-sm mr-1 text-white"
                aria-label="Emergency: call a doctor"
                title="Emergency: call a doctor"
              >
                <FaBell className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Emergency</span>
              </button>
            )}
            <NotificationMenu />
            {/* Messages is in the sidebar. Only a page without one still needs it here. */}
            {!onToggleSidebar && (
              <button
                type="button"
                onClick={() => setIsChatOpen(true)}
                className="header-icon"
                title="Messages"
                aria-label={unreadCount ? `Messages, ${unreadCount} unread` : "Messages"}
              >
                <FiMessageSquare className="h-[1.1rem] w-[1.1rem]" />
                {unreadCount > 0 && <span className="header-dot">{unreadCount > 9 ? "9+" : unreadCount}</span>}
              </button>
            )}
            <span className="hidden items-center gap-1 sm:flex">
              <ThemeSwitcher />
              <button type="button" onClick={() => window.location.reload()} className="header-icon" title="Refresh page" aria-label="Refresh page">
                <FiRefreshCw className="h-4 w-4" />
              </button>
            </span>
            <UserMenu />
          </div>
        </div>
      </header>

      <CommandPalette patientsPath={getRolePatientsPath(user?.role || user?.accountType)} />
      <ChatDrawer isOpen={isChatOpen} requestedChat={requestedChat} onClose={() => setIsChatOpen(false)} />
    </div>
  );
};

export default Header;
