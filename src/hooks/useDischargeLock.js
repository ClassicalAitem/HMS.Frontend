import { useEffect, useState } from 'react';
import { getDischargeLockTime } from '@/utils/dischargeLock';
import { serverNow } from '@/utils/serverClock';

/** Whether a discharged admission is view only now. A page left open locks by itself when the time comes. */
const useDischargeLock = (admission) => {
  const locksAt = getDischargeLockTime(admission);
  const [now, setNow] = useState(serverNow);
  const isLocked = locksAt !== null && now >= locksAt;

  useEffect(() => {
    if (locksAt === null || isLocked) return undefined;
    const timer = setInterval(() => setNow(serverNow()), 15000);
    return () => clearInterval(timer);
  }, [locksAt, isLocked]);

  return { isLocked, locksAt };
};

export default useDischargeLock;
