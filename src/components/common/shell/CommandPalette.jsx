import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { FiSearch, FiUser, FiMessageSquare, FiLifeBuoy, FiLogOut, FiCommand, FiList } from 'react-icons/fi';
import { useAppSelector } from '@/store/hooks';
import { getPatients } from '@/services/api/patientsAPI';
import { getInitials, getPatientPath } from '@/utils/rolePaths';
import { openLogoutPrompt, useShell } from './shellStore';

const matches = (text, tokens) => tokens.every((t) => text.toLowerCase().includes(t));

const PaletteDialog = ({ onClose, patientsPath }) => {
  const navigate = useNavigate();
  const { user } = useAppSelector((state) => state.auth);
  const nav = useShell('nav');
  const [query, setQuery] = useState('');
  const [patients, setPatients] = useState([]);
  const [status, setStatus] = useState('idle'); // idle | loading | done | error
  const [selected, setSelected] = useState(0);
  const listRef = useRef(null);
  const term = query.trim();
  const canOpenPatients = Boolean(getPatientPath(user, 'x'));

  useEffect(() => {
    setSelected(0);
    setPatients([]);
    if (term.length < 2 || !canOpenPatients) {
      setStatus('idle');
      return undefined;
    }
    let current = true;
    setStatus('loading');
    const timer = setTimeout(async () => {
      try {
        const res = await getPatients({ search: term, limit: 8 });
        if (!current) return;
        setPatients((res?.data || []).slice(0, 8));
        setStatus('done');
      } catch {
        if (current) setStatus('error');
      }
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [term, canOpenPatients]);

  const sections = useMemo(() => {
    const tokens = term.toLowerCase().split(/\s+/).filter(Boolean);
    const pages = nav.map((i) => ({ id: i.path, label: i.label, icon: i.icon, badge: i.badge, run: () => navigate(i.path) }));
    const actions = [
      { id: 'messages', label: 'Open messages', icon: FiMessageSquare, run: () => navigate('/messages') },
      { id: 'tickets', label: 'Support and tickets', icon: FiLifeBuoy, run: () => navigate('/tickets') },
      { id: 'profile', label: 'My profile', icon: FiUser, run: () => navigate('/profile') },
      { id: 'shortcuts', label: 'Keyboard shortcuts', icon: FiCommand, run: () => window.openShortcutsGuide?.() },
      { id: 'logout', label: 'Log out', icon: FiLogOut, run: openLogoutPrompt },
    ];
    const people = patients.map((p) => ({
      id: `patient-${p.id}`,
      label: [p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ') || 'Unnamed patient',
      detail: [p.hospitalId, p.gender, p.phone].filter(Boolean).join('  ·  '),
      initials: getInitials(p),
      run: () => navigate(getPatientPath(user, p.id), { state: { patientSnapshot: p } }),
    }));
    if (term && canOpenPatients) {
      people.push({
        id: 'all-patients',
        label: `See all matches for “${term}” in the patient list`,
        icon: FiList,
        run: () => {
          navigate(`${patientsPath}?search=${encodeURIComponent(term)}`);
          setTimeout(() => window.dispatchEvent(new CustomEvent('apply-table-search', { detail: { query: term } })), 60);
        },
      });
    }
    return [
      { title: 'Patients', items: people },
      { title: 'Go to', items: pages.filter((i) => matches(i.label, tokens)) },
      { title: 'Actions', items: actions.filter((i) => matches(i.label, tokens)) },
    ].filter((s) => s.items.length);
  }, [term, nav, patients, navigate, user, canOpenPatients, patientsPath]);

  const flat = sections.flatMap((s) => s.items);
  const activeIndex = Math.min(selected, Math.max(flat.length - 1, 0));

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const choose = (item) => {
    if (!item) return;
    onClose();
    item.run();
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (flat.length) setSelected((activeIndex + (e.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      // Results still belong to the previous keystroke: wait rather than open the wrong record
      if (status !== 'loading') choose(flat[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'Tab') {
      e.preventDefault();
    }
  };

  let index = -1;
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black/45 px-4 pt-[12vh]" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search and commands"
        className="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-base-300 px-4">
          <FiSearch className="h-5 w-5 shrink-0 text-primary" />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={flat.length ? `palette-${activeIndex}` : undefined}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            autoComplete="off"
            spellCheck={false}
            placeholder={canOpenPatients ? 'Patient name, phone or hospital ID, or a page…' : 'Search pages and actions…'}
            className="h-14 w-full bg-transparent text-base text-base-content outline-none placeholder:text-base-content/45"
          />
          {status === 'loading' && <span className="loading loading-spinner loading-sm shrink-0 text-primary" />}
        </div>

        <div id="palette-list" role="listbox" ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-2">
          {status === 'done' && patients.length === 0 && (
            <p className="px-3 py-2 text-sm text-base-content/60">No patient matches “{term}”.</p>
          )}
          {status === 'error' && (
            <p className="px-3 py-2 text-sm text-error">Patient search failed. Check your connection and try again.</p>
          )}
          {!flat.length && status === 'idle' && (
            <p className="px-3 py-6 text-center text-sm text-base-content/60">Nothing matches “{term}”.</p>
          )}
          {sections.map((section) => (
            <div key={section.title} role="group" aria-label={section.title} className="mb-1">
              <p className="px-3 pb-1 pt-2 text-xs font-medium text-base-content/55">{section.title}</p>
              {section.items.map((item) => {
                index += 1;
                const i = index;
                const on = i === activeIndex;
                const Icon = item.icon;
                return (
                  <div
                    key={item.id}
                    id={`palette-${i}`}
                    role="option"
                    aria-selected={on}
                    onMouseMove={() => setSelected(i)}
                    onClick={() => choose(item)}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 ${on ? 'bg-primary/10' : ''}`}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-base-200 text-xs font-semibold text-base-content/70">
                      {Icon ? <Icon className="h-4 w-4" /> : item.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-sm font-medium text-base-content ${item.initials ? 'capitalize' : ''}`}>{item.label}</span>
                      {item.detail && <span className="block truncate text-xs capitalize text-base-content/60">{item.detail}</span>}
                    </span>
                    {Boolean(item.badge) && <span className="shell-badge">{item.badge}</span>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className="hidden gap-4 border-t border-base-300 px-4 py-2 text-xs text-base-content/60 sm:flex">
          <span><kbd className="kbd kbd-xs">↑</kbd> <kbd className="kbd kbd-xs">↓</kbd> move</span>
          <span><kbd className="kbd kbd-xs">Enter</kbd> open</span>
          <span><kbd className="kbd kbd-xs">Esc</kbd> close</span>
        </div>
      </div>
    </div>,
    document.body
  );
};

const CommandPalette = ({ patientsPath }) => {
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    const open = () => setIsOpen(true);
    window.addEventListener('open-command-palette', open);
    return () => window.removeEventListener('open-command-palette', open);
  }, []);
  return isOpen ? <PaletteDialog patientsPath={patientsPath} onClose={() => setIsOpen(false)} /> : null;
};

export default CommandPalette;
