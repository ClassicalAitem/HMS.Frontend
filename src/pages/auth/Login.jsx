/* eslint-disable */
import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { FaEye, FaEyeSlash, FaUser, FaLock, FaClock, FaTimes, FaPaperPlane, FaSpinner, FaExclamationTriangle, FaShieldAlt } from "react-icons/fa";
import { AnimatePresence, motion } from "framer-motion";
import { AuthLayout, AuthInput, WelcomeScreen } from "@/components/auth";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { loginSchema } from "../../../utils/formValidator";
import { useTheme } from "../../contexts/ThemeContext";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { loginUser, clearError, logoutUser } from "../../store/slices/authSlice";
import shiftAccessAPI from "../../services/api/shiftAccessAPI";
import { lagosDayAndTime } from "@/utils/shiftTimes";
import { isTokenExpired } from "@/utils/serverClock";
import { rememberLoginPath, STAFF_LOGIN } from "@/utils/loginPath";
import { pageAfterSignIn } from "@/utils/lastPage";
import toast from "react-hot-toast";
import "../../utils/testAPI"; // This will run the API config test

const DASHBOARDS = {
  'frontdesk': '/frontdesk/dashboard',
  'front-desk': '/frontdesk/dashboard', // Handle backend role format
  'nurse': '/dashboard/nurse',
  'doctor': '/dashboard/doctor',
  'medical-director': '/dashboard/medical-director',
  'admin': '/dashboard/admin',
  'super-admin': '/dashboard/superadmin',
  'cashier': '/cashier/dashboard',
  'accountant': '/accountant/dashboard',
  'account-officer': '/accountant/dashboard',
  'pharmacist': '/dashboard/pharmacist',
  'hmo': '/dashboard/hmo',
  'developer': '/developer/health',
  'it-support': '/developer/health',
  'medical-laboratory': '/dashboard/laboratory',
  'medicallaboratory': '/dashboard/laboratory',
  'medical laboratory': '/dashboard/laboratory',
  'lab-technician': '/dashboard/laboratory',
  'labtechnician': '/dashboard/laboratory',
  'laboratory': '/dashboard/laboratory',
  'sonographer': '/dashboard/sonographer',
  'surgeon': '/dashboard/surgeon',
  'human-resource': '/dashboard/hr',
  'hr': '/dashboard/hr',
};

const getDashboardPath = (role) => DASHBOARDS[role] || '/frontdesk/dashboard';

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const { currentTheme } = useTheme();
  
  // Redux state
  const { isLoading, error, isAuthenticated, user, needsPasswordChange, token } = useAppSelector((state) => state.auth);
  
  // Local state
  const [showPassword, setShowPassword] = useState(false);
  const [welcome, setWelcome] = useState(null); // { name, page } right after signing in
  const signingIn = useRef(false); // the welcome screen opens the next page, not the redirect below

  // Shift Lockout & Emergency Request state
  const [shiftLockData, setShiftLockData] = useState(null);
  const [showShiftLockModal, setShowShiftLockModal] = useState(false);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestEmail, setRequestEmail] = useState("");
  const [requestReason, setRequestReason] = useState("");
  const [requestType, setRequestType] = useState("double_shift");
  const [isSubmittingShiftRequest, setIsSubmittingShiftRequest] = useState(false);

  //Made use of yupResolver for validation
  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    watch,
  } = useForm({
    resolver: yupResolver(loginSchema),
  });

  // Watch form fields to clear errors when user starts typing
  const watchedFields = watch();
  
  useEffect(() => {
    if (error && (watchedFields.email || watchedFields.password)) {
      dispatch(clearError());
    }
  }, [watchedFields.email, watchedFields.password, error, dispatch]);

  // Redirect if user is already authenticated
  useEffect(() => {
    if (signingIn.current) return;
    const localToken = localStorage.getItem('token');
    if (!localToken) return; // Do not auto-redirect if token is missing from localStorage (e.g. during or after logout)
    if (isAuthenticated && user) {
      if (isTokenExpired(token)) {
        dispatch(logoutUser());
        return;
      }
      
      // If user needs to change password, redirect to change password page
      if (needsPasswordChange || user.isDefaultPassword) {
        navigate('/change-password', { replace: true });
        return;
      }
      
      // The page they were trying to open, or their own dashboard
      let current = true;
      pageAfterSignIn(location.state?.from, getDashboardPath(user.role || user.accountType))
        .then(({ to, state }) => current && navigate(to, { replace: true, state }));
      return () => { current = false; };
    }
  }, [isAuthenticated, user, needsPasswordChange, navigate, location.state, token, dispatch]);

  const onSubmit = async (data) => {
    // Clear any previous errors
    dispatch(clearError());
    
    // Dispatch login action
    signingIn.current = true;
    const result = await dispatch(loginUser(data));
    signingIn.current = loginUser.fulfilled.match(result);
    
    
    if (loginUser.fulfilled.match(result)) {
      rememberLoginPath(STAFF_LOGIN);
      const { user: person, needsPasswordChange: mustChangePassword } = result.payload;
      if (mustChangePassword) {
        toast('Please change your default password to continue', { icon: 'ℹ️' });
      }
      setWelcome({
        name: getUserFullName(person),
        // Looked up while the welcome screen shows
        page: mustChangePassword
          ? Promise.resolve({ to: '/change-password' })
          : pageAfterSignIn(location.state?.from, getDashboardPath(person.role || person.accountType)),
      });
    } else {
      
      // Check if it's a default password error (403)
      if (result.payload && typeof result.payload === 'object' && result.payload.type === 'default_password') {
        toast('Please change your default password to continue', { icon: 'ℹ️' });
        // Store user ID for change password page
        localStorage.setItem('changePasswordUserId', result.payload.userId);
        setTimeout(() => {
          navigate('/change-password-default');
        }, 2000);
      } else if (result.payload && typeof result.payload === 'object' && result.payload.type === 'shift_locked') {
        // Shift is locked / outside working hours (403)
        const payloadData = result.payload.shiftData;
        setShiftLockData({
          message: result.payload.message,
          lockoutReason: payloadData?.lockoutReason || result.payload.message,
          nextAllowedLoginTime: payloadData?.nextAllowedLoginTime,
          isOffDay: payloadData?.isOffDay,
          shift: payloadData?.shift,
          email: payloadData?.email || data.email,
        });
        setRequestEmail(data.email || payloadData?.email || '');
        setShowShiftLockModal(true);
      } else {
        const errorMessage = typeof result.payload === 'string' ? result.payload : 
                           (result.payload?.message || 'Login failed. Please try again.');
        toast.error(errorMessage);
      }
    }
    // Error handling is done in the Redux slice
  };

  const handleSendShiftRequest = async (e) => {
    e?.preventDefault();
    if (!requestEmail || !requestReason || requestReason.trim().length < 5) {
      toast.error('Please enter a detailed reason for requesting shift access (min 5 characters).');
      return;
    }

    try {
      setIsSubmittingShiftRequest(true);
      const res = await shiftAccessAPI.requestAccessByEmail({
        email: requestEmail.trim(),
        reason: requestReason.trim(),
        requestType,
      });

      toast.success(
        res?.data?.message || 'Shift access request submitted! Please wait for HR or Super Admin approval.',
        { duration: 6000 }
      );
      setShowRequestModal(false);
      setShowShiftLockModal(false);
      setRequestReason('');
    } catch (err) {
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to submit request';
      toast.error(typeof errMsg === 'string' ? errMsg : 'Failed to submit request');
    } finally {
      setIsSubmittingShiftRequest(false);
    }
  };

  const getUserFullName = (user) => {
    if (!user) return 'User';
    const firstName = user.firstName || '';
    const lastName = user.lastName || '';
    return `${firstName} ${lastName}`.trim() || 'User';
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in with your staff account"
      showCarousel={true}
    >
      {/* Login Form */}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Username Field */}
        <AuthInput
          type="text"
          name="email"
          autoComplete="off"
          placeholder="Email address"
          icon={FaUser}
          showClearButton={true}
          {...register("email")}
          error={errors.email || !!error}
          theme={currentTheme}
          className="text-sm 2xl:text-base"
        />
        <p className="-mt-4 min-h-0 text-sm text-error empty:hidden">{errors.email?.message}</p>

        {/* Password Field */}
        <AuthInput
          type={showPassword ? "text" : "password"}
          name="password"
          autoComplete="new-password"
          placeholder="Password"
          icon={FaLock}
          {...register("password")}
          rightIcon={showPassword ? <FaEyeSlash /> : <FaEye />}
          onRightIconClick={() => setShowPassword(!showPassword)}
          error={errors.password || !!error}
          theme={currentTheme}
          className="text-sm 2xl:text-base"
        />
        <p className="-mt-4 min-h-0 text-sm text-error empty:hidden">{errors.password?.message}</p>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isLoading}
          className="btn btn-primary h-12 w-full rounded-xl text-base"
        >
          {isLoading ? (
            <div className="flex justify-center items-center">
              <div className="mr-2 w-5 h-5 rounded-full border-b-2 border-white animate-spin"></div>
              Signing in...
            </div>
          ) : (
            "Sign In"
          )}
        </button>
      </form>

      {/* Error Display */}
      {error && (
        <div className="p-3 mt-4 text-sm text-red-600 bg-red-50 rounded-lg border border-red-200">
          {typeof error === 'string' ? error : (error?.message || 'An error occurred')}
        </div>
      )}

      {welcome && (
        <WelcomeScreen name={welcome.name} onDone={() => welcome.page.then(({ to, state }) => navigate(to, { replace: true, state }))} />
      )}

      {/* Shift Lockout Notification Modal */}
      <AnimatePresence>
        {showShiftLockModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex fixed inset-0 z-50 justify-center items-center p-4 bg-black/60 backdrop-blur-xs"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-base-100 rounded-3xl p-6 md:p-8 max-w-md w-full shadow-2xl border border-warning/30 text-center relative"
            >
              <div className="w-16 h-16 rounded-full bg-warning/15 text-warning flex items-center justify-center mx-auto mb-4 text-3xl shadow-xs">
                <FaClock />
              </div>

              <h3 className="text-xl font-bold text-base-content mb-1">
                {shiftLockData?.isOffDay ? 'Today is your off day' : 'You are not on shift'}
              </h3>
              <p className="text-xs text-base-content/50 uppercase tracking-wider font-semibold mb-4">
                Hospital Shift Schedule Policy
              </p>

              <div className="bg-base-200/70 p-4 rounded-2xl border border-base-300 text-left mb-6 space-y-2">
                <div className="flex items-start gap-2.5">
                  <FaExclamationTriangle className="text-warning text-sm shrink-0 mt-0.5" />
                  <p className="text-xs text-base-content/80 leading-relaxed font-medium">
                    {shiftLockData?.lockoutReason || shiftLockData?.message || "Your shift has ended and login is restricted during the resting period."}
                  </p>
                </div>

                {shiftLockData?.nextAllowedLoginTime && (
                  <div className="pt-2 border-t border-base-300 text-[11px] text-base-content/60 flex items-center justify-between">
                    <span>Next Allowed Login:</span>
                    <span className="font-semibold text-primary">
                      {lagosDayAndTime(shiftLockData.nextAllowedLoginTime)}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowShiftLockModal(false);
                    setShowRequestModal(true);
                  }}
                  className="w-full py-3 rounded-xl font-semibold text-xs text-white bg-warning hover:bg-warning/90 transition shadow-sm flex items-center justify-center gap-2"
                >
                  <FaPaperPlane className="text-xs" />
                  Ask for more time
                </button>

                <button
                  type="button"
                  onClick={() => setShowShiftLockModal(false)}
                  className="w-full py-2.5 rounded-xl font-medium text-xs text-base-content/60 hover:text-base-content hover:bg-base-200 transition"
                >
                  Dismiss
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Request Shift Access Modal (By Staff Email) */}
      <AnimatePresence>
        {showRequestModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex fixed inset-0 z-50 justify-center items-center p-4 bg-black/60 backdrop-blur-xs"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-base-100 rounded-3xl p-6 md:p-8 max-w-md w-full shadow-2xl border border-base-300 relative text-left"
            >
              <div className="flex items-center justify-between pb-3 border-b border-base-200 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center text-sm">
                    <FaShieldAlt />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-base-content">
                      Request Shift Access
                    </h3>
                    <p className="text-[10px] text-base-content/50">
                      Submit request to HR & Super Admin
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowRequestModal(false)}
                  className="btn btn-ghost btn-circle btn-xs text-base-content/50 hover:text-base-content"
                >
                  <FaTimes />
                </button>
              </div>

              <form onSubmit={handleSendShiftRequest} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-base-content/70 mb-1">
                    Staff Email Address
                  </label>
                  <input
                    type="email"
                    value={requestEmail}
                    onChange={(e) => setRequestEmail(e.target.value)}
                    required
                    placeholder="Enter your registered staff email"
                    className="input input-sm w-full bg-base-200/80 border border-base-300 rounded-xl text-xs focus:bg-base-100 focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-base-content/70 mb-1">
                    Request Category
                  </label>
                  <select
                    value={requestType}
                    onChange={(e) => setRequestType(e.target.value)}
                    className="select select-sm w-full bg-base-200/80 border border-base-300 rounded-xl text-xs focus:bg-base-100 focus:border-primary"
                  >
                    <option value="double_shift">Double Shift (Covering Next Shift)</option>
                    <option value="overtime">Overtime / Critical Patient Care</option>
                    <option value="emergency_call">Emergency Call Duty / Surgeries</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-base-content/70 mb-1">
                    Reason for Access <span className="text-error">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={requestReason}
                    onChange={(e) => setRequestReason(e.target.value)}
                    required
                    minLength={5}
                    placeholder="E.g. Standing in for Nurse Grace in Emergency ICU ward..."
                    className="textarea textarea-sm w-full bg-base-200/80 border border-base-300 rounded-xl text-xs focus:bg-base-100 focus:border-primary leading-relaxed"
                  />
                  <span className="text-[10px] text-base-content/40">
                    HR or Super Admin will review and grant an override.
                  </span>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowRequestModal(false)}
                    className="btn btn-sm btn-ghost flex-1 rounded-xl text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingShiftRequest || !requestEmail || !requestReason}
                    className="btn btn-sm btn-primary flex-1 rounded-xl text-xs gap-1.5"
                  >
                    {isSubmittingShiftRequest ? (
                      <>
                        <FaSpinner className="animate-spin text-xs" /> Submitting...
                      </>
                    ) : (
                      <>
                        <FaPaperPlane className="text-xs" /> Send Request
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AuthLayout>
  );
};

export default Login;
