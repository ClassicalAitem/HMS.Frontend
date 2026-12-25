import { useEffect, useState } from 'react';
import { renderSVG } from 'uqr';
import toast from 'react-hot-toast';
import { FaCopy, FaShieldAlt } from 'react-icons/fa';
import RoleBasedLayout from '@/layouts/RoleBasedLayout';
import developerSignInAPI from '@/services/api/developerSignInAPI';
import { getErrorMessage } from '@/utils/errorHandler';

const copy = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Copied');
  } catch {
    toast.error('Could not copy. Select it and copy it yourself');
  }
};

const TwoFactorPage = () => {
  const [status, setStatus] = useState(null);
  const [setup, setSetup] = useState(null);
  const [backupCodes, setBackupCodes] = useState(null);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
      setPassword('');
      setCode('');
    } catch (problem) {
      setError(getErrorMessage(problem, 'Something went wrong. Please try again'));
    } finally {
      setBusy(false);
    }
  };

  const load = async () => setStatus(await developerSignInAPI.twoFactorStatus());

  useEffect(() => {
    run(load);
  }, []);

  const submit = (event) => {
    event.preventDefault();
    run(async () => {
      if (status.isOn) {
        await developerSignInAPI.turnOffTwoFactor(password, code);
        toast.success('Two-step sign-in is off');
        await load();
      } else if (setup) {
        const answer = await developerSignInAPI.confirmTwoFactor(code);
        setBackupCodes(answer.backupCodes);
        setSetup(null);
        setStatus({ isOn: true, backupCodesLeft: answer.backupCodes.length });
      } else {
        setSetup(await developerSignInAPI.startTwoFactor(password));
      }
    });
  };

  const passwordBox = (
    <label className="block space-y-1">
      <span className="text-sm font-medium">Your password</span>
      <input
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        className="input input-bordered w-full"
      />
    </label>
  );
  const codeBox = (label) => (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      <input
        type="text"
        autoComplete="one-time-code"
        maxLength={12}
        value={code}
        onChange={(event) => setCode(event.target.value)}
        className="input input-bordered w-full"
      />
    </label>
  );
  const ready = status?.isOn ? password && code : setup ? code : password;

  return (
    <RoleBasedLayout>
      <div className="mx-auto max-w-xl space-y-6 pb-10">
        <div className="flex items-center gap-3">
          <FaShieldAlt className="h-6 w-6 text-primary" />
          <h1 className="text-xl font-bold">Two-step sign-in</h1>
          {status && (
            <span className={`badge ${status.isOn ? 'badge-success' : 'badge-ghost'}`}>{status.isOn ? 'On' : 'Off'}</span>
          )}
        </div>

        {backupCodes ? (
          <section className="space-y-4 rounded-2xl border border-base-300 bg-base-100 p-6">
            <h2 className="font-semibold">Save your backup codes</h2>
            <p className="text-sm text-base-content/80">
              If you lose your phone, each code signs you in once. They are not shown again, so keep them somewhere safe
              that is not your phone.
            </p>
            <ul className="grid grid-cols-2 gap-2 rounded-xl bg-base-200 p-4 text-center font-mono">
              {backupCodes.map((each) => (
                <li key={each}>{each}</li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-outline gap-2" onClick={() => copy(backupCodes.join('\n'))}>
                <FaCopy /> Copy codes
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setBackupCodes(null)}>
                I have saved them
              </button>
            </div>
          </section>
        ) : (
          status && (
            <form onSubmit={submit} className="space-y-4 rounded-2xl border border-base-300 bg-base-100 p-6">
              {status.isOn && (
                <>
                  <p className="text-sm text-base-content/80">
                    Signing in needs your password and a code from your phone. You have {status.backupCodesLeft} backup{' '}
                    {status.backupCodesLeft === 1 ? 'code' : 'codes'} left. To get new ones, turn this off and on again.
                  </p>
                  {passwordBox}
                  {codeBox('Code from your app, or a backup code')}
                </>
              )}
              {!status.isOn && !setup && (
                <>
                  <p className="text-sm text-base-content/80">
                    Add a second step to your sign-in: a 6-digit code from Google Authenticator, Microsoft Authenticator
                    or a similar free app on your phone.
                  </p>
                  {passwordBox}
                </>
              )}
              {setup && (
                <>
                  <p className="text-sm text-base-content/80">
                    Scan this with your authenticator app, then type the 6-digit code it shows.
                  </p>
                  <img
                    alt="QR code for your authenticator app"
                    className="mx-auto w-56 rounded-xl bg-white p-2"
                    src={`data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(setup.link))}`}
                  />
                  <div className="text-sm">
                    <p className="text-base-content/80">Cannot scan it? Type this key into the app:</p>
                    <div className="mt-1 flex items-center gap-2">
                      <code className="break-all rounded bg-base-200 px-2 py-1">{setup.secret.match(/.{4}/g).join(' ')}</code>
                      <button type="button" aria-label="Copy key" className="btn btn-ghost btn-sm" onClick={() => copy(setup.secret)}>
                        <FaCopy />
                      </button>
                    </div>
                  </div>
                  {codeBox('6-digit code')}
                </>
              )}
              {error && (
                <p role="alert" className="text-sm text-error">
                  {error}
                </p>
              )}
              <button type="submit" disabled={busy || !ready} className={`btn ${status.isOn ? 'btn-error' : 'btn-primary'}`}>
                {busy && <span className="loading loading-spinner loading-sm" />}
                {status.isOn ? 'Turn off' : setup ? 'Turn on' : 'Set up'}
              </button>
            </form>
          )
        )}
        {!status && error && (
          <p role="alert" className="text-error">
            {error}
          </p>
        )}
      </div>
    </RoleBasedLayout>
  );
};

export default TwoFactorPage;
