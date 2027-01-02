import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAppSelector } from '@/store/hooks';
import { notePage } from '@/services/api/staffActivityAPI';
import { isLoginPath } from '@/utils/loginPath';

/** Passing through a page on the way to another is not opening it. */
const STAYED_MS = 1500;

/** Tells the server which pages a signed-in person opens, for the Staff Activity table. */
const NotePages = () => {
  const { pathname } = useLocation();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);

  useEffect(() => {
    if (!isAuthenticated || isLoginPath(pathname)) return undefined;
    const timer = setTimeout(() => notePage(pathname).catch(() => {}), STAYED_MS);
    return () => clearTimeout(timer);
  }, [isAuthenticated, pathname]);

  return null;
};

export default NotePages;
