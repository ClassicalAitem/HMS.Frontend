import { useEffect, useState } from 'react';
import { festiveNow, festiveSeason, lagosYear, newYearCountdown, untilLagosMidnight } from '@/utils/festive';

const read = () => {
  const now = festiveNow();
  return { season: festiveSeason(now), year: lagosYear(now), countdown: newYearCountdown(now) };
};

/** What to celebrate now, on Lagos time. Runs on this computer only and never calls the server. */
export const useFestive = () => {
  const [festive, setFestive] = useState(read);

  useEffect(() => {
    let timer;
    const look = () => {
      const next = read();
      setFestive((last) => (Object.keys(next).every((key) => next[key] === last[key]) ? last : next));
      // Every few seconds, because the server can correct a wrong clock, then closely before midnight.
      timer = setTimeout(look, untilLagosMidnight(festiveNow()) > 20_000 ? 5_000 : 200);
    };
    look();
    return () => clearTimeout(timer);
  }, []);

  return festive;
};
