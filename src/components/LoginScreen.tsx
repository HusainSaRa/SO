import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, FileSpreadsheet, LogIn, Plus } from 'lucide-react';
import { Country, Credential, SessionUser } from '../types';
import { authenticateUser, saveCredential } from '../services/sheetService';
import { CountryFlag } from './CountryFlag';

interface LoginScreenProps {
  credentials: Credential[];
  loadingCreds: boolean;
  isGasConnected: boolean;
  onLoginSuccess: (user: SessionUser) => void;
  onCredentialsUpdated: (next: Credential[]) => void;
  onOpenScriptModal: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  credentials,
  loadingCreds,
  isGasConnected,
  onLoginSuccess,
  onCredentialsUpdated,
  onOpenScriptModal,
}) => {
  const [country, setCountry] = useState<Country>('UAE');
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // First-time setup mode when zero credentials exist yet
  const [setupMode, setSetupMode] = useState(false);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!userName.trim() || !password) {
      setError('Please enter User Name and Password.');
      return;
    }

    setSubmitting(true);
    const res = await authenticateUser(userName, password, country);
    setSubmitting(false);

    if (!res.ok || !res.user) {
      setError(res.error || 'Invalid User Name, Password, or Country.');
      return;
    }

    onLoginSuccess(res.user);
  };

  const handleBootstrapFirstUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!userName.trim() || !password) {
      setError('Enter User Name and Password to create the first credential.');
      return;
    }

    setSubmitting(true);
    try {
      const firstCred: Credential = {
        id: `cred_${Date.now()}`,
        sNo: 1,
        userName: userName.trim(),
        country,
        password,
        status: 'Active',
      };
      const updated = await saveCredential(firstCred);
      onCredentialsUpdated(updated);
      onLoginSuccess({ userName: firstCred.userName, country: firstCred.country });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save first credential.');
    } finally {
      setSubmitting(false);
    }
  };

  const noCredsExist = !loadingCreds && credentials.length === 0;

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-900 flex flex-col justify-between">
      {/* Permanent 3-photo background (Login screen only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 grid grid-cols-3 gap-[2px] bg-white/30"
      >
        <div className="relative h-full w-full overflow-hidden">
          <img
            src="/assets/aistudio/HRT-915_e7d47a9c.jpg"
            alt=""
            className="h-full w-full object-cover object-[42%_12%]"
          />
        </div>
        <div className="relative h-full w-full overflow-hidden">
          <img
            src="/assets/aistudio/VZ-3015_078dbe4e.jpg"
            alt=""
            className="h-full w-full object-cover object-[56%_10%]"
          />
        </div>
        <div className="relative h-full w-full overflow-hidden">
          <img
            src="/assets/aistudio/SPS-111VME_b0995ee6.jpg"
            alt=""
            className="h-full w-full object-cover object-[52%_10%]"
          />
        </div>
        {/* Subtle scrim for crisp card contrast & readable footer */}
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/25 via-slate-950/20 to-slate-950/55" />
      </div>

      <header className="relative z-10 w-full border-b border-slate-800/80 bg-slate-900/95 backdrop-blur-sm px-4 sm:px-8 py-4">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
          <span className="text-xl font-bold tracking-tight text-white">SARA PLAZA</span>
          <button
            type="button"
            onClick={onOpenScriptModal}
            className="inline-flex items-center gap-2 rounded-md border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-slate-300" />
            <span>{isGasConnected ? 'Google Sheet Linked' : 'Connect Google Script'}</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-md my-auto px-4 py-8">
        <div className="rounded-xl border border-white/70 bg-white/95 p-8 shadow-2xl backdrop-blur-md">
          <div className="space-y-1.5">
            {setupMode ? (
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Create First Account
              </h1>
            ) : (
              <div className="flex items-center gap-3.5">
                <img
                  src="/assets/aistudio/Sara_516f363a.png"
                  alt="Sara Online Store Logo"
                  className="h-24 sm:h-28 w-auto shrink-0 object-contain"
                />
                <h1 className="font-brand text-2xl sm:text-3xl font-extrabold tracking-tight text-blue-700 leading-tight">
                  Sara Online Store
                </h1>
              </div>
            )}
            <p className="text-sm text-slate-500">
              {setupMode
                ? 'Create your initial UAE or OMAN login credential in the Credentials sheet.'
                : 'Sign in with your UAE or OMAN credentials to access country data, invoices, and reports.'}
            </p>
          </div>

          <form
            onSubmit={setupMode ? handleBootstrapFirstUser : handleSignIn}
            className="mt-6 space-y-5"
          >
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">COUNTRY</span>
              <div className="grid grid-cols-2 gap-1 rounded-md border border-slate-200 bg-slate-100 p-1">
                {(['UAE', 'OMAN'] as Country[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setCountry(c);
                      setError('');
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded py-2 text-xs font-bold transition-colors ${
                      country === c
                        ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-700'
                        : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    {country === c && <CheckCircle2 className="h-3.5 w-3.5" />}
                    <span>{c}</span>
                    <CountryFlag country={c} className="h-3.5 w-5" />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="gate-username"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                USER NAME
              </label>
              <input
                id="gate-username"
                type="text"
                autoFocus
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="Enter user name"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="gate-password"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                PASSWORD
              </label>
              <div className="relative">
                <input
                  id="gate-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && <p className="text-xs font-medium text-red-700">{error}</p>}

            <button
              type="submit"
              disabled={submitting || loadingCreds}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {setupMode ? <Plus className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
              {loadingCreds
                ? 'Loading Credentials...'
                : submitting
                  ? 'Please wait...'
                  : setupMode
                    ? `Create & Sign In to ${country}`
                    : `Sign In to ${country}`}
            </button>
          </form>

          {noCredsExist && (
            <div className="mt-5 border-t border-slate-200 pt-4 text-center">
              <p className="text-xs text-slate-500">
                {setupMode
                  ? 'Already have credentials in a Google Sheet?'
                  : 'No credentials found yet in this workspace.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSetupMode((v) => !v);
                  setError('');
                }}
                className="mt-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800"
              >
                {setupMode ? 'Back to Sign In' : 'Create First Credential'}
              </button>
            </div>
          )}
        </div>
      </main>

      <footer className="relative z-10 mx-auto w-full max-w-5xl pb-4 pt-2 text-center text-xs font-medium text-white/90 drop-shadow">
        UAE &amp; OMAN Multi-Country Order &amp; Invoice Sheet Ledger
      </footer>
    </div>
  );
};
