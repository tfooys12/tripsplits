import React from 'react';
import { ActivityLog, Trip, User } from '../types';
import { formatINR } from '../lib/calculations';
import {
  Calendar,
  Compass,
  MapPin,
  Plus,
  Users,
  Wallet,
  CheckCircle2,
  Clock,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';

interface DashboardViewProps {
  user: User | null;
  trips: (Trip & {
    participantCount: number;
    totalExpenditurePaise: number;
    expenseCount: number;
  })[];
  recentLogs: ActivityLog[];
  onSelectTrip: (tripId: string) => void;
  onCreateTrip: () => void;
  onOpenAuth: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  trips,
  recentLogs,
  onSelectTrip,
  onCreateTrip,
  onOpenAuth,
}) => {
  const activeTrips = trips.filter((t) => t.status !== 'completed');
  const completedTrips = trips.filter((t) => t.status === 'completed');

  const totalExpenditurePaise = trips.reduce(
    (acc, t) => acc + (t.totalExpenditurePaise || 0),
    0
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Hero Welcome & KPI Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            {user ? `Welcome back, ${user.fullName.split(' ')[0]}` : 'Group Trip & Expense Manager'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Track shared travel expenses, split costs effortlessly, and settle balances without math headaches.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <button
              onClick={onCreateTrip}
              className="flex items-center gap-2 py-2.5 px-4 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors shadow-sm cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Trip</span>
            </button>
          ) : (
            <button
              onClick={onOpenAuth}
              className="flex items-center gap-2 py-2.5 px-4 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors shadow-sm cursor-pointer whitespace-nowrap"
            >
              <span>Sign In to Manage Trips</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Metric Cards - Clean single elevation */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Total Trips
            </span>
            <Compass className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {trips.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {activeTrips.length} active · {completedTrips.length} completed
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Active Trips
            </span>
            <Clock className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {activeTrips.length}
          </div>
          <div className="text-[11px] text-emerald-600 font-medium mt-1">
            Currently underway or planned
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Total Expenses
            </span>
            <Wallet className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 truncate">
            {formatINR(totalExpenditurePaise)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Combined spend across all trips
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Completed Trips
            </span>
            <CheckCircle2 className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {completedTrips.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Fully settled and archived
          </div>
        </div>
      </div>

      {/* Active Trips Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Active & Upcoming Trips</h2>
          <span className="text-xs text-slate-500">
            {activeTrips.length} {activeTrips.length === 1 ? 'trip' : 'trips'}
          </span>
        </div>

        {activeTrips.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 mx-auto flex items-center justify-center text-slate-400">
              <Compass className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">No active trips yet</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                Start by creating your first group trip with friends, adding expenses, and letting TripSplit handle the math.
              </p>
            </div>
            <button
              onClick={user ? onCreateTrip : onOpenAuth}
              className="inline-flex items-center gap-2 py-2 px-4 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Create Your First Trip</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {activeTrips.map((trip) => (
              <div
                key={trip.id}
                onClick={() => onSelectTrip(trip.id)}
                className="group bg-white rounded-xl border border-slate-200 hover:border-slate-300 shadow-2xs hover:shadow-md transition-all cursor-pointer overflow-hidden flex flex-col"
              >
                {/* Visual Cover Header */}
                <div className="h-36 relative overflow-hidden bg-slate-100">
                  {trip.coverImage ? (
                    <img
                      src={trip.coverImage}
                      alt={trip.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-tr from-slate-900 to-slate-700 flex items-center justify-center">
                      <Compass className="w-8 h-8 text-slate-500" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300 flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                      <span>{trip.status}</span>
                    </div>
                    <h3 className="text-base font-bold truncate text-white leading-tight mt-0.5">
                      {trip.title}
                    </h3>
                  </div>
                </div>

                {/* Card Content */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{trip.destination}</span>
                    </div>

                    {trip.startDate && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>
                          {new Date(trip.startDate).toLocaleDateString('en-IN', {
                            month: 'short',
                            day: 'numeric',
                          })}{' '}
                          {trip.endDate &&
                            `— ${new Date(trip.endDate).toLocaleDateString('en-IN', {
                              month: 'short',
                              day: 'numeric',
                            })}`}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs text-slate-600">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-semibold text-slate-900">
                        {trip.participantCount}
                      </span>{' '}
                      members
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400 uppercase font-medium">
                        Total Spent
                      </div>
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                        {formatINR(trip.totalExpenditurePaise || 0)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Completed Trips (if any) */}
      {completedTrips.length > 0 && (
        <div className="space-y-4 pt-4 border-t border-slate-200">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Completed & Settled Trips</h2>
            <span className="text-xs text-slate-500">{completedTrips.length} trips</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {completedTrips.map((trip) => (
              <div
                key={trip.id}
                onClick={() => onSelectTrip(trip.id)}
                className="bg-white rounded-xl border border-slate-200 p-4 hover:border-slate-300 shadow-2xs hover:shadow-xs transition-all cursor-pointer flex items-center justify-between"
              >
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{trip.title}</h3>
                  <div className="text-xs text-slate-500 mt-0.5">{trip.destination}</div>
                </div>
                <div className="text-right font-mono tabular-nums text-xs font-semibold text-slate-700">
                  {formatINR(trip.totalExpenditurePaise || 0)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Group Activity */}
      {recentLogs.length > 0 && (
        <div className="space-y-3 pt-6 border-t border-slate-200">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Recent Activity</h2>
            <span className="text-xs text-slate-400">Across all trips</span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden shadow-2xs">
            {recentLogs.map((log) => (
              <div key={log.id} className="p-3.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2.5">
                  <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-700 text-[10px]">
                    {log.userName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">{log.userName}</span>{' '}
                    <span className="text-slate-600">{log.description}</span>
                  </div>
                </div>
                <div className="text-[11px] text-slate-400 whitespace-nowrap">
                  {new Date(log.createdAt).toLocaleDateString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
