import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Link2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Receipt,
  RefreshCw,
  Table2,
  Wallet,
  X,
} from 'lucide-react';
import { AppPage, Country, Credential, Customer, OrderRow, SessionUser, StockItem, TransferRecord } from './types';
import {
  clearLastSyncError,
  fetchCredentials,
  fetchCustomers,
  fetchOrders,
  fetchStock,
  fetchTransfers,
  getSavedScriptUrl,
  getSavedSession,
  saveSession,
  subscribeSyncStatus,
} from './services/sheetService';
import { CredentialsPage } from './components/CredentialsPage';
import { DataPage } from './components/DataPage';
import { InvoicesPage } from './components/InvoicesPage';
import { CommercialInvoicePage } from './components/CommercialInvoicePage';
import { StockPage } from './components/StockPage';
import { TransferPage } from './components/TransferPage';
import { ReportsPage } from './components/ReportsPage';
import { PaymentStatusPage } from './components/PaymentStatusPage';
import { AppsScriptModal } from './components/AppsScriptModal';
import { LoginScreen } from './components/LoginScreen';
import { SplashOverlay, SplashState } from './components/SplashOverlay';
import { CountryFlag } from './components/CountryFlag';

export default function App() {
  const [page, setPage] = useState<AppPage>('credentials');
  const [session, setSession] = useState<SessionUser | null>(() => getSavedSession());
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [transfers, setTransfers] = useState<TransferRecord[]>([]);

  const [loadingCreds, setLoadingCreds] = useState(false);
  const [loadingCountryData, setLoadingCountryData] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');

  const [scriptModalOpen, setScriptModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedInvoiceOrderId, setSelectedInvoiceOrderId] = useState<string | null>(null);
  const [triggerNewRowCount, setTriggerNewRowCount] = useState(0);
  const [isGasConnected, setIsGasConnected] = useState<boolean>(() => Boolean(getSavedScriptUrl()));
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [splash, setSplash] = useState<SplashState | null>(() => {
    const initial = getSavedSession();
    return {
      mode: 'welcome',
      userName: initial?.userName,
      country: initial?.country,
    };
  });
  const splashTimerRef = useRef<number | null>(null);

  const triggerSplash = useCallback(
    (mode: 'welcome' | 'goodbye', durationMs: number, userName?: string, country?: Country) => {
      if (splashTimerRef.current) {
        window.clearTimeout(splashTimerRef.current);
      }
      setSplash({ mode, userName, country });
      splashTimerRef.current = window.setTimeout(() => {
        setSplash(null);
        splashTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  useEffect(() => {
    splashTimerRef.current = window.setTimeout(() => {
      setSplash(null);
      splashTimerRef.current = null;
    }, 2000);
    return () => {
      if (splashTimerRef.current) {
        window.clearTimeout(splashTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    return subscribeSyncStatus((status) => {
      setPendingSyncCount(status.pendingCount);
      if (status.lastError) {
        setErrorBanner(status.lastError);
      }
    });
  }, []);

  useEffect(() => {
    const handleSidebarShortcut = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        if (window.innerWidth >= 1024) {
          setSidebarOpen((v) => !v);
        } else {
          setMobileMenuOpen((v) => !v);
        }
      }
    };
    window.addEventListener('keydown', handleSidebarShortcut);
    return () => window.removeEventListener('keydown', handleSidebarShortcut);
  }, []);

  const loadCredentials = useCallback(async () => {
    setLoadingCreds(true);
    try {
      const data = await fetchCredentials();
      setCredentials(data);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load credentials.');
    } finally {
      setLoadingCreds(false);
    }
  }, []);

  const loadCountryScope = useCallback(async (user: SessionUser | null) => {
    if (!user) {
      setOrders([]);
      setCustomers([]);
      setStockItems([]);
      setTransfers([]);
      return;
    }
    setLoadingCountryData(true);
    setErrorBanner('');
    try {
      const [countryOrders, countryCustomers, countryStock, countryTransfers] = await Promise.all([
        fetchOrders(user.country),
        fetchCustomers(user.country),
        user.country === 'UAE' ? fetchStock() : Promise.resolve([] as StockItem[]),
        user.country === 'UAE' ? fetchTransfers() : Promise.resolve([] as TransferRecord[]),
      ]);
      setOrders(countryOrders);
      setCustomers(countryCustomers);
      setStockItems(countryStock);
      setTransfers(countryTransfers);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : `Unable to load ${user.country} data.`);
    } finally {
      setLoadingCountryData(false);
    }
  }, []);

  useEffect(() => {
    loadCredentials();
  }, [loadCredentials]);

  useEffect(() => {
    loadCountryScope(session);
  }, [session, loadCountryScope]);

  const handleLoginSuccess = (user: SessionUser) => {
    saveSession(user);
    setSession(user);
    setSelectedInvoiceOrderId(null);
    setPage('data');
    triggerSplash('welcome', 2000, user.userName, user.country);
  };

  const handleLogout = () => {
    const leavingUser = session;
    saveSession(null);
    setSession(null);
    setOrders([]);
    setCustomers([]);
    setStockItems([]);
    setTransfers([]);
    setPage('credentials');
    triggerSplash('goodbye', 1000, leavingUser?.userName, leavingUser?.country);
  };

  const handleNavigate = (target: AppPage) => {
    setMobileMenuOpen(false);
    if (target !== 'credentials' && !session) {
      setPage('credentials');
      setErrorBanner('Sign in with a UAE or OMAN credential first to open Data, Invoices, or Reports.');
      return;
    }
    if ((target === 'commercial' || target === 'stock' || target === 'transfer') && session?.country !== 'UAE') {
      setPage('data');
      return;
    }
    setErrorBanner('');
    setPage(target);
  };

  const handleRefreshAll = async () => {
    setIsGasConnected(Boolean(getSavedScriptUrl()));
    await loadCredentials();
    if (session) {
      await loadCountryScope(session);
    }
  };

  const navItems: { id: AppPage; label: string; icon: React.ReactNode; locked?: boolean }[] = [
    { id: 'credentials', label: 'Credentials', icon: <KeyRound className="h-4 w-4" /> },
    { id: 'data', label: 'Data', icon: <Table2 className="h-4 w-4" />, locked: !session },
    { id: 'invoices', label: 'Invoices', icon: <FileText className="h-4 w-4" />, locked: !session },
    ...(session?.country === 'UAE'
      ? [
          { id: 'commercial' as AppPage, label: 'Commercial Invoice', icon: <Receipt className="h-4 w-4" />, locked: !session },
          { id: 'stock' as AppPage, label: 'Stock', icon: <Boxes className="h-4 w-4" />, locked: !session },
          { id: 'transfer' as AppPage, label: 'Transfer', icon: <ArrowLeftRight className="h-4 w-4" />, locked: !session },
        ]
      : []),
    { id: 'payment_status', label: 'Payment Status', icon: <Wallet className="h-4 w-4" />, locked: !session },
    { id: 'reports', label: 'Reports', icon: <BarChart3 className="h-4 w-4" />, locked: !session },
  ];

  const pageLabel =
    page === 'credentials'
      ? 'Credentials & Login'
      : page === 'data'
        ? `${session?.country || ''} Data`
        : page === 'invoices'
          ? `${session?.country || ''} Invoices`
          : page === 'commercial'
            ? 'UAE Commercial Invoice'
            : page === 'stock'
              ? 'UAE Stock'
              : page === 'transfer'
                ? 'UAE Transfer'
                : page === 'payment_status'
                  ? `${session?.country || ''} Payment Status`
                  : `${session?.country || ''} Reports`;

  if (!session) {
    return (
      <>
        <SplashOverlay splash={splash} />
        <LoginScreen
          credentials={credentials}
          loadingCreds={loadingCreds}
          isGasConnected={isGasConnected}
          onLoginSuccess={handleLoginSuccess}
          onCredentialsUpdated={setCredentials}
          onOpenScriptModal={() => setScriptModalOpen(true)}
        />
        <AppsScriptModal
          isOpen={scriptModalOpen}
          onClose={() => setScriptModalOpen(false)}
          onConnectionChanged={handleRefreshAll}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      {sidebarOpen && (
        <aside className="no-print hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
          <div className="flex h-16 items-center justify-between gap-2 px-3 border-b border-slate-800 bg-slate-900">
            <span className="inline-flex items-center gap-1.5 text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              <span>SARA PLAZA</span>
              <CountryFlag country={session.country} className="h-3.5 w-5 ring-1 ring-white/25" />
            </span>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 hover:text-white whitespace-nowrap shrink-0"
              title="Hide Sidebar (Full Screen View)"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
              <span>Sidebar</span>
            </button>
          </div>

        <div className="flex-1 px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-800'
                    : item.locked
                      ? 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.id === 'data' && session && (
                  <span className="text-sm font-semibold text-slate-600 tabular-nums">{orders.length}</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="border-t border-slate-200 p-4 space-y-3">
          {session && (
            <div className="text-xs text-slate-600 space-y-1">
              <div className="font-semibold text-slate-900 truncate">{session.userName}</div>
              <div className="text-blue-700 font-semibold">
                {session.country} Scope &middot; <span className="tabular-nums">{customers.length}</span> customers
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setScriptModalOpen(true)}
            className="flex w-full items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-slate-500" />
            <span>{isGasConnected ? 'Google Sheet Linked' : 'Connect Google Script'}</span>
          </button>

          {session && (
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
        </aside>
      )}

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 flex w-64 flex-col bg-white border-r border-slate-200">
            <div className="flex h-16 items-center justify-between px-5 border-b border-slate-800 bg-slate-900">
              <span className="inline-flex items-center gap-2 text-xl font-bold tracking-tight text-white whitespace-nowrap">
                <span>SARA PLAZA</span>
                <CountryFlag country={session.country} className="h-4 w-6 ring-1 ring-white/25" />
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-semibold ${
                    page === item.id
                      ? 'bg-blue-50 text-blue-800'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
            <div className="border-t border-slate-200 p-4 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setScriptModalOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>{isGasConnected ? 'Google Sheet Linked' : 'Connect Google Script'}</span>
              </button>
              {session && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out ({session.country})</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 ${
          sidebarOpen ? 'lg:pl-60' : 'lg:pl-0'
        } print:pl-0 flex flex-col min-w-0`}
      >
        {/* Top Bar (3-zone contract) */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-8 border-b border-slate-800 bg-slate-900 px-4 sm:px-6 text-white">
          {/* Zone 1: Page Breadcrumb / Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700 lg:hidden"
              aria-label="Toggle sidebar"
              title="Show / Hide Sidebar (F1)"
            >
              <Menu className="h-4 w-4" />
              <span>Sidebar (F1)</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700 shrink-0"
              title={sidebarOpen ? 'Hide Sidebar (F1)' : 'Show Sidebar (F1)'}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" />
              )}
              <span>Sidebar (F1)</span>
            </button>
            <h1 className="text-lg font-bold tracking-tight text-white truncate whitespace-nowrap">
              {pageLabel}
            </h1>
          </div>

          {/* Zone 2: Clean Typography Nav / Context */}
          <nav className="hidden md:flex items-center gap-6 text-sm text-slate-300">
            {session ? (
              <span className="whitespace-nowrap">
                Operator: <span className="font-bold text-white">{session.userName}</span>
                <span className="mx-2 text-slate-500">&middot;</span>
                Country: <span className="font-bold text-blue-300">{session.country}</span>
                <span className="mx-2 text-slate-500">&middot;</span>
                <span className={pendingSyncCount > 0 ? 'text-amber-300 font-semibold' : 'text-slate-300'}>
                  {pendingSyncCount > 0
                    ? `Saving to Google Sheet (${pendingSyncCount})...`
                    : isGasConnected
                      ? 'Google Sheet Sync'
                      : 'Local Sheet Mode'}
                </span>
              </span>
            ) : (
              <span className="whitespace-nowrap">
                Not signed in &middot; Select UAE or OMAN
              </span>
            )}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            {page === 'data' && session ? (
              <button
                type="button"
                onClick={() => setTriggerNewRowCount((c) => c + 1)}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500 whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                Add New Row (F2)
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRefreshAll}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-700 whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    loadingCreds || loadingCountryData ? 'animate-spin' : ''
                  }`}
                />
                Sync Sheet
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main
          className={`flex-1 p-4 sm:p-6 print:p-0 ${
            sidebarOpen ? 'max-w-[1600px]' : 'max-w-none'
          } print:max-w-none w-full mx-auto space-y-4 print:space-y-0`}
        >
          {errorBanner && (
            <div className="no-print flex items-center justify-between rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => {
                  setErrorBanner('');
                  clearLastSyncError();
                }}
                className="text-red-700 hover:text-red-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {page === 'credentials' && (
            <CredentialsPage
              credentials={credentials}
              loading={loadingCreds}
              session={session}
              onCredentialsUpdated={setCredentials}
              onLoginSuccess={handleLoginSuccess}
              onLogout={handleLogout}
              onGoToData={() => setPage('data')}
            />
          )}

          {page === 'data' && session && (
            <DataPage
              country={session.country}
              orders={orders}
              loading={loadingCountryData}
              onOrdersUpdated={setOrders}
              onCustomerSaved={(saved) =>
                setCustomers((prev) => {
                  const exists = prev.some((c) => c.mobileNumber === saved.mobileNumber);
                  return exists
                    ? prev.map((c) => (c.mobileNumber === saved.mobileNumber ? saved : c))
                    : [...prev, saved];
                })
              }
              onOpenInvoice={(order) => {
                setSelectedInvoiceOrderId(order.id);
                setPage('invoices');
              }}
              triggerNewRowCount={triggerNewRowCount}
            />
          )}

          {page === 'invoices' && session && (
            <InvoicesPage
              country={session.country}
              orders={orders}
              selectedOrderId={selectedInvoiceOrderId}
              onOrdersUpdated={setOrders}
            />
          )}

          {page === 'commercial' && session?.country === 'UAE' && (
            <CommercialInvoicePage orders={orders} />
          )}

          {page === 'stock' && session?.country === 'UAE' && (
            <StockPage
              orders={orders}
              stockItems={stockItems}
              transfers={transfers}
              loading={loadingCountryData}
              onStockUpdated={setStockItems}
            />
          )}

          {page === 'transfer' && session?.country === 'UAE' && (
            <TransferPage
              stockItems={stockItems}
              orders={orders}
              transfers={transfers}
              loading={loadingCountryData}
              onTransfersUpdated={setTransfers}
            />
          )}

          {page === 'payment_status' && session && (
            <PaymentStatusPage
              country={session.country}
              orders={orders}
              loading={loadingCountryData}
              onOrdersUpdated={setOrders}
            />
          )}

          {page === 'reports' && session && (
            <ReportsPage country={session.country} orders={orders} />
          )}
        </main>
      </div>

      <AppsScriptModal
        isOpen={scriptModalOpen}
        onClose={() => setScriptModalOpen(false)}
        onConnectionChanged={handleRefreshAll}
      />
      <SplashOverlay splash={splash} />
    </div>
  );
}
