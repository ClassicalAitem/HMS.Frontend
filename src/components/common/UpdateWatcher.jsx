import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { isNewBuild, mainFileOf } from '@/utils/appVersion';

const CHECK_MS = 5 * 60_000;
const TRIED = 'reloaded-for-build';

/**
 * A tab left open keeps running the version it started with. This looks for a newer one and loads it the
 * next time the person changes page, so nothing being typed is lost.
 */
const UpdateWatcher = () => {
  const { pathname } = useLocation();
  const newBuild = useRef('');
  const lastPath = useRef(pathname);

  useEffect(() => {
    if (import.meta.env.DEV) return undefined;
    const running = mainFileOf(document.documentElement.outerHTML);
    let checkedAt = Date.now();

    const check = async () => {
      if (document.hidden || newBuild.current) return;
      checkedAt = Date.now();
      try {
        const response = await fetch('/', { cache: 'no-store' });
        const served = response.ok ? mainFileOf(await response.text()) : '';
        if (isNewBuild(running, served, sessionStorage.getItem(TRIED))) newBuild.current = served;
      } catch {
        // Offline. It is checked again later.
      }
    };
    const onReturn = () => {
      if (Date.now() - checkedAt > 60_000) check();
    };
    const timer = setInterval(check, CHECK_MS);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, []);

  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (!newBuild.current) return;
    sessionStorage.setItem(TRIED, newBuild.current);
    window.location.reload();
  }, [pathname]);

  return null;
};

export default UpdateWatcher;
