import React from 'react';
import { DEFAULT_BRAND_LOGO } from '../services/sheetService';
import { Country } from '../types';

export interface SplashState {
  mode: 'welcome' | 'goodbye';
  userName?: string;
  country?: Country;
}

interface SplashOverlayProps {
  splash: SplashState | null;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export const SplashOverlay: React.FC<SplashOverlayProps> = ({ splash }) => {
  if (!splash) return null;

  const isGoodbye = splash.mode === 'goodbye';
  const greetingPrefix = getTimeGreeting();

  return (
    <div
      className="no-print fixed inset-0 z-[100] flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 px-6 text-white transition-opacity duration-200"
      role="status"
      aria-live="polite"
    >
      <div className="max-w-xl w-full text-center space-y-6">
        <div className="mx-auto inline-flex items-center justify-center rounded-2xl bg-white p-3.5 shadow-xl ring-1 ring-white/20">
          <img
            src={DEFAULT_BRAND_LOGO}
            alt="Sara Online Store"
            className="h-20 w-20 object-contain"
          />
        </div>

        <div className="space-y-3">
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
            SARA ONLINE STORE
          </h1>
          <div className="mx-auto h-1 w-24 rounded-full bg-emerald-400" />
        </div>

        {isGoodbye ? (
          <div className="space-y-2 pt-1">
            <p className="text-2xl sm:text-3xl font-bold text-emerald-300">
              Thank You{splash.userName ? `, ${splash.userName}` : ''}!
            </p>
            <p className="text-sm sm:text-base text-slate-300">
              Signed out safely. Have a wonderful day ahead!
            </p>
          </div>
        ) : (
          <div className="space-y-2 pt-1">
            <p className="text-xl sm:text-2xl font-bold text-emerald-300">
              {splash.userName
                ? `${greetingPrefix}, Welcome ${splash.userName}!`
                : `${greetingPrefix}! Welcome to Sara Online Store`}
            </p>
            <p className="text-sm sm:text-base text-slate-300">
              {splash.userName
                ? `Welcome to Sara Online Store${splash.country ? ` · ${splash.country} Workspace` : ''}`
                : 'Please sign in with your UAE or OMAN credentials to continue.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
