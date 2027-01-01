import React, { Fragment, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MdLockOutline } from 'react-icons/md';
import { FiChevronDown, FiLogOut } from 'react-icons/fi';
import { LuMessageSquare } from 'react-icons/lu';
import { useAppSelector } from '@/store/hooks';
import { useNotifications } from '@/contexts/NotificationContext';
import { getDisplayName, getInitials, getRoleLabel } from '@/utils/rolePaths';
import { openLogoutPrompt, usePublishNav, useShell } from './shellStore';

const formatBadge = (badge) => (typeof badge === 'number' && badge > 99 ? '99+' : badge);

const foldKey = (label) => `sidebar-open:${label}`;
const wasLeftOpen = (label) => {
  try {
    return localStorage.getItem(foldKey(label)) === '1';
  } catch {
    return false;
  }
};

/** The items marked `fold`, under one button. Closed until opened, or until the current page is inside it. */
const useFold = (items) => {
  const folded = items.filter((item) => item.fold);
  const label = folded[0]?.fold.label;
  const activePath = folded.find((item) => item.active)?.path;
  const [open, setOpen] = useState(() => Boolean(activePath) || wasLeftOpen(label));

  useEffect(() => {
    if (activePath) setOpen(true);
  }, [activePath]);

  const toggle = () => {
    try {
      localStorage.setItem(foldKey(label), open ? '0' : '1');
    } catch {
      // It still opens and closes, it just is not remembered.
    }
    setOpen(!open);
  };
  return { first: folded[0]?.path, open, toggle };
};

/**
 * One sidebar for every role. Each role supplies only its menu items:
 * { icon, label, path, active, badge, section }. `section` puts a heading above the item.
 * `count: 'admitted'` shows how many patients are admitted, `count: 'tasks'` a nurse's open tasks.
 * Messages is added for every role: right under Incoming, or second where there is no Incoming.
 * Items with the same `fold: { icon, label }` go under one button that opens and closes them.
 */
const SidebarShell = ({ items: roleItems, onCloseSidebar }) => {
  const location = useLocation();
  const { admittedCount, openTaskCount } = useNotifications();
  const unreadChats = useShell('unreadChats');
  const collapsed = useShell('collapsed');
  const { user } = useAppSelector((state) => state.auth);
  const menu = roleItems.map((item) => {
    if (item.count === 'admitted') return { ...item, badge: admittedCount, badgeWord: 'admitted', quietBadge: true };
    if (item.count === 'tasks') return { ...item, badge: openTaskCount, badgeWord: 'to do' };
    return item;
  });
  const messagesAt = Math.max(0, menu.findIndex((item) => item.label === 'Incoming')) + 1;
  // The header and the search box already list Messages themselves
  usePublishNav(menu);
  const items = [
    ...menu.slice(0, messagesAt),
    {
      icon: LuMessageSquare,
      label: 'Messages',
      path: '/messages',
      active: location.pathname.startsWith('/messages'),
      badge: unreadChats,
      badgeWord: 'unread',
    },
    ...menu.slice(messagesAt),
  ];
  const fold = useFold(items);

  const photo = user?.profilePicture || user?.profileImage;
  const name = getDisplayName(user);

  return (
    <aside data-sidebar="true" className="flex h-full w-full flex-col border-r border-base-300 bg-base-100 pt-16">
      <nav aria-label="Main menu" className="min-h-0 flex-1 space-y-1 overflow-y-auto overflow-x-hidden px-3 py-4">
        {items.map(({ icon: Icon, label, path, active, badge, badgeWord = 'waiting', quietBadge, section, fold: group }) => (
          <Fragment key={path}>
          {section && (
            <p className="shell-label px-3 pb-1 pt-3 text-xs font-semibold text-base-content/60 first:pt-0">{section}</p>
          )}
          {group && path === fold.first && (
            <button
              type="button"
              onClick={fold.toggle}
              aria-expanded={fold.open}
              title={collapsed ? group.label : undefined}
              className="shell-link w-full"
            >
              <group.icon className="h-[1.15rem] w-[1.15rem] shrink-0" />
              <span className="shell-label flex-1 truncate text-left">{group.label}</span>
              <FiChevronDown className={`shell-label h-4 w-4 shrink-0 transition-transform ${fold.open ? 'rotate-180' : ''}`} />
            </button>
          )}
          {(!group || fold.open) && (
          <Link
            to={path}
            onClick={onCloseSidebar}
            aria-current={active ? 'page' : undefined}
            title={collapsed ? label : undefined}
            className={`shell-link ${active ? 'shell-link-active' : ''}`}
          >
            <Icon className="h-[1.15rem] w-[1.15rem] shrink-0" />
            <span className="shell-label flex-1 truncate">{label}</span>
            {Boolean(badge) && (
              <span
                className={`shell-badge ${quietBadge ? 'shell-badge-quiet' : ''}`}
                aria-label={typeof badge === 'number' ? `${badge} ${badgeWord}` : undefined}
              >
                {formatBadge(badge)}
              </span>
            )}
          </Link>
          )}
          </Fragment>
        ))}
      </nav>

      <div className="space-y-1 border-t border-base-300 p-3">
        <Link
          to="/change-password"
          onClick={onCloseSidebar}
          title={collapsed ? 'Change password' : undefined}
          className={`shell-link ${location.pathname === '/change-password' ? 'shell-link-active' : ''}`}
        >
          <MdLockOutline className="h-[1.15rem] w-[1.15rem] shrink-0" />
          <span className="shell-label">Change password</span>
        </Link>
        <button
          type="button"
          onClick={openLogoutPrompt}
          title={collapsed ? 'Log out' : undefined}
          className="shell-link w-full hover:!bg-error/10 hover:!text-error"
        >
          <FiLogOut className="h-[1.15rem] w-[1.15rem] shrink-0" />
          <span className="shell-label">Log out</span>
        </button>
        <Link
          to="/profile"
          onClick={onCloseSidebar}
          title={collapsed ? name : 'View profile'}
          className="mt-2 flex items-center gap-3 overflow-hidden rounded-xl p-1.5 transition-colors hover:bg-base-200"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/12 text-xs font-bold text-primary">
            {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : getInitials(user)}
          </span>
          <span className="shell-label min-w-0">
            <span className="block truncate text-sm font-semibold capitalize text-base-content">{name}</span>
            <span className="block truncate text-xs text-base-content/60">{getRoleLabel(user)}</span>
          </span>
        </Link>
      </div>
    </aside>
  );
};

export default SidebarShell;
