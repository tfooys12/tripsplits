import React, { useState, useEffect, useMemo } from 'react';
import {
  Expense,
  ExpenseCategory,
  ExpenseSplit,
  SplitMethod,
  TripParticipant,
} from '../types';
import {
  calculateCustomSplit,
  calculateEqualSplit,
  calculatePercentageSplit,
  calculateShareSplit,
  formatINR,
  paiseToRupees,
  rupeesToPaise,
} from '../lib/calculations';
import {
  Car,
  Utensils,
  Hotel,
  Bus,
  ShoppingBag,
  Sparkles,
  Ticket,
  HelpCircle,
  X,
  AlertCircle,
  Check,
} from 'lucide-react';

interface ExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: {
    title: string;
    amountPaise: number;
    category: ExpenseCategory;
    paidByParticipantId: string;
    date: string;
    description?: string;
    splitMethod: SplitMethod;
    splits: Omit<ExpenseSplit, 'id' | 'expenseId'>[];
  }) => Promise<void>;
  participants: TripParticipant[];
  editingExpense?: Expense | null;
  currentUserId?: string;
}

const CATEGORIES: { id: ExpenseCategory; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'fuel', label: 'Fuel / Petrol', icon: Car },
  { id: 'food', label: 'Food & Drinks', icon: Utensils },
  { id: 'accommodation', label: 'Hotel & Stay', icon: Hotel },
  { id: 'transport', label: 'Transport', icon: Bus },
  { id: 'shopping', label: 'Shopping', icon: ShoppingBag },
  { id: 'activities', label: 'Activities', icon: Sparkles },
  { id: 'parking', label: 'Parking & Tolls', icon: Ticket },
  { id: 'other', label: 'Other', icon: HelpCircle },
];

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  isOpen,
  onClose,
  onSave,
  participants,
  editingExpense,
  currentUserId,
}) => {
  // Primary Form State
  const [title, setTitle] = useState('');
  const [amountRupees, setAmountRupees] = useState<string>('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [paidByParticipantId, setPaidByParticipantId] = useState('');
  const [date, setDate] = useState('');
  const [description, setDescription] = useState('');
  const [splitMethod, setSplitMethod] = useState<SplitMethod>('equal');

  // Participants involved in split
  const [selectedParticipantIds, setSelectedParticipantIds] = useState<string[]>([]);

  // Split-specific values
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});
  const [percentages, setPercentages] = useState<Record<string, string>>({});
  const [shares, setShares] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize form
  useEffect(() => {
    if (!isOpen) return;

    if (editingExpense) {
      setTitle(editingExpense.title);
      setAmountRupees(paiseToRupees(editingExpense.amountPaise).toString());
      setCategory(editingExpense.category);
      setPaidByParticipantId(editingExpense.paidByParticipantId);
      setDate(editingExpense.date.split('T')[0] || new Date().toISOString().split('T')[0]);
      setDescription(editingExpense.description || '');
      setSplitMethod(editingExpense.splitMethod);

      const involved = editingExpense.splits.map((s) => s.participantId);
      setSelectedParticipantIds(involved);

      if (editingExpense.splitMethod === 'custom') {
        const cMap: Record<string, string> = {};
        editingExpense.splits.forEach((s) => {
          cMap[s.participantId] = paiseToRupees(s.sharePaise).toString();
        });
        setCustomAmounts(cMap);
      } else if (editingExpense.splitMethod === 'percentage') {
        const pMap: Record<string, string> = {};
        editingExpense.splits.forEach((s) => {
          pMap[s.participantId] = (s.splitValue ?? 0).toString();
        });
        setPercentages(pMap);
      } else if (editingExpense.splitMethod === 'shares') {
        const sMap: Record<string, string> = {};
        editingExpense.splits.forEach((s) => {
          sMap[s.participantId] = (s.splitValue ?? 1).toString();
        });
        setShares(sMap);
      }
    } else {
      // Default new expense
      setTitle('');
      setAmountRupees('');
      setCategory('food');
      setDate(new Date().toISOString().split('T')[0]);
      setDescription('');
      setSplitMethod('equal');

      // Default payer: current user's participant or first participant
      const userParticipant = participants.find((p) => p.userId === currentUserId);
      setPaidByParticipantId(userParticipant ? userParticipant.id : participants[0]?.id || '');

      // Default all participants selected
      const allIds = participants.map((p) => p.id);
      setSelectedParticipantIds(allIds);

      // Initialize default splits
      setCustomAmounts({});
      setPercentages({});
      const initialShares: Record<string, string> = {};
      allIds.forEach((id) => (initialShares[id] = '1'));
      setShares(initialShares);
    }
    setError(null);
  }, [isOpen, editingExpense, participants, currentUserId]);

  const totalPaise = useMemo(() => {
    const val = parseFloat(amountRupees);
    return isNaN(val) || val <= 0 ? 0 : rupeesToPaise(val);
  }, [amountRupees]);

  // Compute calculated splits & validation status dynamically
  const splitComputation = useMemo(() => {
    if (totalPaise <= 0 || selectedParticipantIds.length === 0) {
      return { splits: [], isValid: false, errorMessage: 'Enter an expense amount' };
    }

    if (splitMethod === 'equal') {
      const splits = calculateEqualSplit(totalPaise, selectedParticipantIds);
      return { splits, isValid: true, errorMessage: null };
    }

    if (splitMethod === 'custom') {
      const customItems = selectedParticipantIds.map((id) => {
        const val = parseFloat(customAmounts[id] || '0');
        return {
          participantId: id,
          sharePaise: isNaN(val) ? 0 : rupeesToPaise(val),
        };
      });
      const res = calculateCustomSplit(totalPaise, customItems);
      const diffRupees = paiseToRupees(res.differencePaise);
      const errorMessage = res.isValid
        ? null
        : diffRupees > 0
        ? `₹${Math.abs(diffRupees).toFixed(2)} remaining to assign`
        : `₹${Math.abs(diffRupees).toFixed(2)} over assigned limit`;

      return {
        splits: res.splits.map((s) => ({ ...s, splitValue: paiseToRupees(s.sharePaise) })),
        isValid: res.isValid,
        errorMessage,
      };
    }

    if (splitMethod === 'percentage') {
      const pctItems = selectedParticipantIds.map((id) => {
        const val = parseFloat(percentages[id] || '0');
        return {
          participantId: id,
          percentage: isNaN(val) ? 0 : val,
        };
      });
      const res = calculatePercentageSplit(totalPaise, pctItems);
      const diff = 100 - res.totalPercentage;
      const errorMessage = res.isValid
        ? null
        : `${res.totalPercentage.toFixed(1)}% assigned (${diff > 0 ? `${diff.toFixed(1)}% remaining` : `${Math.abs(diff).toFixed(1)}% over 100%`})`;

      return {
        splits: res.splits,
        isValid: res.isValid,
        errorMessage,
      };
    }

    if (splitMethod === 'shares') {
      const shareItems = selectedParticipantIds.map((id) => {
        const val = parseFloat(shares[id] || '1');
        return {
          participantId: id,
          shares: isNaN(val) || val < 0 ? 0 : val,
        };
      });
      const res = calculateShareSplit(totalPaise, shareItems);
      return {
        splits: res.splits,
        isValid: res.isValid,
        errorMessage: res.isValid ? null : 'At least one participant must have positive shares',
      };
    }

    return { splits: [], isValid: false, errorMessage: 'Invalid method' };
  }, [totalPaise, selectedParticipantIds, splitMethod, customAmounts, percentages, shares]);

  if (!isOpen) return null;

  const toggleParticipant = (id: string) => {
    if (selectedParticipantIds.includes(id)) {
      if (selectedParticipantIds.length === 1) return; // Prevent 0 participants
      setSelectedParticipantIds(selectedParticipantIds.filter((p) => p !== id));
    } else {
      setSelectedParticipantIds([...selectedParticipantIds, id]);
    }
  };

  const selectAllParticipants = () => {
    setSelectedParticipantIds(participants.map((p) => p.id));
  };

  const handleCustomAmountChange = (id: string, val: string) => {
    setCustomAmounts((prev) => ({ ...prev, [id]: val }));
  };

  const handlePercentageChange = (id: string, val: string) => {
    setPercentages((prev) => ({ ...prev, [id]: val }));
  };

  const handleShareChange = (id: string, val: string) => {
    setShares((prev) => ({ ...prev, [id]: val }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Please provide an expense title');
      return;
    }

    if (totalPaise <= 0) {
      setError('Please enter a valid expense amount in INR');
      return;
    }

    if (!paidByParticipantId) {
      setError('Please select who paid for this expense');
      return;
    }

    if (selectedParticipantIds.length === 0) {
      setError('At least one participant must share this expense');
      return;
    }

    if (!splitComputation.isValid) {
      setError(splitComputation.errorMessage || 'Invalid split distribution');
      return;
    }

    setLoading(true);

    try {
      await onSave({
        title: title.trim(),
        amountPaise: totalPaise,
        category,
        paidByParticipantId,
        date: new Date(date).toISOString(),
        description: description.trim() || undefined,
        splitMethod,
        splits: splitComputation.splits.map((s) => ({
          participantId: s.participantId,
          sharePaise: s.sharePaise,
          splitValue: 'splitValue' in s ? (s.splitValue as number) : undefined,
        })),
      });
      onClose();
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError('Failed to save expense');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {editingExpense ? 'Edit Expense' : 'Add New Expense'}
            </h2>
            <p className="text-xs text-slate-500">
              Enter amount and split amongst trip members
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mx-5 mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Amount and Title */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Amount (INR) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-base font-bold text-slate-400">
                  ₹
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                  placeholder="5000"
                  className="w-full pl-8 pr-3 py-2 text-base font-semibold font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Expense Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Petrol, Hotel stay, Dinner"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-colors"
              />
            </div>
          </div>

          {/* Category Chips */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Category
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const isSelected = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border text-left transition-all ${
                      isSelected
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Paid By & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Paid By <span className="text-rose-500">*</span>
              </label>
              <select
                value={paidByParticipantId}
                onChange={(e) => setPaidByParticipantId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-colors"
              >
                {participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.isCreator ? '(Organizer)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-colors"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description (Optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Highway refill at Shell bunk"
              className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-colors"
            />
          </div>

          {/* Split Method Tabs */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider">
                Split Method
              </label>
              <button
                type="button"
                onClick={selectAllParticipants}
                className="text-[11px] text-slate-500 hover:text-slate-900 hover:underline"
              >
                Select all members
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg text-xs font-medium">
              <button
                type="button"
                onClick={() => setSplitMethod('equal')}
                className={`py-1.5 px-2 rounded-md transition-all ${
                  splitMethod === 'equal'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Equal
              </button>
              <button
                type="button"
                onClick={() => setSplitMethod('custom')}
                className={`py-1.5 px-2 rounded-md transition-all ${
                  splitMethod === 'custom'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Custom ₹
              </button>
              <button
                type="button"
                onClick={() => setSplitMethod('percentage')}
                className={`py-1.5 px-2 rounded-md transition-all ${
                  splitMethod === 'percentage'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Percentage %
              </button>
              <button
                type="button"
                onClick={() => setSplitMethod('shares')}
                className={`py-1.5 px-2 rounded-md transition-all ${
                  splitMethod === 'shares'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Shares
              </button>
            </div>
          </div>

          {/* Splitting Participants List with Dynamic Inputs */}
          <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200/80 space-y-2">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center justify-between">
              <span>Included Members ({selectedParticipantIds.length})</span>
              {splitComputation.errorMessage && (
                <span className="text-rose-600 normal-case font-medium">
                  {splitComputation.errorMessage}
                </span>
              )}
            </div>

            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
              {participants.map((p) => {
                const isSelected = selectedParticipantIds.includes(p.id);
                const assignedSplit = splitComputation.splits.find((s) => s.participantId === p.id);

                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-3 p-2 rounded-lg border transition-all ${
                      isSelected
                        ? 'bg-white border-slate-200 shadow-2xs'
                        : 'bg-slate-50/50 border-transparent opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleParticipant(p.id)}
                        className={`w-4 h-4 rounded-sm flex items-center justify-center border transition-colors ${
                          isSelected
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </button>
                      <span className="text-xs font-medium text-slate-800 truncate">
                        {p.name}
                      </span>
                    </div>

                    {/* Method-specific input controls */}
                    {isSelected && (
                      <div className="flex items-center gap-2 shrink-0">
                        {splitMethod === 'custom' && (
                          <div className="relative">
                            <span className="absolute left-2 top-1.5 text-xs text-slate-400">
                              ₹
                            </span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={customAmounts[p.id] || ''}
                              onChange={(e) => handleCustomAmountChange(p.id, e.target.value)}
                              placeholder="0"
                              className="w-24 pl-5 pr-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                        )}

                        {splitMethod === 'percentage' && (
                          <div className="relative">
                            <input
                              type="number"
                              step="1"
                              min="0"
                              max="100"
                              value={percentages[p.id] || ''}
                              onChange={(e) => handlePercentageChange(p.id, e.target.value)}
                              placeholder="0"
                              className="w-16 pr-5 pl-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                            <span className="absolute right-2 top-1.5 text-xs text-slate-400">
                              %
                            </span>
                          </div>
                        )}

                        {splitMethod === 'shares' && (
                          <div className="flex items-center gap-1 text-xs text-slate-500">
                            <input
                              type="number"
                              step="1"
                              min="1"
                              value={shares[p.id] || '1'}
                              onChange={(e) => handleShareChange(p.id, e.target.value)}
                              className="w-14 px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                            />
                            <span>sh.</span>
                          </div>
                        )}

                        {/* Calculated Live Share display */}
                        <div className="w-20 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                          {assignedSplit ? formatINR(assignedSplit.sharePaise) : '₹0'}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="py-2 px-3 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !splitComputation.isValid}
              className="py-2 px-5 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              {loading ? 'Saving...' : editingExpense ? 'Update Expense' : 'Save Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
