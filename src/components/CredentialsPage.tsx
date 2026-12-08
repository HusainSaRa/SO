import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, LogIn, Pencil, Plus, Trash2, UserCheck, UserX, X } from 'lucide-react';
import { Country, Credential, CredentialStatus, SessionUser } from '../types';
import { authenticateUser, deleteCredential, saveCredential } from '../services/sheetService';

interface CredentialsPageProps {
  credentials: Credential[];
  loading: boolean;
  session: SessionUser | null;
  onCredentialsUpdated: (next: Credential[]) => void;
  onLoginSuccess: (user: SessionUser) => void;
  onLogout: () => void;
  onGoToData: () => void;
}

export const CredentialsPage: React.FC<CredentialsPageProps> = ({
  credentials,
  loading,
  session,
  onCredentialsUpdated,
  onLoginSuccess,
  onLogout,
  onGoToData,
}) => {
  // Login state
  const [loginCountry, setLoginCountry] = useState<Country>(session?.country || 'UAE');
  const [loginUserName, setLoginUserName] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Table filter
  const [countryFilter, setCountryFilter] = useState<'ALL' | Country>('ALL');
  const [searchText, setSearchText] = useState('');
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});

  // Add / Edit credential modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCred, setEditingCred] = useState<Credential | null>(null);
  const [formSNo, setFormSNo] = useState<number>(1);
  const [formUserName, setFormUserName] = useState('');
  const [formCountry, setFormCountry] = useState<Country>('UAE');
  const [formPassword, setFormPassword] = useState('');
  const [formStatus, setFormStatus] = useState<CredentialStatus>('Active');
  const [savingCred, setSavingCred] = useState(false);
  const [formError, setFormError] = useState('');

  const filteredCredentials = useMemo(() => {
    return credentials
      .filter((c) => (countryFilter === 'ALL' ? true : c.country === countryFilter))
      .filter((c) => {
        if (!searchText.trim()) return true;
        const q = searchText.trim().toLowerCase();
        return (
          c.userName.toLowerCase().includes(q) ||
          String(c.sNo).includes(q) ||
          c.country.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.sNo - b.sNo);
  }, [credentials, countryFilter, searchText]);

  const nextSNo = useMemo(() => {
    if (credentials.length === 0) return 1;
    return Math.max(...credentials.map((c) => c.sNo)) + 1;
  }, [credentials]);

  const openAddModal = () => {
    setEditingCred(null);
    setFormSNo(nextSNo);
    setFormUserName('');
    setFormCountry(loginCountry);
    setFormPassword('');
    setFormStatus('Active');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (cred: Credential) => {
    setEditingCred(cred);
    setFormSNo(cred.sNo);
    setFormUserName(cred.userName);
    setFormCountry(cred.country);
    setFormPassword(cred.password);
    setFormStatus(cred.status);
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveCredential = async (andSignIn: boolean) => {
    if (!formUserName.trim() || !formPassword.trim()) {
      setFormError('User Name and Password are required.');
      return;
    }

    const duplicate = credentials.find(
      (c) =>
        c.id !== editingCred?.id &&
        c.userName.trim().toLowerCase() === formUserName.trim().toLowerCase() &&
        c.country === formCountry
    );
    if (duplicate) {
      setFormError(`User Name "${formUserName.trim()}" already exists for ${formCountry}.`);
      return;
    }

    setSavingCred(true);
    setFormError('');
    try {
      const payload: Credential = {
        id: editingCred?.id || `cred_${Date.now()}`,
        sNo: Number(formSNo) || nextSNo,
        userName: formUserName.trim(),
        country: formCountry,
        password: formPassword,
        status: formStatus,
      };
      const updated = await saveCredential(payload);
      onCredentialsUpdated(updated);
      setModalOpen(false);

      if (andSignIn && payload.status === 'Active') {
        onLoginSuccess({ userName: payload.userName, country: payload.country });
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save credential.');
    } finally {
      setSavingCred(false);
    }
  };

  const handleToggleStatus = async (cred: Credential) => {
    const updatedCred: Credential = {
      ...cred,
      status: cred.status === 'Active' ? 'Inactive' : 'Active',
    };
    const updated = await saveCredential(updatedCred);
    onCredentialsUpdated(updated);
  };

  const handleDelete = async (cred: Credential) => {
    const updated = await deleteCredential(cred);
    onCredentialsUpdated(updated);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!loginUserName.trim() || !loginPassword) {
      setLoginError('Enter User Name and Password.');
      return;
    }

    setLoggingIn(true);
    const res = await authenticateUser(loginUserName, loginPassword, loginCountry);
    setLoggingIn(false);

    if (!res.ok || !res.user) {
      setLoginError(res.error || 'Authentication failed.');
      return;
    }

    setLoginPassword('');
    onLoginSuccess(res.user);
  };

  const handleQuickLogin = (cred: Credential) => {
    if (cred.status !== 'Active') return;
    onLoginSuccess({ userName: cred.userName, country: cred.country });
  };

  return (
    <div className="space-y-6">
      {/* Operator Sign-In Panel */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              Country Workspace Sign In
            </h2>
            <p className="text-sm text-slate-500">
              Select UAE or OMAN and sign in with an active credential. Data, Invoices, and Reports are strictly isolated to the signed-in country.
            </p>
          </div>

          {session && (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-2.5">
              <div className="text-sm text-slate-700">
                <span className="font-semibold text-slate-900">{session.userName}</span>
                <span className="mx-2 text-slate-400">&middot;</span>
                <span className="font-mono font-semibold text-blue-700">{session.country} Workspace</span>
              </div>
              <button
                type="button"
                onClick={onGoToData}
                className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                Open {session.country} Data
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                Sign Out
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleLoginSubmit} className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
          <div className="md:col-span-3">
            <span className="mb-1.5 block text-xs font-medium text-slate-600">Country</span>
            <div className="grid grid-cols-2 rounded-md bg-slate-100 p-1">
              {(['UAE', 'OMAN'] as Country[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setLoginCountry(c);
                    setLoginError('');
                  }}
                  className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    loginCountry === c
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="login-username" className="mb-1.5 block text-xs font-medium text-slate-600">
              User Name
            </label>
            <input
              id="login-username"
              type="text"
              value={loginUserName}
              onChange={(e) => setLoginUserName(e.target.value)}
              placeholder="Enter user name"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="login-password" className="mb-1.5 block text-xs font-medium text-slate-600">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showLoginPassword ? 'text' : 'password'}
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <button
                type="button"
                onClick={() => setShowLoginPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
              >
                {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={loggingIn}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <LogIn className="h-4 w-4" />
              {loggingIn ? 'Signing In...' : `Sign In to ${loginCountry}`}
            </button>
          </div>
        </form>

        {loginError && (
          <p className="mt-3 text-sm font-medium text-red-700">{loginError}</p>
        )}
      </section>

      {/* Credentials Sheet Directory */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Credentials Directory</h2>
            <p className="text-xs text-slate-500">
              {credentials.length} total users &middot; UAE ({credentials.filter((c) => c.country === 'UAE').length}) &middot; OMAN ({credentials.filter((c) => c.country === 'OMAN').length})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
              {(['ALL', 'UAE', 'OMAN'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setCountryFilter(tab)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    countryFilter === tab
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'ALL' ? 'All Countries' : tab}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search user name..."
              className="w-48 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />

            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Add Credential
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-700 bg-slate-800 text-xs font-bold text-white">
                <th className="px-4 py-3 whitespace-nowrap">S.NO</th>
                <th className="px-4 py-3 whitespace-nowrap">USER NAME</th>
                <th className="px-4 py-3 whitespace-nowrap">COUNTRY</th>
                <th className="px-4 py-3 whitespace-nowrap">PASSWORD</th>
                <th className="px-4 py-3 whitespace-nowrap">STATUS</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                    Loading credentials from sheet...
                  </td>
                </tr>
              ) : filteredCredentials.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center">
                    <p className="text-sm font-medium text-slate-700">No credentials added yet.</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Add a UAE or OMAN operator credential to sign in and manage orders.
                    </p>
                    <button
                      type="button"
                      onClick={openAddModal}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                    >
                      <Plus className="h-4 w-4" />
                      Create First Credential
                    </button>
                  </td>
                </tr>
              ) : (
                filteredCredentials.map((cred) => {
                  const isVisible = !!visiblePasswords[cred.id];
                  const isCurrentSession =
                    session?.userName === cred.userName && session?.country === cred.country;

                  return (
                    <tr key={cred.id} className="h-11 hover:bg-slate-50/80">
                      <td className="px-4 py-2.5 text-sm font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                        {cred.sNo}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                        {cred.userName}
                        {isCurrentSession && (
                          <span className="ml-2 text-xs font-normal text-blue-700">&middot; Signed In</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-sm font-bold text-slate-800 whitespace-nowrap">
                        {cred.country}
                      </td>
                      <td className="px-4 py-2.5 text-sm text-slate-700 tabular-nums whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <span>{isVisible ? cred.password : '••••••••'}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setVisiblePasswords((prev) => ({ ...prev, [cred.id]: !prev[cred.id] }))
                            }
                            className="text-slate-400 hover:text-slate-700"
                            aria-label={isVisible ? 'Hide password' : 'Show password'}
                          >
                            {isVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            cred.status === 'Active' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {cred.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {cred.status === 'Active' && (
                            <button
                              type="button"
                              onClick={() => handleQuickLogin(cred)}
                              className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                              title={`Sign in to ${cred.country} as ${cred.userName}`}
                            >
                              Login
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(cred)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            title={cred.status === 'Active' ? 'Mark Inactive' : 'Mark Active'}
                            aria-label="Toggle status"
                          >
                            {cred.status === 'Active' ? (
                              <UserX className="h-4 w-4" />
                            ) : (
                              <UserCheck className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(cred)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            title="Edit credential"
                            aria-label="Edit credential"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(cred)}
                            className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                            title="Delete credential"
                            aria-label="Delete credential"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit Credential Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                {editingCred ? 'Edit Credential' : 'Add New Credential'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 px-6 py-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">S.NO</label>
                  <input
                    type="number"
                    min={1}
                    value={formSNo}
                    onChange={(e) => setFormSNo(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">COUNTRY</label>
                  <select
                    value={formCountry}
                    onChange={(e) => setFormCountry(e.target.value as Country)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="UAE">UAE</option>
                    <option value="OMAN">OMAN</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">USER NAME</label>
                <input
                  type="text"
                  value={formUserName}
                  onChange={(e) => setFormUserName(e.target.value)}
                  placeholder="e.g. uae_sales_01"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">PASSWORD</label>
                <input
                  type="text"
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">STATUS</label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as CredentialStatus)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>

              {formError && <p className="text-xs font-medium text-red-700">{formError}</p>}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingCred}
                onClick={() => handleSaveCredential(false)}
                className="rounded-md border border-slate-300 bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {savingCred ? 'Saving...' : 'Save'}
              </button>
              {formStatus === 'Active' && (
                <button
                  type="button"
                  disabled={savingCred}
                  onClick={() => handleSaveCredential(true)}
                  className="rounded-md bg-blue-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  Save &amp; Sign In
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
