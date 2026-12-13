import React, { useState } from 'react';
import { Trip } from '../types';
import { formatINR, paiseToRupees, rupeesToPaise } from '../lib/calculations';
import { AlertCircle, CheckCircle, Edit3, Target, TrendingUp, Zap } from 'lucide-react';

interface BudgetTrackerCardProps {
  trip: Trip;
  totalSpentPaise: number;
  onUpdateBudget: (budgetPaise: number) => Promise<void>;
}

export const BudgetTrackerCard: React.FC<BudgetTrackerCardProps> = ({
  trip,
  totalSpentPaise,
  onUpdateBudget,
}) => {
  const [editing, setEditing] = useState(false);
  const [inputRupees, setInputRupees] = useState(
    trip.budgetPaise ? paiseToRupees(trip.budgetPaise).toString() : '25000'
  );
  const [saving, setSaving] = useState(false);

  const budgetPaise = trip.budgetPaise || 0;
  const hasBudget = budgetPaise > 0;

  const percentUsed = hasBudget
    ? Math.min(Math.round((totalSpentPaise / budgetPaise) * 100), 100)
    : 0;

  const remainingPaise = Math.max(0, budgetPaise - totalSpentPaise);
  const isOverBudget = hasBudget && totalSpentPaise > budgetPaise;

  // Calculate day metrics if dates are set
  const dayMetrics = (() => {
    if (!trip.startDate) return null;
    const start = new Date(trip.startDate);
    const end = trip.endDate ? new Date(trip.endDate) : new Date(start.getTime() + 5 * 86400000);
    const now = new Date();

    const totalDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86400000) + 1);
    const elapsedDays = Math.max(
      1,
      Math.min(totalDays, Math.ceil((now.getTime() - start.getTime()) / 86400000) + 1)
    );
    const remainingDays = Math.max(1, totalDays - elapsedDays);

    const avgDailySpendPaise = Math.round(totalSpentPaise / elapsedDays);
    const safeDailyRemainingPaise = Math.round(remainingPaise / remainingDays);

    return {
      totalDays,
      elapsedDays,
      remainingDays,
      avgDailySpendPaise,
      safeDailyRemainingPaise,
    };
  })();

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(inputRupees);
    if (isNaN(val) || val <= 0) return;
    setSaving(true);
    try {
      await onUpdateBudget(rupeesToPaise(val));
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
            <Target className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Trip Budget & Spend Velocity</h3>
            <p className="text-[11px] text-slate-500">
              Track real-time burn rate against your target cap
            </p>
          </div>
        </div>

        <button
          onClick={() => setEditing(!editing)}
          className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1 transition-colors"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>{editing ? 'Cancel' : hasBudget ? 'Edit Target' : 'Set Budget'}</span>
        </button>
      </div>

      {/* Editing Form */}
      {editing ? (
        <form onSubmit={handleSaveBudget} className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center gap-2">
          <div className="relative flex-1">
            <span className="absolute left-3 top-2 text-xs font-bold text-slate-400">₹</span>
            <input
              type="number"
              step="100"
              min="100"
              required
              value={inputRupees}
              onChange={(e) => setInputRupees(e.target.value)}
              placeholder="e.g. 30000"
              className="w-full pl-7 pr-3 py-1.5 text-xs font-mono font-semibold bg-white border border-slate-200 rounded-md focus:outline-hidden focus:ring-1 focus:ring-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="py-1.5 px-3 bg-slate-900 text-white text-xs font-semibold rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shadow-xs"
          >
            {saving ? 'Saving...' : 'Save Target'}
          </button>
        </form>
      ) : hasBudget ? (
        <>
          {/* Progress Bar & Status */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                Spent: <strong className="font-mono text-slate-900">{formatINR(totalSpentPaise)}</strong>
              </span>
              <span className="text-slate-500 font-mono">
                Target: {formatINR(budgetPaise)} ({percentUsed}%)
              </span>
            </div>

            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
              <div
                style={{ width: `${percentUsed}%` }}
                className={`h-full transition-all duration-500 ${
                  isOverBudget
                    ? 'bg-rose-500'
                    : percentUsed > 80
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] pt-0.5">
              <div className="flex items-center gap-1">
                {isOverBudget ? (
                  <span className="text-rose-600 font-bold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    Over target by {formatINR(totalSpentPaise - budgetPaise)}
                  </span>
                ) : (
                  <span className="text-emerald-700 font-medium flex items-center gap-1">
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                    {formatINR(remainingPaise)} remaining to spend
                  </span>
                )}
              </div>

              <span className="text-slate-400">
                {percentUsed < 80 ? 'Comfortable pace' : percentUsed <= 100 ? 'Approaching cap' : 'Budget exceeded'}
              </span>
            </div>
          </div>

          {/* Daily Velocity Stats */}
          {dayMetrics && (
            <div className="pt-2 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-2.5 bg-slate-50/70 rounded-lg border border-slate-100">
                <div className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">
                  Avg Daily Spend
                </div>
                <div className="font-mono font-bold text-slate-900 text-sm mt-0.5">
                  {formatINR(dayMetrics.avgDailySpendPaise)}
                  <span className="text-[10px] text-slate-400 font-normal">/day</span>
                </div>
              </div>

              <div className="p-2.5 bg-slate-50/70 rounded-lg border border-slate-100">
                <div className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">
                  Safe Daily Budget
                </div>
                <div className="font-mono font-bold text-indigo-600 text-sm mt-0.5">
                  {formatINR(dayMetrics.safeDailyRemainingPaise)}
                  <span className="text-[10px] text-slate-400 font-normal">/day</span>
                </div>
              </div>

              <div className="col-span-2 sm:col-span-1 p-2.5 bg-slate-50/70 rounded-lg border border-slate-100">
                <div className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">
                  Trip Progress
                </div>
                <div className="font-semibold text-slate-800 text-sm mt-0.5 flex items-center gap-1">
                  <span>Day {dayMetrics.elapsedDays}</span>
                  <span className="text-xs text-slate-400">of {dayMetrics.totalDays}</span>
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="p-4 bg-slate-50 rounded-lg border border-slate-200/80 text-center space-y-2">
          <p className="text-xs text-slate-500">
            No spending budget set for this trip yet. Setting a target helps the group avoid surprise overspending.
          </p>
          <button
            onClick={() => setEditing(true)}
            className="py-1.5 px-3 bg-slate-900 text-white text-xs font-semibold rounded-md hover:bg-slate-800 transition-colors shadow-2xs"
          >
            + Set Trip Budget (e.g. ₹25,000)
          </button>
        </div>
      )}
    </div>
  );
};
