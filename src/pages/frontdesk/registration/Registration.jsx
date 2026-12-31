/* eslint-disable no-unused-vars */
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FrontdeskLayout } from '@/layouts/frontdesk';
import { FaUpload, FaChevronDown, FaChevronUp, FaUser, FaUsers, FaImage, FaHeartbeat, FaUserPlus } from 'react-icons/fa';
import { useAppDispatch } from '../../../store/hooks';
import { addPatient } from '../../../store/slices/patientsSlice';
import { getUniqueFamilyNames, getUniqueCompanyNames } from '@/services/api/patientsAPI';
import SearchableNameDropdown from '@/components/common/SearchableNameDropdown';
import toast from 'react-hot-toast';
import KolakLoader from '@/components/common/KolakLoader';
import { getErrorMessage } from '@/utils/errorHandler';
import { NIGERIAN_STATES, POPULAR_COUNTRIES } from '@/constants/locationConstants';

const Registration = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [hmoExpanded, setHmoExpanded] = useState(false);
  const [dependentExpanded, setDependentExpanded] = useState(false);
  const [isHmoPatient, setIsHmoPatient] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [familyNames, setFamilyNames] = useState([]);
  const [companyNames, setCompanyNames] = useState([]);
  const [loadingNames, setLoadingNames] = useState(false);
  const [formData, setFormData] = useState({
    // Patient Basic Info (matching backend API)
    firstName: '',
    lastName: '',
    middleName: '',
    email: '',
    phone: '',
    address: '',
    country: 'Nigeria',
    customCountry: '',
    stateOfOrigin: '',
    customState: '',
    town: '',
    LGA: '',
    dob: '',
    gender: '',
    cardType: '',
    familyName: '',
    companyName: '',
    isOldPatient: false,
    
    // Next of Kin (matching backend API structure)
    nextOfKin: {
      name: '',
      phone: '',
      relationship: ''
    },
    
    // Patient Photo
    patientPhoto: null,
    
    // HMO Section (matching backend API structure)
    hmos: [
      {
        provider: '',
        memberId: '',
        plan: '',
        expiresAt: ''
      }
    ],
    
    dependants: []
  });

  function formatCardName(value) {
    if (!value) return '';
    return value.toString().trim();
  }

  // Fetch family and company names on component mount
  useEffect(() => {
    const fetchNames = async () => {
      try {
        setLoadingNames(true);
        const [families, companies] = await Promise.all([
          getUniqueFamilyNames(),
          getUniqueCompanyNames()
        ]);
        const formattedFamilies = [...new Set(families.map(formatCardName))].filter(Boolean).sort();
        const formattedCompanies = [...new Set(companies.map(formatCardName))].filter(Boolean).sort();
        setFamilyNames(formattedFamilies);
        setCompanyNames(formattedCompanies);
      } catch (error) {
        console.error('Error fetching family/company names:', error);
        toast.error('Could not load existing names');
      } finally {
        setLoadingNames(false);
      }
    };
    fetchNames();
  }, []);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    
    // Handle nested nextOfKin fields
    if (name.startsWith('nextOfKin.')) {
      const field = name.split('.')[1];
      setFormData(prev => ({
        ...prev,
        nextOfKin: {
          ...prev.nextOfKin,
          [field]: value
        }
      }));
    } else if (name.startsWith('hmo.')) {
      const field = name.split('.')[1];
      setFormData(prev => ({
        ...prev,
        hmos: prev.hmos.map((hmo, index) => 
          index === 0 ? { ...hmo, [field]: value } : hmo
        )
      }));
    } else if (name.startsWith('dependants.')) {
      const parts = name.split('.'); 
      const index = parseInt(parts[1], 10);
      
      if (parts[2] === 'hmo') {
        const field = parts[3];
        setFormData(prev => {
          const newDependants = [...prev.dependants];
          newDependants[index] = {
            ...newDependants[index],
            hmo: {
              ...newDependants[index].hmo,
              [field]: value
            }
          };
          return { ...prev, dependants: newDependants };
        });
      } else {
        const field = parts[2];
        setFormData(prev => {
          const newDependants = [...prev.dependants];
          newDependants[index] = {
            ...newDependants[index],
            [field]: value
          };
          return { ...prev, dependants: newDependants };
        });
      }
    } else {
      setFormData(prev => ({
        ...prev,
        [name]: value
      }));
    }
  };

  const handleCopyGuardianHmo = () => {
    const guardianHmo = formData.hmos[0];
    if (!guardianHmo.provider && !guardianHmo.plan) {
      toast.error('Please enter guardian HMO details first.');
      return;
    }
    setFormData((prev) => ({
      ...prev,
      dependants: prev.dependants.map(dep => ({
        ...dep,
        hmo: {
          ...dep.hmo,
          provider: guardianHmo.provider || '',
          plan: guardianHmo.plan || '',
          expiresAt: guardianHmo.expiresAt || '',
        }
      }))
    }));
    toast.success("Guardian's HMO provider, plan & expiry copied. Please enter dependant Member ID.");
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    setFormData(prev => ({
      ...prev,
      patientPhoto: file
    }));
  };

  const validateForm = () => {
    if (!formData.firstName.trim()) {
      toast.error("First name is required.");
      return false;
    }
    if (!formData.lastName.trim()) {
      toast.error("Last name is required.");
      return false;
    }
    if (!formData.dob) {
      toast.error("Date of birth is required.");
      return false;
    }
    if (new Date(formData.dob) > new Date()) {
      toast.error("Date of birth cannot be in the future.");
      return false;
    }
    if (!formData.gender) {
      toast.error('Gender is required.');
      return false;
    }
    if (!formData.phone.trim()) {
      toast.error("Phone number is required.");
      return false;
    }
    // if (!/^\+?\d{10,14}$/.test(formData.phone.replace(/\s/g, ''))) {
    //   toast.error("Please enter a valid phone number.");
    //   return false;
    // }
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      toast.error("Please enter a valid email address.");
      return false;
    }

    const nextOfKinTouched = Object.values(formData.nextOfKin).some((value) => String(value || '').trim());
    if (nextOfKinTouched) {
      if (!formData.nextOfKin.name.trim()) {
        toast.error('Next of kin name is required if adding next of kin details.');
        return false;
      }
      if (!formData.nextOfKin.phone.trim()) {
        toast.error('Next of kin phone number is required if adding next of kin details.');
        return false;
      }
      if (!formData.nextOfKin.relationship) {
        toast.error('Next of kin relationship is required if adding next of kin details.');
        return false;
      }
    }

    // Front desk picks the card; nothing is chosen for them
    if (!formData.cardType) {
      toast.error('Please select a card type.');
      return false;
    }
    if (formData.cardType === 'antenatal' && formData.gender !== 'female') {
      toast.error('Antenatal cards are only for female patients.');
      return false;
    }
    if (formData.cardType === 'family' && !formData.familyName.trim()) {
      toast.error("Family name is required for a family card.");
      return false;
    }
    if (formData.cardType === 'company' && !formData.companyName.trim()) {
      toast.error("Company name is required for a company card.");
      return false;
    }

    // HMO Validation: If isHmoPatient toggle is ON, ALL four HMO fields are strictly required!
    if (isHmoPatient) {
      const hmo = formData.hmos[0];
      if (!hmo.provider.trim()) {
        toast.error("HMO provider is required when HMO is enabled for this patient.");
        return false;
      }
      if (!hmo.memberId.trim()) {
        toast.error("HMO member ID is required when HMO is enabled for this patient.");
        return false;
      }
      if (!hmo.plan.trim()) {
        toast.error("HMO plan is required when HMO is enabled for this patient.");
        return false;
      }
      if (!hmo.expiresAt) {
        toast.error("HMO expiry date is required when HMO is enabled for this patient.");
        return false;
      }
      if (new Date(hmo.expiresAt) < new Date()) {
        toast.error("HMO expiry date has already passed — please confirm this is correct before saving.");
        return false;
      }
    }

    for (const dependant of formData.dependants) {
      const dependantTouched =
        dependant.firstName ||
        dependant.lastName ||
        dependant.dob ||
        dependant.gender ||
        dependant.relationshipType ||
        dependant.phone;

      if (dependantTouched) {
        if (!['family', 'company'].includes(formData.cardType)) {
          toast.error('Dependants can only be added to a family or company card.');
          return false;
        }
        if (!dependant.firstName.trim()) {
          toast.error('Dependant first name is required if adding a dependant.');
          return false;
        }
        if (!dependant.lastName.trim()) {
          toast.error('Dependant last name is required if adding a dependant.');
          return false;
        }
        if (!dependant.dob) {
          toast.error('Dependant date of birth is required if adding a dependant.');
          return false;
        }
        if (!dependant.gender) {
          toast.error('Dependant gender is required if adding a dependant.');
          return false;
        }
        if (!dependant.relationshipType) {
          toast.error('Dependant relationship type is required if adding a dependant.');
          return false;
        }

        // Dependant HMO Validation: If isHmoPatient is ON, ALL four HMO fields are strictly required!
        if (isHmoPatient) {
          const depHmo = dependant.hmo || {};
          if (!depHmo.provider?.trim()) {
            toast.error('Dependant HMO provider is required when patient has HMO.');
            return false;
          }
          if (!depHmo.memberId?.trim()) {
            toast.error('Dependant HMO member ID is required when patient has HMO.');
            return false;
          }
          if (!depHmo.plan?.trim()) {
            toast.error('Dependant HMO plan is required when patient has HMO.');
            return false;
          }
          if (!depHmo.expiresAt) {
            toast.error('Dependant HMO expiry date is required when patient has HMO.');
            return false;
          }
          if (new Date(depHmo.expiresAt) < new Date()) {
            toast.error('Dependant HMO expiry date has already passed — please confirm this is correct before saving.');
            return false;
          }
        }
      }
    }

    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;
    setIsLoading(true);
    
    try {
      // Compute effective country & state
      const effectiveCountry = formData.country === 'Other'
        ? (formData.customCountry?.trim() || 'Other')
        : (formData.country || 'Nigeria');

      const effectiveState = (formData.country === 'Nigeria' && formData.stateOfOrigin === 'Other')
        ? (formData.customState?.trim() || '')
        : (formData.country !== 'Nigeria' ? (formData.customState?.trim() || formData.stateOfOrigin?.trim() || '') : (formData.stateOfOrigin || ''));

      // Prepare data for API (only include HMO if toggle is ON and provider is filled)
      const nextOfKinTouched = Object.values(formData.nextOfKin).some((value) => String(value || '').trim());
      const patientData = {
        firstName: formData.firstName,
        lastName: formData.lastName,
        middleName: formData.middleName || undefined,
        phone: formData.phone,
        address: formData.address || undefined,
        dob: formData.dob,
        gender: formData.gender,
        ...(nextOfKinTouched && { nextOfKin: formData.nextOfKin }),
        cardType: formData.cardType,
        ...(formData.cardType === 'family' && formData.familyName && { familyName: formatCardName(formData.familyName) }),
        ...(formData.cardType === 'company' && formData.companyName && { companyName: formatCardName(formData.companyName) }),
        isOldPatient: formData.isOldPatient,
        ...(effectiveCountry && { country: effectiveCountry }),
        ...(formData.email && { email: formData.email }),
        ...(effectiveState && { stateOfOrigin: effectiveState }),
        ...(formData.town && { town: formData.town }),
        ...(formData.LGA && { LGA: formData.LGA }),
        ...(isHmoPatient && formData.hmos[0].provider && {
          hmos: formData.hmos.filter(hmo => hmo.provider)
        }),
        ...(formData.dependants.some(d => d.firstName) && {
          dependants: formData.dependants.filter(d => d.firstName).map(d => ({
            firstName: d.firstName,
            middleName: d.middleName,
            lastName: d.lastName,
            dob: d.dob,
            gender: d.gender,
            relationshipType: d.relationshipType,
            phone: d.phone,
            ...(isHmoPatient && d.hmo?.provider && {
              hmos: [{
                provider: d.hmo.provider,
                memberId: d.hmo.memberId,
                plan: d.hmo.plan,
                expiresAt: d.hmo.expiresAt,
              }]
            })
          }))
        })
      };

      const result = await dispatch(addPatient(patientData));
      
      if (addPatient.fulfilled.match(result)) {
        toast.success('Patient registered successfully!');
        
        // Reset form
        setFormData({
          firstName: '',
          lastName: '',
          middleName: '',
          email: '',
          phone: '',
          address: '',
          country: 'Nigeria',
          customCountry: '',
          stateOfOrigin: '',
          customState: '',
          town: '',
          LGA: '',
          dob: '',
          gender: '',
          cardType: '',
          familyName: '',
          companyName: '',
          isOldPatient: false,
          nextOfKin: {
            name: '',
            phone: '',
            relationship: '',
          },
          patientPhoto: null,
          hmos: [
            {
              provider: '',
              memberId: '',
              plan: '',
              expiresAt: ''
            }
          ],
          dependants: []
        });
        setIsHmoPatient(false);
        setHmoExpanded(false);
        setDependentExpanded(false);
        
        // Navigate to patients list
        navigate('/frontdesk/patients');
      } else {
        toast.error(getErrorMessage(result.payload, 'Failed to register patient'));
      }
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to register patient'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <FrontdeskLayout>
      {isLoading && <KolakLoader fullscreen />}

      {/* Page Header */}
      <div className="mb-6 px-2 sm:px-0">
            <h1 className="text-2xl font-bold text-primary sm:pl-6 2xl:text-3xl flex items-center gap-3">
              <FaUserPlus className="text-primary/80" />
              Patient Registration
            </h1>
            <p className="text-sm text-base-content/60 sm:pl-6 mt-1">Fill in the details below to register a new patient in the system.</p>
          </div>

          {/* Registration Form */}
          <form onSubmit={handleSubmit} className="w-full space-y-6">
            {/* First Section */}
            <div className="shadow-sm border border-base-200 card bg-base-100">
              <div className="p-4 card-body sm:p-6">
                <div className="flex items-center justify-between gap-2 mb-6 pb-2 border-b border-base-200">
                  <div className="flex items-center gap-2">
                    <FaUser className="text-primary" />
                    <h2 className="text-lg font-bold text-base-content">Patient Details</h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="label cursor-pointer flex gap-2">
                      <span className="label-text font-medium text-base-content">Old Patient?</span>
                      <input 
                        type="checkbox" 
                        name="isOldPatient"
                        checked={formData.isOldPatient}
                        onChange={(e) => setFormData(prev => ({ ...prev, isOldPatient: e.target.checked }))}
                        className="toggle toggle-primary toggle-sm" 
                      />
                    </label>
                  </div>
                </div>
                
                {/* Names Row */}
                <div className="mb-6">
                  <h3 className="mb-3 text-base font-medium text-base-content">Names</h3>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div>
                      <label className="block mb-1 text-sm text-base-content/70">First Name *</label>
                      <input
                        type="text"
                        name="firstName"
                        value={formData.firstName}
                        onChange={handleInputChange}
                        placeholder="Enter first name"
                        className="w-full input input-bordered"
                        required
                      />
                    </div>
                    <div>
                      <label className="block mb-1 text-sm text-base-content/70">Last Name *</label>
                      <input
                        type="text"
                        name="lastName"
                        value={formData.lastName}
                        onChange={handleInputChange}
                        placeholder="Enter last name"
                        className="w-full input input-bordered"
                        required
                      />
                    </div>
                    <div>
                      <label className="block mb-1 text-sm text-base-content/70">Middle Name</label>
                      <input
                        type="text"
                        name="middleName"
                        value={formData.middleName}
                        onChange={handleInputChange}
                        placeholder="Enter middle name"
                        className="w-full input input-bordered"
                      />
                    </div>
                  </div>
                </div>

                {/* Card Type */}
                <div className="mb-6">
                  <h3 className="mb-3 text-base font-medium text-base-content">Patient Card Type</h3>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div>
                      <label className="block mb-1 text-sm text-base-content/70">Card Type *</label>
                      <select
                        name="cardType"
                        value={formData.cardType}
                        onChange={handleInputChange}
                        className="w-full select select-bordered"
                        required
                      >
                        <option value="" disabled>Select card type</option>
                        <option value="personal">Personal Card</option>
                        <option value="family">Family Card</option>
                        <option value="company">Company Card</option>
                        <option value="emergency">Emergency Card</option>
                        <option value="antenatal" disabled={formData.gender === 'male'}>Antenatal Card</option>
                      </select>
                      {formData.cardType === 'antenatal' && (
                        <p className="mt-2 text-xs text-base-content/60">
                          If this patient also has a family or company card, register that one. The antenatal card can then be added from Edit details.
                        </p>
                      )}
                    </div>
                    {formData.cardType === 'family' && (
                      <div>
                        <SearchableNameDropdown
                          items={familyNames}
                          value={formData.familyName}
                          onChange={(value) => setFormData(prev => ({ ...prev, familyName: formatCardName(value) }))}
                          placeholder="Search or add family name"
                          label="Family Name"
                          loading={loadingNames}
                          allowNew={true}
                        />
                      </div>
                    )}
                    {formData.cardType === 'company' && (
                      <div>
                        <SearchableNameDropdown
                          items={companyNames}
                          value={formData.companyName}
                          onChange={(value) => setFormData(prev => ({ ...prev, companyName: formatCardName(value) }))}
                          placeholder="Search or add company name"
                          label="Company Name"
                          loading={loadingNames}
                          allowNew={true}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Address */}
                <div className="mb-6">
                  <h3 className="mb-3 text-base font-medium text-base-content">Address</h3>
                  <div>
                    <label className="block mb-1 text-sm text-base-content/70">enter your address</label>
                    <textarea
                      name="address"
                      value={formData.address}
                      onChange={handleInputChange}
                      placeholder="Enter Your address"
                      className="w-full textarea textarea-bordered"
                      rows={3}
                    />
                  </div>
                </div>

                {/* Contact Information */}
                <div className="grid grid-cols-1 gap-4 mb-6 md:grid-cols-2">
                  <div>
                    <label className="block mb-1 text-sm text-base-content/70">Email</label>
                    <input
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleInputChange}
                      placeholder="Enter email address"
                      className="w-full input input-bordered"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-sm text-base-content/70">Phone Number *</label>
                    <input
                      type="tel"
                      name="phone"
                      value={formData.phone}
                      onChange={handleInputChange}
                      placeholder="Enter phone number"
                      className="w-full input input-bordered"
                      required
                    />
                  </div>
                </div>

                {/* DOB and Gender */}
                <div className="grid grid-cols-1 gap-4 mb-6 md:grid-cols-2">
                  <div>
                    <label className="block mb-1 text-sm text-base-content/70">Date of Birth *</label>
                    <input
                      type="date"
                      name="dob"
                      value={formData.dob}
                      onChange={handleInputChange}
                      className="w-full input input-bordered"
                      required
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-sm text-base-content/70">Gender *</label>
                    <select
                      name="gender"
                      value={formData.gender}
                      onChange={handleInputChange}
                      className="w-full select select-bordered"
                      required
                    >
                      <option value="">Select Gender</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                    </select>
                  </div>
                </div>

                {/* Country, State, Town, LGA Grid */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                  {/* Country */}
                  <div>
                    <h3 className="mb-3 text-base font-medium text-base-content">Country</h3>
                    <label className="block mb-1 text-sm text-base-content/70">Country</label>
                    <select
                      name="country"
                      value={formData.country}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData(prev => ({
                          ...prev,
                          country: val,
                          ...(val !== 'Other' ? { customCountry: '' } : {})
                        }));
                      }}
                      className="w-full select select-bordered"
                    >
                      {POPULAR_COUNTRIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    {formData.country === 'Other' && (
                      <div className="mt-2">
                        <input
                          type="text"
                          name="customCountry"
                          value={formData.customCountry}
                          onChange={handleInputChange}
                          placeholder="Type country name..."
                          className="w-full input input-bordered input-sm"
                          required
                        />
                      </div>
                    )}
                  </div>

                  {/* State of Origin */}
                  <div>
                    <h3 className="mb-3 text-base font-medium text-base-content">
                      {formData.country === 'Nigeria' ? 'State of Origin' : 'State / Province'}
                    </h3>
                    <label className="block mb-1 text-sm text-base-content/70">
                      {formData.country === 'Nigeria' ? 'SOO' : 'State / Province'}
                    </label>
                    {formData.country === 'Nigeria' ? (
                      <>
                        <select
                          name="stateOfOrigin"
                          value={formData.stateOfOrigin}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormData(prev => ({
                              ...prev,
                              stateOfOrigin: val,
                              ...(val !== 'Other' ? { customState: '' } : {})
                            }));
                          }}
                          className="w-full select select-bordered"
                        >
                          <option value="">Select State</option>
                          {NIGERIAN_STATES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                          <option value="Other">Other (Custom State)</option>
                        </select>
                        {formData.stateOfOrigin === 'Other' && (
                          <div className="mt-2">
                            <input
                              type="text"
                              name="customState"
                              value={formData.customState}
                              onChange={handleInputChange}
                              placeholder="Type state name..."
                              className="w-full input input-bordered input-sm"
                            />
                          </div>
                        )}
                      </>
                    ) : (
                      <input
                        type="text"
                        name="customState"
                        value={formData.customState}
                        onChange={handleInputChange}
                        placeholder="e.g. Greater Accra, Texas..."
                        className="w-full input input-bordered"
                      />
                    )}
                  </div>

                  {/* Town */}
                  <div>
                    <h3 className="mb-3 text-base font-medium text-base-content">Town / City</h3>
                    <label className="block mb-1 text-sm text-base-content/70">Town</label>
                    <input
                      type="text"
                      name="town"
                      value={formData.town}
                      onChange={handleInputChange}
                      placeholder="e.g. Aba North"
                      className="w-full input input-bordered"
                    />
                  </div>

                  {/* LGA */}
                  <div>
                    <h3 className="mb-3 text-base font-medium text-base-content">
                      {formData.country === 'Nigeria' ? 'Local Gov Area' : 'District / County'}
                    </h3>
                    <label className="block mb-1 text-sm text-base-content/70">
                      {formData.country === 'Nigeria' ? 'LGA' : 'District'}
                    </label>
                    <input
                      type="text"
                      name="LGA"
                      value={formData.LGA}
                      onChange={handleInputChange}
                      placeholder={formData.country === 'Nigeria' ? 'e.g. Aba North' : 'District/County'}
                      className="w-full input input-bordered"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Second Section */}
            <div className="shadow-sm border border-base-200 card bg-base-100">
              <div className="p-6 card-body">
                <div className="flex items-center gap-2 mb-6 pb-2 border-b border-base-200">
                  <FaUsers className="text-primary" />
                  <h2 className="text-lg font-bold text-base-content">Next of Kin</h2>
                </div>
                
                {/* Next of Kin */}
                <div className="mb-6">
                  <h3 className="mb-3 text-base font-medium text-base-content">Next Of Kin</h3>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <label className="block mb-1 text-sm text-base-content/70">Name</label>
                      <input
                        type="text"
                        name="nextOfKin.name"
                        value={formData.nextOfKin.name}
                        onChange={handleInputChange}
                        placeholder="Enter next of kin name"
                        className="w-full input input-bordered"
                        required
                      />
                    </div>
                    <div>
                      <label className="block mb-1 text-sm text-base-content/70">Phone Number</label>
                      <input
                        type="tel"
                        name="nextOfKin.phone"
                        value={formData.nextOfKin.phone}
                        onChange={handleInputChange}
                        placeholder="Enter phone number"
                        className="w-full input input-bordered"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Relationship and Address */}
                <div className="grid grid-cols-1 gap-4 mb-6 md:grid-cols-2">
                  <div>
                    <label className="block mb-1 text-sm text-base-content/70">Relationship</label>
                    <select
                      name="nextOfKin.relationship"
                      value={formData.nextOfKin.relationship}
                      onChange={handleInputChange}
                      className="w-full select select-bordered"
                      required
                    >
                      <option value="">Select Relationship</option>
                      <option value="father">Father</option>
                        <option value="mother">Mother</option>
                        <option value="child">Child</option>
                        <option value="others">Others</option>
                        <option value="spouse">Spouse</option>
                        <option value="sibling">Sibling</option>
                    </select>
                  </div>
                  <div className='hidden'>
                    <label className="block mb-1 text-sm text-base-content/70">Address</label>
                    <textarea
                      name="nextOfKin.address"
                      value={formData.nextOfKin.address}
                      onChange={handleInputChange}
                      placeholder="Enter address"
                      className="w-full textarea textarea-bordered"
                      rows={2}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Patient Photo Upload */}
            <div className="shadow-sm border border-base-200 card bg-base-100">
              <div className="p-6 card-body">
                <div className="flex items-center gap-2 mb-2 pb-2 border-b border-base-200">
                  <FaImage className="text-primary" />
                  <h2 className="text-lg font-bold text-base-content">Patient Photo Upload</h2>
                </div>
                <p className="mb-4 text-sm text-base-content/70">
                  Upload a clear photo of the patient (.JPG/.PNG). This will be attached to the patient record.
                </p>
                <div className="p-8 rounded-lg border-2 border-dashed border-base-300">
                  <div className="flex flex-col items-center">
                    <FaUpload className="mb-4 text-4xl text-base-content/50" />
                    <label className="btn btn-outline btn-sm">
                      <FaUpload className="mr-2 w-4 h-4" />
                      Choose Image
                      <input
                        type="file"
                        name="patientPhoto"
                        onChange={handleFileChange}
                        accept=".jpg,.jpeg,.png"
                        className="hidden"
                      />
                    </label>
                    {formData.patientPhoto && (
                      <p className="mt-2 text-sm text-base-content/70">
                        {formData.patientPhoto.name}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Connect To HMO with Toggle */}
            <div className="shadow-sm card bg-base-100 border border-base-200">
              <div className="p-6 card-body">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-base-200">
                  <div>
                    <h3 className="text-lg font-bold text-base-content flex items-center gap-2">
                      <FaHeartbeat className="text-primary" />
                      Health Insurance (HMO)
                      {isHmoPatient ? (
                        <span className="badge badge-primary text-xs font-semibold">HMO Active</span>
                      ) : (
                        <span className="badge badge-ghost text-xs font-normal">Self-Pay</span>
                      )}
                    </h3>
                    <p className="text-xs text-base-content/60 mt-0.5">
                      Toggle ON if this patient is an HMO user. All HMO fields become mandatory before registering.
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-base-content/70">
                      {isHmoPatient ? 'HMO Patient' : 'Self-Pay (No HMO)'}
                    </span>
                    <input
                      type="checkbox"
                      id="patientHmoToggle"
                      className="toggle toggle-primary"
                      checked={isHmoPatient}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setIsHmoPatient(checked);
                        if (checked) setHmoExpanded(true);
                      }}
                    />
                  </div>
                </div>

                {isHmoPatient && (
                  <div className="mt-4 space-y-4">
                    <div className="alert alert-info/10 text-xs py-2 px-4 rounded-xl text-info border border-info/20 flex items-center justify-between">
                      <span>
                        <strong>HMO Mode Active:</strong> Patient cannot be created until Provider, Member ID, Plan, and Expiry Date are provided.
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <label className="block mb-1 text-sm font-medium text-base-content/80">
                          HMO Provider <span className="text-error">*</span>
                        </label>
                        <input
                          type="text"
                          name="hmo.provider"
                          value={formData.hmos[0].provider}
                          onChange={handleInputChange}
                          placeholder="e.g., Bastion, Avon, Hygeia"
                          className="w-full input input-bordered"
                          required={isHmoPatient}
                        />
                      </div>
                      <div>
                        <label className="block mb-1 text-sm font-medium text-base-content/80">
                          Member ID <span className="text-error">*</span>
                        </label>
                        <input
                          type="text"
                          name="hmo.memberId"
                          value={formData.hmos[0].memberId}
                          onChange={handleInputChange}
                          placeholder="e.g., 34758H90938"
                          className="w-full input input-bordered"
                          required={isHmoPatient}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <label className="block mb-1 text-sm font-medium text-base-content/80">
                          Plan <span className="text-error">*</span>
                        </label>
                        <input
                          type="text"
                          name="hmo.plan"
                          value={formData.hmos[0].plan}
                          onChange={handleInputChange}
                          placeholder="e.g., Diamond, Gold, Premium"
                          className="w-full input input-bordered"
                          required={isHmoPatient}
                        />
                      </div>
                      <div>
                        <label className="block mb-1 text-sm font-medium text-base-content/80">
                          Expiry Date <span className="text-error">*</span>
                        </label>
                        <input
                          type="date"
                          name="hmo.expiresAt"
                          value={formData.hmos[0].expiresAt}
                          onChange={handleInputChange}
                          className="w-full input input-bordered"
                          required={isHmoPatient}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Add Dependent with HMO Toggle */}
            <div className="shadow-sm card bg-base-100 border border-base-200">
              <div className="p-6 card-body">
                <div className="flex justify-between items-center w-full pb-2 mb-4 border-b border-base-200">
                  <button
                    type="button"
                    onClick={() => setDependentExpanded(!dependentExpanded)}
                    className="flex flex-1 items-center gap-2 text-lg font-semibold text-left text-base-content"
                  >
                    <FaUsers className="text-primary" />
                    Dependants
                    {formData.dependants.length > 0 && (
                      <span className="badge badge-sm badge-info">{formData.dependants.length}</span>
                    )}
                    {dependentExpanded ? <FaChevronUp className="ml-2" /> : <FaChevronDown className="ml-2" />}
                  </button>
                  <button
                    type="button"
                    disabled={!['family', 'company'].includes(formData.cardType)}
                    onClick={() => {
                      setDependentExpanded(true);
                      setFormData(prev => ({
                        ...prev,
                        dependants: [
                          ...prev.dependants,
                          {
                            firstName: '', middleName: '', lastName: '', dob: '', gender: '', relationshipType: '', phone: '',
                            hmo: { provider: '', memberId: '', plan: '', expiresAt: '' }
                          }
                        ]
                      }));
                    }}
                    className="btn btn-sm btn-primary btn-outline disabled:cursor-not-allowed disabled:opacity-50"
                    title={
                      ['family', 'company'].includes(formData.cardType)
                        ? ''
                        : 'Select a family or company card before adding dependants'
                    }
                  >
                    Add Dependant
                  </button>
                  {!['family', 'company'].includes(formData.cardType) && (
                    <span className="text-xs text-base-content/60">
                      Dependants require a family or company card.
                    </span>
                  )}
                </div>
                
                {dependentExpanded && formData.dependants.length > 0 && (
                  <div className="space-y-8">
                    {formData.dependants.map((dependant, index) => (
                      <div key={index} className="p-5 border border-base-200 rounded-xl bg-base-200/20">
                        <div className="flex justify-between items-center mb-5 pb-2 border-b border-base-200">
                          <h4 className="font-semibold text-base-content/80">Dependant #{index + 1}</h4>
                          <button
                            type="button"
                            onClick={() => {
                              setFormData(prev => ({
                                ...prev,
                                dependants: prev.dependants.filter((_, i) => i !== index)
                              }));
                            }}
                            className="btn btn-xs btn-error btn-outline"
                          >
                            Remove
                          </button>
                        </div>
                        
                        <div className="space-y-5">
                          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                            <div>
                              <label className="block mb-1 text-sm text-base-content/70">First Name</label>
                              <input
                                type="text"
                                name={`dependants.${index}.firstName`}
                                value={dependant.firstName}
                                onChange={handleInputChange}
                                placeholder="Enter first name"
                                className="w-full input input-bordered"
                              />
                            </div>
                            <div>
                              <label className="block mb-1 text-sm text-base-content/70">Middle Name</label>
                              <input
                                type="text"
                                name={`dependants.${index}.middleName`}
                                value={dependant.middleName}
                                onChange={handleInputChange}
                                placeholder="Enter middle name"
                                className="w-full input input-bordered"
                              />
                            </div>
                            <div>
                              <label className="block mb-1 text-sm text-base-content/70">Last Name</label>
                              <input
                                type="text"
                                name={`dependants.${index}.lastName`}
                                value={dependant.lastName}
                                onChange={handleInputChange}
                                placeholder="Enter last name"
                                className="w-full input input-bordered"
                              />
                            </div>
                          </div>
                          
                          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                            <div>
                              <label className="block mb-1 text-sm text-base-content/70">Date of Birth</label>
                              <input
                                type="date"
                                name={`dependants.${index}.dob`}
                                value={dependant.dob}
                                onChange={handleInputChange}
                                className="w-full input input-bordered"
                              />
                            </div>

                            <div>
                              <label className="block mb-1 text-sm text-base-content/70">Relationship</label>
                              <select
                                name={`dependants.${index}.relationshipType`}
                                value={dependant.relationshipType}
                                onChange={handleInputChange}
                                className="w-full select select-bordered"
                              >
                                <option value="">Select Relationship</option>
                                <option value="father">Father</option>
                                <option value="mother">Mother</option>
                                <option value="child">Child</option>
                                <option value="others">Others</option>
                                <option value="spouse">Spouse</option>
                                <option value="sibling">Sibling</option>
                              </select>
                            </div>
                            <div>
                              <label className="block mb-1 text-sm text-base-content/70">Phone Number</label>
                              <input
                                type="tel"
                                name={`dependants.${index}.phone`}
                                value={dependant.phone}
                                onChange={handleInputChange}
                                placeholder="Enter phone number"
                                className="w-full input input-bordered"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                            <div>
                              <label className="block mb-1 text-sm text-base-content/70">Gender</label>
                              <select
                                name={`dependants.${index}.gender`}
                                value={dependant.gender}
                                onChange={handleInputChange}
                                className="w-full select select-bordered"
                              >
                                <option value="">Select Gender</option>
                                <option value="male">Male</option>
                                <option value="female">Female</option>
                                <option value="other">Other</option>
                              </select>
                            </div>
                          </div>

                          {/* Dependant HMO Toggle & Validation Section */}
                          <div className="pt-4 border-t border-base-200">
                            {isHmoPatient && (
                              <div className="mt-2 space-y-4">
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                  <div>
                                    <label className="block mb-1 text-sm font-medium text-base-content/80">
                                      Dependant HMO Provider <span className="text-error">*</span>
                                    </label>
                                    <input
                                      type="text"
                                      name={`dependants.${index}.hmo.provider`}
                                      value={dependant.hmo?.provider || ''}
                                      onChange={handleInputChange}
                                      placeholder="e.g., Bastion, Avon"
                                      className="w-full input input-bordered"
                                    />
                                  </div>
                                  <div>
                                    <label className="block mb-1 text-sm font-medium text-base-content/80">
                                      Dependant Member ID <span className="text-error">*</span>
                                    </label>
                                    <input
                                      type="text"
                                      name={`dependants.${index}.hmo.memberId`}
                                      value={dependant.hmo?.memberId || ''}
                                      onChange={handleInputChange}
                                      placeholder="e.g., 34758H90938/01"
                                      className="w-full input input-bordered"
                                    />
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                  <div>
                                    <label className="block mb-1 text-sm font-medium text-base-content/80">
                                      Dependant Plan <span className="text-error">*</span>
                                    </label>
                                    <input
                                      type="text"
                                      name={`dependants.${index}.hmo.plan`}
                                      value={dependant.hmo?.plan || ''}
                                      onChange={handleInputChange}
                                      placeholder="e.g., Diamond, Family Gold"
                                      className="w-full input input-bordered"
                                    />
                                  </div>
                                  <div>
                                    <label className="block mb-1 text-sm font-medium text-base-content/80">
                                      Dependant Expiry Date <span className="text-error">*</span>
                                    </label>
                                    <input
                                      type="date"
                                      name={`dependants.${index}.hmo.expiresAt`}
                                      value={dependant.hmo?.expiresAt || ''}
                                      onChange={handleInputChange}
                                      className="w-full input input-bordered"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Submit Button */}
            <div className="flex justify-center">
              <button 
                type="submit" 
                className="btn btn-primary btn-wide"
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <span className="loading loading-spinner loading-sm"></span>
                    Registering...
                  </>
                ) : (
                  'Register Now'
                )}
              </button>
            </div>
          </form>
    </FrontdeskLayout>
  );
};

export default Registration;
