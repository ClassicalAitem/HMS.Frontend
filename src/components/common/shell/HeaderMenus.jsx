import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiBell, FiMoon, FiSun, FiUser, FiLock, FiLogOut, FiCommand, FiCalendar } from 'react-icons/fi';
import { FaClipboardList, FaVial, FaUserClock } from 'react-icons/fa';
import { useAppSelector } from '@/store/hooks';
import { useNotifications } from '@/contexts/NotificationContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getDisplayName, getInitials, getRoleLabel } from '@/utils/rolePaths';
import { openLogoutPrompt, setTextSize, TEXT_SIZES, useShell } from './shellStore';

/** Closes on outside click or Escape. */
const Popover = ({ label, trigger, onOpen, width = 'w-80', children }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => {
          if (!open) onOpen?.();
          setOpen(!open);
        }}
        className="header-icon"
      >
        {trigger}
      </button>
      {open && (
        <div className={`fixed inset-x-3 top-[4.25rem] z-[70] overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 ${width}`}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
};

const timeOf = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export const NotificationMenu = () => {
  const navigate = useNavigate();
  const nav = useShell('nav');
  const { feed, unreadFeed, markFeedRead, clearFeed } = useNotifications();
  const pathFor = (type) => type === 'shift' ? '/staff/rota' : nav.find((i) => (type === 'lab' ? /lab-?results/i : type === 'task' ? /assign(ed)?-?task$/i : /\/incoming$/).test(i.path))?.path;

  return (
    <Popover
      label={unreadFeed ? `Notifications, ${unreadFeed} new` : 'Notifications'}
      onOpen={markFeedRead}
      width="sm:w-96"
      trigger={
        <>
          <FiBell className="h-[1.1rem] w-[1.1rem]" />
          {unreadFeed > 0 && <span className="header-dot">{unreadFeed > 9 ? '9+' : unreadFeed}</span>}
        </>
      }
    >
      {(close) => (
        <>
          <div className="flex items-center justify-between border-b border-base-300 px-4 py-3">
            <h2 className="text-sm font-semibold text-base-content">Notifications</h2>
            {feed.length > 0 && (
              <button type="button" onClick={clearFeed} className="text-xs font-medium text-primary hover:underline">
                Clear all
              </button>
            )}
          </div>
          {feed.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-base-content/60">
              Patients sent to you and finished results will appear here.
            </p>
          ) : (
            <ul className="max-h-[60vh] divide-y divide-base-200 overflow-y-auto">
              {feed.map((n) => {
                const Icon = n.type === 'lab' ? FaVial : n.type === 'task' ? FaClipboardList : FaUserClock;
                const path = pathFor(n.type);
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      disabled={!path}
                      onClick={() => {
                        close();
                        navigate(path);
                      }}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left enabled:hover:bg-base-200"
                    >
                      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${n.type === 'lab' ? 'bg-info/12 text-info' : 'bg-primary/12 text-primary'}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex justify-between gap-2 text-sm">
                          <span className="truncate font-medium capitalize text-base-content">{n.name}</span>
                          <span className="shrink-0 text-xs text-base-content/55">{timeOf(n.at)}</span>
                        </span>
                        <span className="block text-xs text-base-content/70 first-letter:uppercase">{n.status}</span>
                        {n.note && <span className="mt-0.5 block text-xs text-base-content/70">{n.note}</span>}
                        {n.sender && <span className="mt-0.5 block text-xs text-base-content/55">{n.sender}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </Popover>
  );
};

export const UserMenu = () => {
  const { user } = useAppSelector((state) => state.auth);
  const { changeTheme, isDarkTheme } = useTheme();
  const textSize = useShell('textSize');
  const dark = isDarkTheme();
  const row = 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-base-content/80 hover:bg-base-200 hover:text-base-content';

  return (
    <Popover
      label="Account and display"
      width="sm:w-72"
      trigger={
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-content">
          {getInitials(user)}
        </span>
      }
    >
      {(close) => (
        <>
          <div className="border-b border-base-300 px-4 py-3">
            <p className="truncate text-sm font-semibold capitalize text-base-content">{getDisplayName(user)}</p>
            <p className="truncate text-xs text-base-content/60">{getRoleLabel(user)}</p>
          </div>
          <div className="p-2">
            <Link to="/profile" onClick={close} className={row}><FiUser /> My profile</Link>
            <button type="button" className={row} onClick={() => { close(); window.dispatchEvent(new Event('open-shifts')); }}>
              <FiCalendar /> Shifts
            </button>
            <Link to="/change-password" onClick={close} className={row}><FiLock /> Change password</Link>
            <button type="button" className={row} onClick={() => { close(); window.openShortcutsGuide?.(); }}>
              <FiCommand /> Keyboard shortcuts
            </button>
          </div>
          <div className="space-y-2 border-y border-base-300 p-2">
            <button type="button" className={row} onClick={() => changeTheme(dark ? 'light' : 'dark')}>
              {dark ? <FiSun /> : <FiMoon />} {dark ? 'Switch to light' : 'Switch to dark'}
            </button>
            <div className="flex items-center justify-between gap-3 px-3 pb-1">
              <span className="text-sm text-base-content/80" id="text-size-label">Text size</span>
              <div role="group" aria-labelledby="text-size-label" className="join">
                {TEXT_SIZES.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={s.label}
                    title={s.label}
                    aria-pressed={textSize === s.id}
                    onClick={() => setTextSize(s.id)}
                    className={`btn btn-sm join-item ${textSize === s.id ? 'btn-primary' : ''}`}
                  >
                    <span style={{ fontSize: 12 + i * 3 }}>A</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="p-2">
            <button type="button" className={`${row} hover:!bg-error/10 hover:!text-error`} onClick={() => { close(); openLogoutPrompt(); }}>
              <FiLogOut /> Log out
            </button>
          </div>
        </>
      )}
    </Popover>
  );
};
