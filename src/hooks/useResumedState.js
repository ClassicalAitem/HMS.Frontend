import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { rememberOnPage } from '@/utils/lastPage';

/** useState for an open tab or window that should be open again after an automatic logout. */
export const useResumedState = (name, initial) => {
  const { pathname, state } = useLocation();
  const [value, setValue] = useState(state?.resumedView?.[name] ?? initial);

  useEffect(() => {
    rememberOnPage(pathname, name, value);
  }, [pathname, name, value]);

  return [value, setValue];
};

export default useResumedState;
