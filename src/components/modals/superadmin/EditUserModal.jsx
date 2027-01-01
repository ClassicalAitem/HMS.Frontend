import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import Dialog from '@/components/common/Dialog';
import { usersAPI } from '../../../services/api/usersAPI';
import toast from 'react-hot-toast';
import { getErrorMessage } from '@/utils/errorHandler';
import { getAllDepartments } from '@/services/api/departmentAPI';
import { formatNigeriaDate } from '@/utils/formatDateTimeUtils';
import { getRoleLabel } from '@/utils/rolePaths';

const ROLES = [
  ['admin', 'Admin'],
  ['doctor', 'Doctor'],
  ['medical-director', 'Medical Director'],
  ['nurse', 'Nurse'],
  ['front-desk', 'Front Desk'],
  ['cashier', 'Cashier'],
  ['accountant', 'Accountant'],
  ['account-officer', 'Account Officer'],
  ['medical-laboratory', 'Medical Laboratory'],
  ['pharmacist', 'Pharmacist'],
  ['sonographer', 'Sonographer'],
  ['surgeon', 'Surgeon'],
  ['hmo', 'HMO'],
  ['human-resource', 'Human Resources (HR)'],
];

const Field = ({ label, error, children }) => (
  <label className="block space-y-1">
    <span className="text-sm font-medium">{label}</span>
    {children}
    {error && <span className="block text-xs text-error">{error.message}</span>}
  </label>
);

// Validation schema
const editUserSchema = yup.object({
  firstName: yup
    .string()
    .required('First name is required')
    .min(2, 'First name must be at least 2 characters')
    .max(50, 'First name must not exceed 50 characters'),
  lastName: yup
    .string()
    .required('Last name is required')
    .min(2, 'Last name must be at least 2 characters')
    .max(50, 'Last name must not exceed 50 characters'),
  email: yup
    .string()
    .trim()
    .required('Email is required')
    .email('Enter a valid email address'),
  role: yup
    .string()
    .required('Role is required'),
  isOnLeave: yup.boolean().notRequired(),
  departmentId: yup
    .string()
    .notRequired(),
  shift: yup
    .string()
    .nullable()
    .notRequired(),
});

const EditUserModal = ({ isOpen, onClose, user, onUserUpdated }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [departments, setDepartments] = useState([]);

  useEffect(() => {
    if(!isOpen) return;

    const fetchDepartment = async() => {
      try {
        const res = await getAllDepartments();
        const list = res.data || [];
        setDepartments(list);
      } catch (error) {
        toast.error(getErrorMessage(error, 'Failed to load departments'));
      }
    }
    fetchDepartment();
  }, [isOpen]);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    watch,
    setValue,
  } = useForm({
    resolver: yupResolver(editUserSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      role: '',
      departmentId: '',
      shift: '',
      isOnLeave: false,
    },
  });

  const emailChanged = Boolean(user) && watch('email').trim().toLowerCase() !== (user.email || '').toLowerCase();
  const roleChanged = Boolean(user) && watch('role') !== (user.accountType || '');
  // A role that is not offered here, such as IT support, must still show and survive a save
  const roles = !user?.accountType || ROLES.some(([value]) => value === user.accountType)
    ? ROLES
    : [[user.accountType, getRoleLabel(user.accountType)], ...ROLES];

  // Update form values when user prop changes
  useEffect(() => {
    if (user && isOpen) {
      setValue('firstName', user.firstName || '');
      setValue('lastName', user.lastName || '');
      setValue('email', user.email || '');
      setValue('role', user.accountType || '');
      setValue('departmentId', '');
      setValue('shift', user.shift || '');
      setValue('isOnLeave', Boolean(user.isOnLeave));
    }
  }, [user, isOpen, setValue]);

  const onSubmit = async (data) => {
    setIsLoading(true);

    try {
      // Prepare the data for the API
      const updateData = {
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        accountType: data.role,
        isOnLeave: Boolean(data.isOnLeave),
      };

      if (emailChanged) updateData.email = data.email.trim();

      // Only add departmentId if it's selected
      if (data.departmentId && data.departmentId.trim()) {
        updateData.departmentId = data.departmentId;
      }

      if (data.shift) {
        updateData.shift = data.shift;
      } else {
        updateData.shift = null; // Clear shift if not selected
      }

      // Call the update user API
      await usersAPI.updateUser(user.id, updateData);

      // Show success message
      toast.success(emailChanged ? `User updated. They now sign in with ${updateData.email}` : 'User updated successfully!');

      // Reset form and close modal
      reset();
      onClose();

      // Notify parent component to refresh the users list
      if (onUserUpdated) {
        onUserUpdated();
      }
    } catch (error) {
      // Show error message
      const errorMessage = getErrorMessage(error, 'Failed to update user. Please try again.');
      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    if (!isLoading) {
      reset();
      onClose();
    }
  };

  if (!isOpen || !user) return null;

  return (
    <Dialog
      title="Edit user"
      subtitle={`${user.isActive ? 'Active' : 'Inactive'}, added ${formatNigeriaDate(user.createdAt)}`}
      size="xl"
      onClose={handleClose}
      footer={
        <>
          <button type="button" onClick={handleClose} disabled={isLoading} className="btn btn-ghost">
            Cancel
          </button>
          <button type="submit" form="edit-user" disabled={isLoading} className="btn btn-primary">
            {isLoading ? 'Saving...' : 'Save changes'}
          </button>
        </>
      }
    >
      <form id="edit-user" noValidate onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2">
        <Field label="First name" error={errors.firstName}>
          <input type="text" className={`input input-bordered w-full ${errors.firstName ? 'input-error' : ''}`} {...register('firstName')} disabled={isLoading} />
        </Field>
        <Field label="Last name" error={errors.lastName}>
          <input type="text" className={`input input-bordered w-full ${errors.lastName ? 'input-error' : ''}`} {...register('lastName')} disabled={isLoading} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Email address" error={errors.email}>
            <input type="email" autoComplete="off" className={`input input-bordered w-full ${errors.email ? 'input-error' : ''}`} {...register('email')} disabled={isLoading} />
          </Field>
          {emailChanged && !errors.email && (
            <p className="mt-1 text-xs text-base-content/70">
              They will sign in with this new email. Their password stays the same, so let them know.
            </p>
          )}
        </div>
        <div>
          <Field label="Role" error={errors.role}>
            <select className={`select select-bordered w-full ${errors.role ? 'select-error' : ''}`} {...register('role')} disabled={isLoading}>
              {roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          {roleChanged && <p className="mt-1 text-xs text-base-content/70">This changes what they can see and do.</p>}
        </div>
        <Field label="Department">
          <select className="select select-bordered w-full" {...register('departmentId')} disabled={isLoading}>
            <option value="">{user.department?.name ? `${user.department.name} (no change)` : 'Select department'}</option>
            {departments.map((dept) => <option key={dept.id} value={dept.id}>{dept.name}</option>)}
          </select>
        </Field>
        <Field label="Shift (optional)">
          <select className="select select-bordered w-full" {...register('shift')} disabled={isLoading}>
            <option value="">None (can sign in anytime)</option>
            <option value="morning">Morning (08:00 - 19:59)</option>
            <option value="night">Night (20:00 - 07:59)</option>
          </select>
        </Field>
        <Field label="On leave">
          <span className="flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-lg border border-base-300 px-3 py-2">
            <span className="text-xs text-base-content/70">Cannot sign in while this is on</span>
            <input type="checkbox" className="toggle toggle-warning toggle-sm" {...register('isOnLeave')} disabled={isLoading} />
          </span>
        </Field>
      </form>
    </Dialog>
  );
};

export default EditUserModal;
