import { useCallback, useEffect, useState } from 'react';
import { useAppSelector } from '@/store/hooks';

// Lists already loaded, kept in memory only, for the person signed in now.
let owner = null;
let kept = new Map();

const listsOf = (userId) => {
  if (owner !== userId) {
    owner = userId;
    kept = new Map();
  }
  return kept;
};

/** True when a request never got a proper answer: no network, a timeout, or a server error. */
export const gotNoAnswer = (...results) =>
  results.some(({ status, reason }) => {
    const code = reason?.response?.status;
    return status === 'rejected' && (!code || code >= 500);
  });

/**
 * A list that shows what it had last time straight away and is replaced when fresh data arrives.
 * `loading` is only true when there is nothing to show yet. Later loads only set `refreshing`.
 * With `incomplete`, the list already on screen stays, so a network drop never looks like an empty queue.
 */
export const useKeptList = (name) => {
  const userId = useAppSelector((state) => state.auth.user?.id || state.auth.user?._id || null);
  const [items, setShown] = useState(() => listsOf(userId).get(name) || []);
  const [loaded, setLoaded] = useState(() => listsOf(userId).has(name));
  const [refreshing, setRefreshing] = useState(false);

  const setItems = useCallback(
    (next, incomplete = false) => {
      if (incomplete && listsOf(userId).has(name)) return;
      if (userId && !incomplete) listsOf(userId).set(name, next);
      setShown(next);
    },
    [name, userId],
  );

  const setLoading = useCallback((busy) => {
    setRefreshing(busy);
    if (!busy) setLoaded(true);
  }, []);

  return { items, setItems, loading: !loaded, refreshing, setLoading };
};

/** Keeps someone on the page they are reading, unless the list got too short for it. */
export const useKeepPageInRange = (setPage, lastPage) => {
  useEffect(() => {
    setPage((page) => Math.min(page, lastPage));
  }, [setPage, lastPage]);
};
