import { formatPaymentDestinations } from './paymentDestination'
import { fullNameOf, personName, receiptSubject } from './person'
import { formatNigeriaDateTime } from './formatDateTimeUtils'

/** How a receipt from the server is shown in the payment record tables. */
export const toReceiptRow = (receipt) => {
  const subject = receiptSubject(receipt)
  const { dependantId, patient: guardian } = subject

  return {
    id: receipt.id,
    receiptId: receipt.id,
    transactionId: receipt.reference || 'N/A',
    name: personName(subject, 'N/A'),
    isForDependant: !!dependantId,
    guardianName: dependantId ? fullNameOf(guardian) || null : null,
    paymentMethod: receipt.paymentMethod || 'N/A',
    paymentDestination: formatPaymentDestinations(receipt),
    paidBy: receipt.paidBy || 'N/A',
    status: receipt.status || 'pending',
    amountNum: Number(receipt.amountPaid || 0),
    amount: `₦ ${Number(receipt.amountPaid || 0).toLocaleString()}`,
    dateTime: formatNigeriaDateTime(receipt.paidAt || receipt.createdAt),
    cashierName: fullNameOf(receipt.cashier) || 'N/A',
    bankName: receipt.bankName || 'N/A',
    senderName: receipt.senderName || 'N/A',
  }
}
