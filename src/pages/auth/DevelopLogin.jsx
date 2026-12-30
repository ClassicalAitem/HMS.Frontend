import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { FaArrowLeft, FaEye, FaEyeSlash, FaLock, FaShieldAlt, FaUser } from 'react-icons/fa';
import { AuthInput, AuthLayout } from '@/components/auth';
import developerSignInAPI from '@/services/api/developerSignInAPI';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { signedIn, toSession } from '@/store/slices/authSlice';
import { getErrorMessage } from '@/utils/errorHandler';
import { DEVELOPER_LOGIN, rememberLoginPath, STAFF_LOGIN } from '@/utils/loginPath';
import { isTokenExpired } from '@/utils/serverClock';
import { pageAfterSignIn } from '@/utils/lastPage';

const HOME = '/developer/health';

const DevelopLogin = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { isAuthenticated, user, token } = useAppSelector((state) => state.auth);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [ticket, setTicket] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ticket) document.querySelector('input[name="code"]')?.focus();
  }, [ticket]);

  if (isAuthenticated && localStorage.getItem('token') && !isTokenExpired(token)) {
    return <Navigate to={user?.role === 'developer' ? HOME : STAFF_LOGIN} replace />;
  }

  const startAgain = (message = '') => {
    setTicket(null);
    setCode('');
    setPassword('');
    setError(message);
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const answer = ticket
        ? await developerSignInAPI.loginWithCode(ticket, code)
        : await developerSignInAPI.login(email.trim(), password);
      if (answer.needsCode) {
        setPassword('');
        setTicket(answer.ticket);
        return;
      }
      rememberLoginPath(DEVELOPER_LOGIN);
      dispatch(signedIn(toSession(answer)));
      const { to, state } = await pageAfterSignIn(null, HOME);
      navigate(to, { replace: true, state });
    } catch (problem) {
      const message = problem.response?.data?.message;
      if (message?.message && message.data) {
        // Still on the password they were given.
        rememberLoginPath(DEVELOPER_LOGIN);
        localStorage.setItem('changePasswordUserId', message.data);
        navigate('/change-password-default');
        return;
      }
      const text = getErrorMessage(problem, 'Could not sign in. Please try again');
      if (ticket && /email and password again/i.test(text)) startAgain(text);
      else {
        setCode('');
        setError(text);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title={ticket ? 'Enter your code' : 'Developer sign in'}
      subtitle={ticket ? 'Open your authenticator app and type the 6-digit code' : 'For developer accounts only'}
      showCarousel
    >
      <form onSubmit={submit} className="space-y-6">
        {ticket ? (
          <>
            <AuthInput
              type="text"
              name="code"
              autoComplete="one-time-code"
              placeholder="6-digit code"
              icon={FaShieldAlt}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              maxLength={12}
              error={Boolean(error)}
            />
            <p className="-mt-3 text-sm text-base-content/70">
              No phone with you? Type one of your backup codes instead.
            </p>
          </>
        ) : (
          <>
            <AuthInput
              type="email"
              name="email"
              autoComplete="off"
              placeholder="Email address"
              icon={FaUser}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={Boolean(error)}
            />
            <AuthInput
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete="new-password"
              placeholder="Password"
              icon={FaLock}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              rightIcon={showPassword ? <FaEyeSlash /> : <FaEye />}
              onRightIconClick={() => setShowPassword(!showPassword)}
              error={Boolean(error)}
            />
          </>
        )}
        {error && (
          <p role="alert" className="-mt-2 text-sm text-error">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || (ticket ? code.replace(/[\s-]/g, '').length < 6 : !email.trim() || !password)}
          className="btn btn-primary h-12 w-full rounded-xl text-base"
        >
          {busy && <span className="loading loading-spinner loading-sm" />}
          {ticket ? 'Verify and sign in' : 'Sign in'}
        </button>
      </form>
      <div className="mt-6 text-center text-sm">
        {ticket ? (
          <button type="button" onClick={() => startAgain()} className="btn btn-ghost btn-sm gap-2">
            <FaArrowLeft /> Use another account
          </button>
        ) : (
          <Link to={STAFF_LOGIN} className="text-base-content/70 underline-offset-4 hover:underline">
            Hospital staff? Sign in here
          </Link>
        )}
      </div>
    </AuthLayout>
  );
};

export default DevelopLogin;
