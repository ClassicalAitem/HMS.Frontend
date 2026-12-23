import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAllBillings, getAllReceiptByPatientId } from '@/services/api/billingAPI';
import { belongsToSubject, newestFirst, summariseBill, toList, totalBills } from '@/utils/patientBills';

/** Bills and receipts of one patient, or of one dependant when dependantId is given. */
const usePatientBills = (patientId, dependantId = null) => {
  const [state, setState] = useState({ rawBills: [], receipts: [], error: '', loading: true });
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latestRequest.current;
    if (!patientId) {
      setState({ rawBills: [], receipts: [], error: '', loading: false });
      return;
    }
    const [billing, receipt] = await Promise.allSettled([
      getAllBillings({ patientId, ...(dependantId ? { dependantId } : {}) }),
      getAllReceiptByPatientId(patientId),
    ]);
    // The page moved on to someone else while this was loading
    if (request !== latestRequest.current) return;

    const pick = (result, key) =>
      result.status === 'fulfilled'
        ? newestFirst(toList(result.value, key).filter((record) => belongsToSubject(record, dependantId)))
        : [];
    setState({
      rawBills: pick(billing, 'billings'),
      receipts: pick(receipt, 'receipts'),
      error: [
        billing.status === 'rejected' && 'Could not load the bills.',
        receipt.status === 'rejected' && 'Could not load the receipts.',
      ].filter(Boolean).join(' '),
      loading: false,
    });
  }, [patientId, dependantId]);

  useEffect(() => {
    setState((previous) => ({ ...previous, loading: true }));
    load();
    return () => {
      latestRequest.current += 1;
    };
  }, [load]);

  const { rawBills, receipts, error, loading } = state;
  const bills = useMemo(() => rawBills.map((bill) => summariseBill(bill, receipts)), [rawBills, receipts]);
  const totals = useMemo(() => totalBills(bills), [bills]);

  return { bills, receipts, totals, error, loading, reload: load };
};

export default usePatientBills;
