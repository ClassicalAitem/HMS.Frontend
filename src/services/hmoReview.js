import toast from 'react-hot-toast';
import { updateBilling } from '@/services/api/billingAPI';

/**
 * Saves the HMO's decisions or claims on a bill. The server works out what the patient owes; when they had
 * already paid for something the HMO now covers, it keeps that money as their credit and staff are told.
 */
export const saveHmoReview = async (billingId, data) => {
  const response = await updateBilling(billingId, data);
  const credit = Number(response?.data?.creditGiven) || 0;
  if (credit > 0) {
    toast.success(`The patient had already paid ₦${credit.toLocaleString()} of this. It is now their credit.`, { duration: 8000 });
  }
  return response;
};
