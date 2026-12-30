import { useCallback, useEffect, useRef, useState } from 'react';
import workDraftAPI from '@/services/api/workDraftAPI';
import { DraftKeeper, markOf } from '@/utils/draftKeeper';

// Lets a form finish filling itself in first, so that is not mistaken for typing.
const SETTLE_MS = 300;
const signedIn = () => Boolean(localStorage.getItem('token'));

/**
 * Autosaves what is typed in a form and puts it back when the same person opens the form again,
 * on any computer. Show the result with <DraftNotice draft={...} />.
 *
 * draftKey  names the form and the patient or record. Include the dependant, so typing about a
 *           child never appears on the parent.
 * value     everything typed, as plain data (files cannot be kept).
 * restore   puts such a value back into the form.
 * ready     false while the form is closed or still loading.
 * version   changes when the saved record changes. Leave out to compare what the form opened with;
 *           use a fixed text for a new record.
 * empty     true when there is nothing worth keeping.
 */
export const useAutosave = ({ draftKey, value, restore, ready = true, version, empty = false }) => {
  const json = JSON.stringify(value);
  const latest = useRef({});
  latest.current = { json, restore, version, empty };
  const keeper = useRef(null);
  const openedWith = useRef(null);
  const [status, setStatus] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (!ready || !draftKey) return undefined;
    const timer = setTimeout(() => {
      const opened = latest.current.json;
      openedWith.current = opened;
      keeper.current = new DraftKeeper({
        key: draftKey,
        api: workDraftAPI,
        json: opened,
        empty: latest.current.empty,
        getBase: () => latest.current.version ?? markOf(opened),
        signedIn,
        onEvent: ({ type, data, savedAt }) => {
          if (type === 'found') {
            latest.current.restore(JSON.parse(data));
            setNotice({ type, savedAt });
          } else if (type === 'changed') setNotice({ type, savedAt, data });
          else setStatus({ type, savedAt });
        },
      });
      keeper.current.start();
    }, SETTLE_MS);
    return () => {
      clearTimeout(timer);
      keeper.current?.close();
      keeper.current = null;
      setNotice(null);
      setStatus(null);
    };
  }, [draftKey, ready]);

  useEffect(() => {
    keeper.current?.update(json, empty);
  }, [json, empty]);

  const dismiss = useCallback(() => setNotice(null), []);
  /** After the form is saved to the record, when the page stays open. */
  const clear = useCallback(() => {
    setNotice(null);
    setStatus(null);
    return keeper.current?.clear();
  }, []);
  /** After the form is saved or cancelled and is about to close. */
  const finish = useCallback(() => {
    setNotice(null);
    setStatus(null);
    keeper.current?.close({ discard: true });
    keeper.current = null;
  }, []);
  const useIt = useCallback(() => {
    if (notice?.data) latest.current.restore(JSON.parse(notice.data));
    setNotice(null);
  }, [notice]);
  const startFresh = useCallback(() => {
    // Work that was only offered is not in the form, so what is in the form stays.
    if (notice?.type === 'found' && openedWith.current) latest.current.restore(JSON.parse(openedWith.current));
    clear();
  }, [notice, clear]);

  return { status, notice, dismiss, clear, finish, useIt, startFresh };
};

export default useAutosave;
