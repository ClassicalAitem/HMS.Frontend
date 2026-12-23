import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { FaChevronLeft, FaChevronRight } from 'react-icons/fa';
import { getHolidays, getMySchedules, getSchedules } from '@/services/api/rotaAPI';
import { lagosClock } from '@/utils/shiftTimes';

// --- Shift schedule helpers (local, noon-anchored to avoid timezone drift) ---
const toDayKey = (value) => {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const addShiftDays = (date, n) => {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
};
const startOfShiftWeek = (date) => {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
  return d;
};
const showShiftDate = (value) =>
  new Date(`${toDayKey(value)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const SHIFT_LABELS = { morning: 'Morning', afternoon: 'Afternoon', night: 'Night', off: 'Off day' };

/**
 * Shows the shifts and times set for a staff member, a week at a time.
 * On a person's own profile (and in the quick Ctrl+S modal) it reads /schedule/mine,
 * which any staff member can call for themselves. When a manager opens another
 * person's profile it reads the admin rota for that staff id instead.
 */
const MyShiftsPanel = ({ userId, isViewingOther = false }) => {
  const [schedule, setSchedule] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(false);
  const [weekStart, setWeekStart] = useState(() => startOfShiftWeek(new Date()));

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addShiftDays(weekStart, i)), [weekStart]);
  const keys = useMemo(() => days.map(toDayKey), [days]);
  const todayKey = toDayKey(new Date());
  const holidaySet = useMemo(() => new Set(holidays.map((h) => toDayKey(h.date))), [holidays]);

  const fetchSchedule = useCallback(async () => {
    setLoading(true);
    try {
      const [rows, phs] = await Promise.all([
        isViewingOther && userId
          ? getSchedules({ staffId: userId, date: keys.join(','), limit: 'all' })
          : getMySchedules({ date: keys.join(',') }),
        getHolidays({ date: keys.join(',') }).catch(() => []),
      ]);
      setSchedule(Array.isArray(rows) ? rows : []);
      setHolidays(Array.isArray(phs) ? phs : []);
    } catch (err) {
      console.warn('Could not load shift schedule:', err?.message);
      setSchedule([]);
      setHolidays([]);
    } finally {
      setLoading(false);
    }
  }, [isViewingOther, userId, keys]);

  useEffect(() => {
    fetchSchedule();
  }, [fetchSchedule]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className="btn btn-ghost btn-xs btn-circle"
          onClick={() => setWeekStart((w) => addShiftDays(w, -7))}
          title="Previous week"
        >
          <FaChevronLeft className="w-3 h-3" />
        </button>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-base-content/70 whitespace-nowrap">
            {showShiftDate(days[0])} – {showShiftDate(days[6])}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => setWeekStart(startOfShiftWeek(new Date()))}
          >
            This week
          </button>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-xs btn-circle"
          onClick={() => setWeekStart((w) => addShiftDays(w, 7))}
          title="Next week"
        >
          <FaChevronRight className="w-3 h-3" />
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="skeleton h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {days.map((day, i) => {
            const key = keys[i];
            const entry = schedule.find((s) => toDayKey(s.date) === key);
            const isToday = key === todayKey;
            const isOff = entry?.shift === 'off';
            const isHoliday = holidaySet.has(key);
            const dayOwed = isHoliday && entry && !isOff;
            return (
              <div
                key={key}
                className={`rounded-xl border p-2.5 text-center ${
                  isHoliday ? 'border-secondary/50 bg-secondary/10' : isToday ? 'border-primary/60 bg-primary/5' : 'border-base-200'
                }`}
              >
                <p className="text-[11px] font-semibold text-base-content/60">
                  {day.toLocaleDateString('en-GB', { weekday: 'short' })}
                </p>
                <p className="text-xs font-medium text-base-content/80">{showShiftDate(day)}</p>
                {isHoliday && <span className="badge badge-secondary badge-xs font-bold mt-1">PH</span>}
                {entry ? (
                  <div className="mt-1.5">
                    <p className={`text-xs font-bold ${isOff ? 'text-base-content/50' : 'text-primary'}`}>
                      {SHIFT_LABELS[entry.shift] || entry.shift}
                    </p>
                    {!isOff && (
                      <p className="text-[11px] text-base-content/60 mt-0.5">
                        {entry.startsAt && entry.endsAt
                          ? `${lagosClock(entry.startsAt)} – ${lagosClock(entry.endsAt)}`
                          : 'No times set'}
                      </p>
                    )}
                    {dayOwed && <p className="text-[11px] font-semibold text-secondary mt-0.5">Day owed</p>}
                  </div>
                ) : (
                  <p className="mt-2 text-[11px] text-base-content/35">No shift</p>
                )}
              </div>
            );
          })}
        </div>
      )}
      {!loading && schedule.length === 0 && (
        <p className="text-xs text-base-content/50 text-center">No shifts have been set for this week yet.</p>
      )}
    </div>
  );
};

export default MyShiftsPanel;
