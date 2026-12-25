import React, { useState } from 'react';
import { Header } from '@/components/common';
import ShiftCountdown from '@/components/common/ShiftCountdown';

/**
 * Unified Layout Shell for all role-based dashboards in KOLAK HMS.
 * Ensures consistent styling, background, drawer behavior, desktop collapse,
 * and padding across all roles.
 */
const BaseRoleLayout = ({ children, Sidebar, sidebarProps = {} }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  // Desktop collapse is handled by the shared shell store, see SidebarShell
  const toggleSidebar = () => setIsSidebarOpen((prev) => !prev);

  const closeSidebar = () => {
    setIsSidebarOpen(false);
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-base-200">
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={closeSidebar}
          aria-label="Close sidebar backdrop"
        />
      )}

      <div
        className={`fixed inset-y-0 left-0 z-50 w-[82vw] max-w-[280px] h-full lg:h-full shrink-0 transform transition-all duration-300 ease-in-out lg:static lg:w-64 lg:translate-x-0 ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {Sidebar && <Sidebar onCloseSidebar={closeSidebar} {...sidebarProps} />}
      </div>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-base-200">
        <Header onToggleSidebar={toggleSidebar} />

        <main className="hms-main flex h-full min-h-0 flex-1 flex-col overflow-y-auto p-2 py-1 sm:p-4 lg:p-6">
          <ShiftCountdown />
          {children}
        </main>
      </div>
    </div>
  );
};

export default BaseRoleLayout;

