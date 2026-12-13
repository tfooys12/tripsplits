import React from 'react';
import { User } from '../types';
import { Compass, LogOut, Plus, User as UserIcon } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  user: User | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onCreateTrip: () => void;
  activeTripTitle?: string;
  onBackToDashboard: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  user,
  onOpenAuth,
  onLogout,
  onCreateTrip,
  activeTripTitle,
  onBackToDashboard,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToDashboard}
            className="flex items-center gap-2.5 text-left group transition-transform active:scale-95"
          >
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-lg shadow-sm group-hover:bg-slate-800 transition-colors">
              <Compass className="w-5 h-5 text-emerald-400" />
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              TripSplit
            </span>
          </button>

          {activeTripTitle && (
            <div className="hidden sm:flex items-center gap-2 text-sm text-slate-500 pl-3 border-l border-slate-200">
              <button
                onClick={onBackToDashboard}
                className="hover:text-slate-900 transition-colors"
              >
                Trips
              </button>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 truncate max-w-[200px]">
                {activeTripTitle}
              </span>
            </div>
          )}
        </div>

        {/* Zone 2: Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            onClick={onBackToDashboard}
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            My Trips
          </button>
          <a
            href="#features"
            onClick={(e) => {
              e.preventDefault();
              onBackToDashboard();
            }}
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            Expenses & Settlements
          </a>
        </nav>

        {/* Zone 3: Primary Action & Profile */}
        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton />
          {user ? (
            <div className="flex items-center gap-3">
              <button
                onClick={onCreateTrip}
                className="hidden sm:flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                New Trip
              </button>

              <div className="flex items-center gap-2 pl-2 border-l border-slate-200 text-xs">
                <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 font-semibold overflow-hidden">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.fullName}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    user.fullName.charAt(0).toUpperCase()
                  )}
                </div>
                <div className="hidden lg:block text-left">
                  <div className="font-semibold text-slate-900 leading-tight truncate max-w-[120px]">
                    {user.fullName}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate max-w-[120px]">
                    {user.email}
                  </div>
                </div>
                <button
                  onClick={onLogout}
                  title="Sign Out"
                  className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-slate-100 rounded-md transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 shadow-sm"
            >
              <UserIcon className="w-3.5 h-3.5" />
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
