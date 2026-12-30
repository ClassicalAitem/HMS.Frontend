import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAppSelector } from '@/store/hooks';
import { rememberPage, resetPage } from '@/utils/lastPage';

/** Notes the page every signed-in person is on, so they return to it after an automatic logout. */
const RememberPage = () => {
  const location = useLocation();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);

  useEffect(() => {
    if (isAuthenticated) rememberPage(location);
    else resetPage();
  }, [isAuthenticated, location]);

  return null;
};

export default RememberPage;
