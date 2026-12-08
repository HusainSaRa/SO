import React, { useState } from 'react';
import { Check, Copy, Download, Link2, RefreshCw, Unlink, UploadCloud, X } from 'lucide-react';
import { GOOGLE_APPS_SCRIPT_CODE } from '../constants/appsScriptTemplate';
import {
  getSavedScriptUrl,
  saveScriptUrl,
  syncLocalWorkspaceToGas,
  testGasConnection,
} from '../services/sheetService';

interface AppsScriptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConnectionChanged: () => void;
}

export const AppsScriptModal: React.FC<AppsScriptModalProps> = ({
  isOpen,
  onClose,
  onConnectionChanged,
}) => {
  const [urlInput, setUrlInput] = useState<string>(() => getSavedScriptUrl());
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [pushing, setPushing] = useState(false);

  if (!isOpen) return null;

  const handleTestAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlInput.trim();
    if (!cleaned) {
      saveScriptUrl('');
      setTestResult({ ok: true, message: 'Disconnected. Using browser local workspace storage.' });
      onConnectionChanged();
      return;
    }

    setTesting(true);
    setTestResult(null);
    const res = await testGasConnection(cleaned);
    setTesting(false);

    if (res.ok) {
      saveScriptUrl(cleaned);
      setTestResult({
        ok: true,
        message: `Connected to Google Sheet "${res.spreadsheetName || 'Active Spreadsheet'}". All new additions, edits, and deletions now auto-sync directly to Google Sheets.`,
      });
      onConnectionChanged();
    } else {
      setTestResult({
        ok: false,
        message: `Connection failed: ${res.error || 'Check Web App URL and "Anyone" access permission.'}`,
      });
    }
  };

  const handlePushLocal = async () => {
    setPushing(true);
    setTestResult(null);
    try {
      const res = await syncLocalWorkspaceToGas();
      setTestResult({
        ok: true,
        message: `Synced ${res.counts.credentials} credentials, ${res.counts.customers} customers, and ${res.counts.orders} orders to Google Sheet.`,
      });
      onConnectionChanged();
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Push failed.',
      });
    } finally {
      setPushing(false);
    }
  };

  const handleDisconnect = () => {
    setUrlInput('');
    saveScriptUrl('');
    setTestResult({ ok: true, message: 'Disconnected Google Script URL. Switched to local browser storage.' });
    onConnectionChanged();
  };

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadCode = () => {
    const blob = new Blob([GOOGLE_APPS_SCRIPT_CODE], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Google Apps Script &amp; Google Sheet Connection</h2>
            <p className="text-sm text-slate-500">
              When linked, all Credentials, Customers, and UAE/OMAN Data changes auto-sync live to your Google Sheet.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <form onSubmit={handleTestAndSave} className="space-y-3">
            <label htmlFor="gas-url" className="block text-sm font-medium text-slate-700">
              Google Apps Script Web App URL
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="gas-url"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <button
                type="submit"
                disabled={testing}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {testing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                {testing ? 'Verifying...' : 'Test & Connect'}
              </button>
              {getSavedScriptUrl() && (
                <>
                  <button
                    type="button"
                    disabled={pushing}
                    onClick={handlePushLocal}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <UploadCloud className="h-4 w-4" />
                    {pushing ? 'Pushing...' : 'Push Local to Sheet'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Unlink className="h-4 w-4" />
                    Disconnect
                  </button>
                </>
              )}
            </div>

            {testResult && (
              <p
                className={`text-sm font-medium ${
                  testResult.ok ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {testResult.message}
              </p>
            )}
          </form>

          <div className="border-t border-slate-200 pt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Google Apps Script Setup (Code.gs)
                </h3>
                <p className="text-xs text-slate-500">
                  Auto-creates Credentials, Customers, Data, Invoices (UAE &amp; OMAN), plus 8 combined Report tabs with a REGION filter column.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied Code.gs' : 'Copy Code.gs'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCode}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Code.gs
                </button>
                <button
                  type="button"
                  onClick={() => setShowCode((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 whitespace-nowrap shrink-0"
                >
                  {showCode ? 'Hide Script' : 'View Script'}
                </button>
              </div>
            </div>

            <ol className="list-decimal pl-5 text-sm text-slate-600 space-y-1.5">
              <li>Create or open a Google Sheet and go to <span className="font-medium text-slate-800">Extensions &rarr; Apps Script</span>.</li>
              <li>Replace any default code in <span className="font-mono text-xs text-slate-800">Code.gs</span> using the Copy button above and save.</li>
              <li>Click <span className="font-medium text-slate-800">Deploy &rarr; New deployment &rarr; Web app</span> (or if updating an existing script: <span className="font-medium text-slate-800">Manage deployments &rarr; Edit &rarr; Version: New version</span>).</li>
              <li>Set <span className="font-medium text-slate-800">Execute as: Me</span> and <span className="font-medium text-slate-800">Who has access: Anyone</span>, then authorize.</li>
              <li>Paste the generated <span className="font-mono text-xs text-slate-800">/exec</span> Web App URL above and click <span className="font-medium text-slate-800">Test &amp; Connect</span>.</li>
              <li>For Netlify multi-PC use without per-PC setup: add <span className="font-mono text-xs text-slate-800">VITE_GOOGLE_SCRIPT_URL</span> in Netlify &rarr; Site configuration &rarr; Environment variables and redeploy.</li>
            </ol>

            {showCode && (
              <pre className="max-h-72 overflow-auto rounded-md border border-slate-200 bg-slate-900 p-4 font-mono text-xs text-slate-100 leading-relaxed">
                {GOOGLE_APPS_SCRIPT_CODE}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
