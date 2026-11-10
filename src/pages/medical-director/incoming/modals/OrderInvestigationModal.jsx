import React, { useEffect, useRef, useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { FaTimes, FaPlus, FaFlask, FaTrash, FaXRay } from 'react-icons/fa';
import toast from 'react-hot-toast';
import { getErrorMessage } from '@/utils/errorHandler';
import { createInvestigationRequestByConsultation, updateInvestigation } from '@/services/api/investigationRequestAPI';
import { getServiceCharges } from '@/services/api/serviceChargesAPI';

const testSchema = yup.object({
  name: yup.string().required('Test name is required'),
  isCustom: yup.boolean().optional(),
  serviceChargeId: yup.string().nullable().optional(),
  price: yup.number().nullable().optional(),
});

const investigationSchema = yup.object({
  tests: yup.array().of(testSchema).min(1, 'At least one test is required'),
  priority: yup.string().oneOf(['normal', 'urgent', 'emergency']).required(),
});

const OrderInvestigationModal = ({
  isOpen,
  onClose,
  patientId,
  dependantId,
  consultationId,
  investigation, // <-- edit mode
  onOrderCreated,
  onQueue,
}) => {

  const isEdit = !!investigation;
  const isQueueMode = typeof onQueue === 'function';

  const [isLoading, setIsLoading] = useState(false);
  const [serviceCharges, setServiceCharges] = useState([]);
  const [testSearch, setTestSearch] = useState("");
  const [testDropdownIndex, setTestDropdownIndex] = useState(null);
  const [investigationType, setInvestigationType] = useState("lab"); // "lab" | "radiology"

  const testWrapperRef = useRef(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors }
  } = useForm({
    resolver: yupResolver(investigationSchema),
    defaultValues: {
      tests: [{ name: "", isCustom: false, serviceChargeId: null, price: 0 }],
      priority: "normal"
    }
  });

  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: "tests"
  });

  // Only show tests belonging to the selected category (lab -> "laboratory", radiology -> "radiology")
  const filteredTests = serviceCharges.filter((test) => {
    const cat = (test.category || '').toLowerCase().trim();
    const matchesCategory = investigationType === "radiology"
      ? (cat === 'radiology' || cat === 'rad')
      : (cat === 'laboratory' || cat === 'lab');
    const matchesSearch = testSearch
      ? (test.service || test.name || '')?.toLowerCase().includes(testSearch.toLowerCase())
      : true;
    return matchesCategory && matchesSearch;
  });

  // Load service charges
  useEffect(() => {
    const loadCharges = async () => {
      try {
        const res = await getServiceCharges();
        const data = res?.data ?? res ?? [];

        const labCharges = data.filter((item) => {
          const cat = (item.category || '').toLowerCase().trim();
          return cat === 'laboratory' || cat === 'lab' || cat === 'radiology' || cat === 'rad';
        });

        setServiceCharges(labCharges);
      } catch (err) {
        console.error('Failed to load service charges', err);
      }
    };

    if (isOpen) loadCharges();
  }, [isOpen]);

  // Prefill when editing
  useEffect(() => {
    if (!isOpen) return;

    const tests = investigation?.tests?.length
      ? investigation.tests.map((test) => ({
          ...test,
          name: test.name || "",
          isCustom: Boolean(test.isCustom),
          serviceChargeId: test.serviceChargeId || null,
          price: Number(test.price || 0),
        }))
      : [{ name: "", isCustom: false, serviceChargeId: null, price: 0 }];

    reset({
      tests,
      priority: investigation?.priority || "normal",
    });
    setInvestigationType(investigation?.type === "radiology" ? "radiology" : "lab");
    setTestSearch("");
    setTestDropdownIndex(null);
  }, [investigation, isOpen, reset]);

  // Reset selected tests whenever the category is switched, so stale
  // selections from the other category don't get submitted silently.
  const handleSwitchType = (nextType) => {
    if (nextType === investigationType) return;
    setInvestigationType(nextType);
    replace([{ name: "", isCustom: false, serviceChargeId: null, price: 0 }]);
    setTestSearch("");
    setTestDropdownIndex(null);
  };

  // close dropdown on outside click
  useEffect(() => {
    const handleClick = (e) => {
      if (testWrapperRef.current && !testWrapperRef.current.contains(e.target)) {
        setTestDropdownIndex(null);
      }
    };

    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const onSubmit = async (data) => {
    const formattedTests = (data.tests || []).map((t) => ({
      name: t.name,
      isCustom: Boolean(t.isCustom),
      serviceChargeId: t.serviceChargeId || null,
      price: Number(t.price || 0),
    }));

    // Queue mode: hand the order back to the parent, don't touch the API.
    if (isQueueMode) {
      onQueue({
        type: investigationType,
        priority: data.priority,
        tests: formattedTests,
      });
      reset();
      onClose();
      return;
    }

    if (!isEdit && !consultationId) {
      toast.error('No active consultation found for this admission');
      return;
    }

    setIsLoading(true);

    try {
      const payload = {
        patientId,
        ...(dependantId ? { dependantId } : {}),
        type: investigationType,
        tests: formattedTests,
        priority: data.priority,
        status: investigation?.status || "in_progress"
      };

      if (isEdit) {
        await updateInvestigation(investigation._id || investigation.id, payload);
        toast.success("Investigation updated successfully");
      } else {
        await createInvestigationRequestByConsultation(consultationId, payload);
        toast.success("Investigation order created successfully");
      }

      reset();

      if (onOrderCreated) onOrderCreated();

      onClose();

    } catch (error) {
      console.error("Investigation error:", error);
      toast.error(getErrorMessage(error, 'Failed to save investigation'));
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-100 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={(e) => { if (e.target === e.currentTarget) { const btn = e.currentTarget.querySelector('button.btn-circle') || Array.from(e.currentTarget.querySelectorAll('button')).find(b => b.textContent.includes('\u2715') || b.textContent.toLowerCase().includes('cancel') || b.textContent.toLowerCase().includes('close')); if (btn) btn.click(); } }}>

      <div className="w-full max-w-2xl mx-4 bg-base-100 rounded-xl shadow-2xl border border-base-200 max-h-[90vh] flex flex-col">

        {/* HEADER */}
        <div className="p-6 border-b border-base-200 flex justify-between items-center">

          <div className="flex items-center gap-3">
            <div className="bg-primary/10 p-2 rounded-full text-primary">
              {investigationType === "radiology" ? <FaXRay /> : <FaFlask />}
            </div>

            <h2 className="text-xl font-bold">
              {isEdit
                ? investigationType === "radiology"
                  ? "Edit Radiology Investigation"
                  : "Edit Lab Investigation"
                : isQueueMode
                ? "Order Labs for this Round"
                : "Order Further Tests"}
            </h2>
          </div>

          <button onClick={onClose} className="btn btn-ghost btn-circle btn-sm">
            <FaTimes />
          </button>

        </div>

        {/* FORM */}
        <div className="p-6 overflow-y-auto flex-1">

          {/* CATEGORY SWITCH */}
          <div className="join w-full mb-6">
            <button
              type="button"
              className={`btn join-item flex-1 gap-2 ${
                investigationType === "lab" ? "btn-primary" : "btn-outline"
              }`}
              onClick={() => handleSwitchType("lab")}
              disabled={isEdit}
            >
              <FaFlask /> Laboratory
            </button>
            <button
              type="button"
              className={`btn join-item flex-1 gap-2 ${
                investigationType === "radiology" ? "btn-primary" : "btn-outline"
              }`}
              onClick={() => handleSwitchType("radiology")}
              disabled={isEdit}
            >
              <FaXRay /> Radiology
            </button>
          </div>

          <form
            id="investigation-form"
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-6"
          >

            {/* PRIORITY */}
            <div className="form-control w-full max-w-xs">
              <label className="label">
                <span className="label-text font-medium">
                  Priority Level
                </span>
              </label>

              <select
                className="select select-bordered w-full"
                {...register("priority")}
              >
                <option value="normal">Normal</option>
                <option value="urgent">Urgent</option>
                <option value="emergency">Emergency</option>
              </select>

              {errors.priority && (
                <span className="text-error text-sm">
                  {errors.priority.message}
                </span>
              )}

            </div>

            <div className="divider">
              Requested {investigationType === "radiology" ? "Radiology" : "Lab"} Tests
            </div>

            {/* TEST LIST */}
            {fields.map((item, index) => (

              <div key={item.id} className="card bg-base-200/40">

                <div className="card-body p-4">

                  <div className="flex justify-between items-center">

                    <div className="flex items-center gap-2">
                      <span className="badge badge-outline">
                        Test #{index + 1}
                      </span>
                      {watch(`tests.${index}.name`) && !watch(`tests.${index}.isCustom`) && Number(watch(`tests.${index}.price`)) > 0 && (
                        <span className="badge badge-success badge-sm font-semibold text-white">
                          ₦{Number(watch(`tests.${index}.price`)).toLocaleString()}
                        </span>
                      )}
                      {watch(`tests.${index}.name`) && watch(`tests.${index}.isCustom`) && (
                        <span className="badge badge-warning badge-sm font-medium">
                          Custom (Unbilled)
                        </span>
                      )}
                    </div>

                    {fields.length > 1 && (

                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="btn btn-ghost btn-xs text-error"
                      >
                        <FaTrash />
                      </button>

                    )}

                  </div>

                  <div className="form-control mt-2 relative" ref={testWrapperRef}>

                    <input
                      type="text"
                      placeholder={`Search or type a new ${investigationType === "radiology" ? "radiology" : "lab"} test...`}
                      className="input input-bordered"
                      value={
                        testDropdownIndex === index
                          ? testSearch
                          : watch(`tests.${index}.name`) || ""
                      }
                      onFocus={() => {
                        setTestDropdownIndex(index);
                        setTestSearch(watch(`tests.${index}.name`) || "");
                      }}
                      onChange={(e) => {
                        setTestSearch(e.target.value);
                        setTestDropdownIndex(index);
                        // Free-typed text becomes the value directly — treated as custom
                        // until/unless they click a real match below.
                        setValue(`tests.${index}.name`, e.target.value);
                        setValue(`tests.${index}.isCustom`, true);
                        setValue(`tests.${index}.serviceChargeId`, null);
                        setValue(`tests.${index}.price`, 0);
                      }}
                      onBlur={() => {
                        // Give the dropdown-item onClick time to fire first
                        setTimeout(() => setTestDropdownIndex(null), 150);
                      }}
                    />

                    {testDropdownIndex === index && (

                      <div className="absolute z-50 w-full mt-1 bg-white border rounded-md shadow max-h-60 overflow-auto">

                        {filteredTests.length === 0 && (
                          <div className="px-4 py-3 text-sm text-base-content/60">
                            No {investigationType === "radiology" ? "radiology" : "lab"} tests found.
                          </div>
                        )}

                        {filteredTests.map((test) => {
                          const isBillable = test.isBillable !== false;
                          const availabilityBadge = isBillable ? 'Available' : 'Unavailable';
                          return (
                            <div
                                key={test.id || test._id}
                                className="px-4 py-2 cursor-pointer flex justify-between hover:bg-gray-100"
                                onMouseDown={(e) => {
                                  // preventDefault stops the input from blurring, so we don't race
                                  // the onBlur close-timeout — selection now works on the first click
                                  // no matter how much/little the user has typed.
                                  e.preventDefault();
                                  setValue(`tests.${index}.name`, test.service || test.name);
                                  setValue(`tests.${index}.isCustom`, false);
                                  setValue(`tests.${index}.serviceChargeId`, test.id || test._id || null);
                                  setValue(`tests.${index}.price`, Number(test.amount ?? test.price ?? 0));
                                  setTestDropdownIndex(null);
                                  setTestSearch('');
                                }}
                              >
                              <div className="flex flex-col">
                                <span>{test.service || test.name}</span>
                                <span className={`text-xs ${ isBillable ? 'text-green-600' : 'text-error' }`}>
                                  {availabilityBadge}
                                </span>
                              </div>

                              <span className="text-xs text-gray-500 font-semibold">
                                ₦{Number(test.amount ?? test.price ?? 0).toLocaleString()}
                              </span>

                            </div>
                          );
                        })}

                      </div>

                    )}

                    {errors.tests?.[index]?.name && (
                      <span className="text-error text-xs">
                        {errors.tests[index].name.message}
                      </span>
                    )}
                    {watch(`tests.${index}.isCustom`) && watch(`tests.${index}.name`) && (
                      <span className="text-xs text-warning">
                        Custom test — not in service charges, won't be added to patient's bill
                      </span>
                    )}

                  </div>

                </div>

              </div>

            ))}

            {/* ADD TEST */}
            <button
              type="button"
              className="btn btn-outline btn-primary w-full"
              onClick={() => append({ name: "", isCustom: false, serviceChargeId: null, price: 0 })}
            >
              <FaPlus /> Add Another Test
            </button>

          </form>

        </div>

        {/* FOOTER */}
        <div className="p-6 border-t flex justify-end gap-3">

          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
          >
            Cancel
          </button>

          <button
            type="submit"
            form="investigation-form"
            className="btn btn-primary"
            disabled={isLoading}
          >

            {isLoading
              ? "Saving..."
              : isEdit
              ? "Update Investigation"
              : isQueueMode
              ? `Queue ${investigationType === "radiology" ? "Radiology" : "Lab"} Order`
              : `Submit ${investigationType === "radiology" ? "Radiology" : "Lab"} Order`}

          </button>

        </div>

      </div>

    </div>
  );
};

export default OrderInvestigationModal;
