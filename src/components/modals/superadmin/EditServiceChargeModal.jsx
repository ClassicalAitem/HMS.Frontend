import React, { useEffect, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { FaTimes, FaCreditCard } from 'react-icons/fa';
import toast from 'react-hot-toast';
import { updateServiceCharge } from '@/services/api/serviceChargesAPI';
import { getErrorMessage } from '@/utils/errorHandler';
import { SERVICE_CHARGE_CATEGORY, SERVICE_CHARGE_CATEGORY_LABELS } from '@/constants/cardTypes';
import AdmissionIncludedItemsEditor from './AdmissionIncludedItemsEditor';
import AdmissionAdditionalItemsEditor from './AdmissionAdditionalItemsEditor';

const omitMedicationDurations = (items) => items.map((item) => {
  if (item.type !== 'medication') return item;
  const medication = { ...item };
  delete medication.duration;
  return medication;
});

const updateServiceChargeSchema = yup.object({
  service: yup
    .string()
    .min(2, 'Service name must be at least 2 characters')
    .max(100, 'Service name must not exceed 100 characters'),
  category: yup.string(),
  amount: yup.number().max(10000000, 'Amount must not exceed ₦10,000,000'),
  status: yup.string(),
  isBillable: yup.boolean().default(true),
});

const EditServiceChargeModal = ({ isOpen, onClose, onServiceChargeUpdated, serviceCharge }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [admissionAdditionalItems, setAdmissionAdditionalItems] = useState([]);
  const [admissionItems, setAdmissionItems] = useState([]);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    setValue,
    control,
    watch: formWatch,
  } = useForm({
    resolver: yupResolver(updateServiceChargeSchema),
    defaultValues: {
      service: '',
      category: '',
      amount: '',
      status: 'active',
      isBillable: true,
    },
  });

  const isBillable = formWatch('isBillable');
  const watchedCategory = formWatch('category');
  const isAdmission = watchedCategory === SERVICE_CHARGE_CATEGORY.ADMISSION;

  // Prefill form and admission component state when the modal opens.
  useEffect(() => {
    if (serviceCharge && isOpen) {
      reset({
        service: serviceCharge.service || '',
        category: serviceCharge.category || '',
        amount: parseFloat(serviceCharge.amount) || '',
        status: serviceCharge.status || 'active',
        isBillable: serviceCharge.isBillable !== false,
      });

      const savedAdditionalItems = Array.isArray(serviceCharge.admissionAdditionalItems)
        ? serviceCharge.admissionAdditionalItems.map((item) => ({
            ...item,
            price: item.price ?? '',
          }))
        : [];
      const savedNames = new Set(savedAdditionalItems.map((item) => item.name.trim().toLowerCase()));
      const legacyItems = Array.isArray(serviceCharge.admissionCovered)
        ? serviceCharge.admissionCovered
            .filter((name) => typeof name === 'string' && !savedNames.has(name.trim().toLowerCase()))
            .map((name) => ({ name, price: '' }))
        : [];
      setAdmissionAdditionalItems([...savedAdditionalItems, ...legacyItems]);
      setAdmissionItems(
        Array.isArray(serviceCharge.admissionItems)
          ? serviceCharge.admissionItems.map((item) => ({
              ...item,
              price: item.price ?? 0,
            }))
          : []
      );
    }
  }, [serviceCharge, isOpen, reset]);

  // --- Submit ---
  const onSubmit = async (data) => {
    setIsLoading(true);
    try {
      const finalAmount = !data.isBillable ? '0' : data.amount.toString();

      const updateData = {
        service: data.service,
        category: data.category,
        amount: finalAmount,
        status: data.status,
        isBillable: data.isBillable,
        admissionCovered: isAdmission
          ? admissionAdditionalItems.map((item) => item.name.trim())
          : [],
        admissionAdditionalItems: isAdmission ? admissionAdditionalItems : [],
        admissionItems: isAdmission ? omitMedicationDurations(admissionItems) : [],
      };

      await updateServiceCharge(serviceCharge.id || serviceCharge._id, updateData);
      toast.success('Service charge updated successfully!');
      onServiceChargeUpdated?.();
      handleClose();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to update service charge'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    reset();
    setAdmissionAdditionalItems([]);
    setAdmissionItems([]);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 sm:p-6" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>
      <div className="bg-base-100 rounded-xl shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-base-300 shrink-0">
          <div className="flex items-center">
            <div className="flex items-center justify-center w-10 h-10 mr-3 rounded-full bg-primary/10">
              <FaCreditCard className="w-5 h-5 text-primary" />
            </div>
            <h3 className="text-lg font-semibold text-base-content">Edit Service Charge</h3>
          </div>
          <button onClick={handleClose} className="btn btn-ghost btn-sm" disabled={isLoading}>
            <FaTimes className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit(onSubmit)} className="min-h-0 flex flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Service Name */}
            <div>
              <label className="block text-sm font-medium text-base-content/70 mb-2">
                Service Name
              </label>
              <input
                type="text"
                {...register('service')}
                className={`input input-bordered w-full ${errors.service ? 'input-error' : ''}`}
                placeholder="Enter service name"
                disabled={isLoading}
              />
              {errors.service && <p className="text-error text-xs mt-1">{errors.service.message}</p>}
            </div>

            {/* Category */}
            <div>
              <label className="block text-sm font-medium text-base-content/70 mb-2">
                Category
              </label>
              <select
                {...register('category')}
                className={`select select-bordered w-full ${errors.category ? 'select-error' : ''}`}
                disabled={isLoading}
              >
                <option value="">Select category</option>
                {Object.values(SERVICE_CHARGE_CATEGORY).map((category) => (
                  <option key={category} value={category}>
                    {SERVICE_CHARGE_CATEGORY_LABELS[category] || category}
                  </option>
                ))}
              </select>
              {errors.category && <p className="text-error text-xs mt-1">{errors.category.message}</p>}
            </div>
              </div>

            {/* Admission Covered — only when category is Admission */}
            {isAdmission && (
              <div className="space-y-4">
                <AdmissionIncludedItemsEditor
                  items={admissionItems}
                  onChange={setAdmissionItems}
                  disabled={isLoading}
                  showDuration={false}
                />
                <AdmissionAdditionalItemsEditor
                  items={admissionAdditionalItems}
                  onChange={setAdmissionAdditionalItems}
                  disabled={isLoading}
                />
              </div>
            )}

            {/* Billable Checkbox */}
            <div className="flex items-center space-x-3">
              <Controller
                name="isBillable"
                control={control}
                render={({ field }) => (
                  <input
                    type="checkbox"
                    {...field}
                    checked={field.value}
                    onChange={(e) => {
                      field.onChange(e.target.checked);
                      if (!e.target.checked) setValue('amount', 0);
                    }}
                    className="checkbox checkbox-primary"
                    disabled={isLoading}
                  />
                )}
              />
              <label className="text-sm font-medium text-base-content/70">Billable Service</label>
            </div>

            {/* Amount */}
            <div>
              <label className="block text-sm font-medium text-base-content/70 mb-2">
                {isAdmission ? 'Amount per day (₦)' : 'Amount (₦)'}
              </label>
              <input
                type="number"
                {...register('amount', { valueAsNumber: true })}
                className={`input input-bordered w-full ${errors.amount ? 'input-error' : ''}`}
                placeholder="Enter amount"
                min="1"
                max="10000000"
                disabled={isLoading || !isBillable}
              />
              {!isBillable && (
                <p className="text-warning text-xs mt-1">Non-billable services have no charge</p>
              )}
              {isAdmission && isBillable && (
                <p className="text-xs text-base-content/60 mt-1">
                  Admission tariffs are billed per day.
                </p>
              )}
              {errors.amount && <p className="text-error text-xs mt-1">{errors.amount.message}</p>}
            </div>

            {/* Status */}
            <div>
              <label className="block text-sm font-medium text-base-content/70 mb-2">Status</label>
              <select
                {...register('status')}
                className={`select select-bordered w-full ${errors.status ? 'select-error' : ''}`}
                disabled={isLoading}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
              {errors.status && <p className="text-error text-xs mt-1">{errors.status.message}</p>}
            </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-end space-x-3 p-6 pt-4 border-t border-base-300 shrink-0">
            <button type="button" onClick={handleClose} className="btn btn-outline" disabled={isLoading}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={isLoading}>
              {isLoading ? (
                <>
                  <span className="loading loading-spinner loading-sm"></span>
                  Updating...
                </>
              ) : (
                'Update Service Charge'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditServiceChargeModal;