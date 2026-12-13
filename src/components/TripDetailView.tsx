import React, { useState, useMemo } from 'react';
import {
  ActivityLog,
  Expense,
  ExpenseCategory,
  PackingItem,
  SettlementRecord,
  SplitMethod,
  Trip,
  TripParticipant,
  User,
} from '../types';
import {
  calculateOptimalSettlements,
  calculateParticipantBalances,
  formatINR,
  paiseToRupees,
} from '../lib/calculations';
import { exportTripToCsv, exportTripToPdf } from '../lib/export';
import { BudgetTrackerCard } from './BudgetTrackerCard';
import { UpiPaymentModal } from './UpiPaymentModal';
import { PackingListTab } from './PackingListTab';
import { FoodBillScannerModal } from './FoodBillScannerModal';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  MapPin,
  MoreVertical,
  Package,
  Pencil,
  Plus,
  QrCode,
  Search,
  Share2,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  Car,
  Utensils,
  Hotel,
  Bus,
  ShoppingBag,
  Sparkles,
  Ticket,
  HelpCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

interface TripDetailViewProps {
  trip: Trip;
  participants: TripParticipant[];
  expenses: Expense[];
  settlements: SettlementRecord[];
  activityLogs: ActivityLog[];
  packingItems: PackingItem[];
  currentUser: User | null;
  onBack: () => void;
  onAddExpense: () => void;
  onEditExpense: (expense: Expense) => void;
  onDeleteExpense: (expenseId: string) => Promise<void>;
  onAddParticipant: (name: string, email?: string) => Promise<void>;
  onRemoveParticipant: (participantId: string) => Promise<void>;
  onRecordSettlement: (
    fromParticipantId: string,
    toParticipantId: string,
    amountPaise: number,
    note?: string
  ) => Promise<void>;
  onDeleteSettlement: (settlementId: string) => Promise<void>;
  onUpdateTripStatus: (status: 'upcoming' | 'ongoing' | 'completed') => Promise<void>;
  onUpdateBudget: (budgetPaise: number) => Promise<void>;
  onDeleteTrip: () => Promise<void>;
  onTogglePackingItem: (itemId: string) => Promise<void>;
  onAddPackingItem: (
    title: string,
    category: PackingItem['category'],
    assignedToParticipantId?: string
  ) => Promise<void>;
  onDeletePackingItem: (itemId: string) => Promise<void>;
  onAddPackingPresets: (presetType: 'roadtrip' | 'beach' | 'essentials') => Promise<void>;
  onUpdateRecipientUpi: (participantId: string, upiId: string) => Promise<void>;
  onSaveExpense: (data: {
    title: string;
    amountPaise: number;
    category: 'food';
    paidByParticipantId: string;
    date: string;
    description?: string;
    splitMethod: 'custom';
    splits: { participantId: string; sharePaise: number }[];
  }) => Promise<void>;
}

type TabType = 'overview' | 'expenses' | 'settlement' | 'packing' | 'analytics' | 'participants';

const CATEGORY_ICONS: Record<ExpenseCategory, React.FC<{ className?: string }>> = {
  fuel: Car,
  food: Utensils,
  accommodation: Hotel,
  transport: Bus,
  shopping: ShoppingBag,
  activities: Sparkles,
  parking: Ticket,
  other: HelpCircle,
};

const CHART_COLORS = [
  '#0f172a',
  '#2563eb',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#db2777',
  '#0891b2',
  '#475569',
];

export const TripDetailView: React.FC<TripDetailViewProps> = ({
  trip,
  participants,
  expenses,
  settlements,
  activityLogs,
  packingItems,
  currentUser,
  onBack,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
  onAddParticipant,
  onRemoveParticipant,
  onRecordSettlement,
  onDeleteSettlement,
  onUpdateTripStatus,
  onUpdateBudget,
  onDeleteTrip,
  onTogglePackingItem,
  onAddPackingItem,
  onDeletePackingItem,
  onAddPackingPresets,
  onUpdateRecipientUpi,
  onSaveExpense,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [isFoodBillModalOpen, setIsFoodBillModalOpen] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [newParticipantName, setNewParticipantName] = useState('');
  const [newParticipantEmail, setNewParticipantEmail] = useState('');
  const [addingParticipant, setAddingParticipant] = useState(false);
  const [participantError, setParticipantError] = useState<string | null>(null);

  // UPI Payment Modal State
  const [upiModalData, setUpiModalData] = useState<{
    fromParticipantId: string;
    fromName: string;
    toName: string;
    toParticipantId: string;
    amountPaise: number;
    existingUpiId?: string | null;
  } | null>(null);

  // Expense Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedPayer, setSelectedPayer] = useState<string>('all');
  const [selectedSplitMethod, setSelectedSplitMethod] = useState<string>('all');
  const [expandedExpenseId, setExpandedExpenseId] = useState<string | null>(null);

  // Manual Settlement Form State
  const [customSettleFrom, setCustomSettleFrom] = useState('');
  const [customSettleTo, setCustomSettleTo] = useState('');
  const [customSettleRupees, setCustomSettleRupees] = useState('');
  const [customSettleNote, setCustomSettleNote] = useState('');
  const [settling, setSettling] = useState(false);

  // Financial Balances Calculation
  const { financials, totalTripExpenditurePaise, totalSettledPaise } = useMemo(() => {
    return calculateParticipantBalances(participants, expenses, settlements);
  }, [participants, expenses, settlements]);

  const suggestedSettlements = useMemo(() => {
    return calculateOptimalSettlements(financials);
  }, [financials]);

  const participantMap = useMemo(() => {
    return new Map(participants.map((p) => [p.id, p]));
  }, [participants]);

  // Current user's participant profile
  const currentUserParticipant = useMemo(() => {
    if (!currentUser) return null;
    return participants.find((p) => p.userId === currentUser.id) || null;
  }, [participants, currentUser]);

  const currentUserFinancials = useMemo(() => {
    if (!currentUserParticipant) return null;
    return financials.find((f) => f.participantId === currentUserParticipant.id) || null;
  }, [currentUserParticipant, financials]);

  // Filtered Expenses
  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((e) => {
        if (selectedCategory !== 'all' && e.category !== selectedCategory) return false;
        if (selectedPayer !== 'all' && e.paidByParticipantId !== selectedPayer) return false;
        if (selectedSplitMethod !== 'all' && e.splitMethod !== selectedSplitMethod) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchTitle = e.title.toLowerCase().includes(q);
          const matchDesc = e.description?.toLowerCase().includes(q);
          const payerName = participantMap.get(e.paidByParticipantId)?.name.toLowerCase() || '';
          if (!matchTitle && !matchDesc && !payerName.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [expenses, selectedCategory, selectedPayer, selectedSplitMethod, searchQuery, participantMap]);

  // Chart Data: Category Breakdown
  const categoryChartData = useMemo(() => {
    const map = new Map<string, number>();
    expenses.forEach((e) => {
      const current = map.get(e.category) || 0;
      map.set(e.category, current + e.amountPaise);
    });
    return Array.from(map.entries()).map(([name, paise]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      value: paiseToRupees(paise),
    }));
  }, [expenses]);

  // Chart Data: Paid vs Share
  const balanceChartData = useMemo(() => {
    return financials.map((f) => ({
      name: f.name,
      Paid: paiseToRupees(f.paidPaise),
      Share: paiseToRupees(f.sharePaise),
    }));
  }, [financials]);

  const handleCopyInviteLink = () => {
    const inviteUrl = `${window.location.origin}?invite=${trip.invitationToken}`;
    navigator.clipboard.writeText(inviteUrl);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2500);
  };

  const handleAddParticipantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newParticipantName.trim()) return;
    setParticipantError(null);
    setAddingParticipant(true);
    try {
      await onAddParticipant(newParticipantName.trim(), newParticipantEmail.trim() || undefined);
      setNewParticipantName('');
      setNewParticipantEmail('');
    } catch (err: unknown) {
      if (err instanceof Error) setParticipantError(err.message);
    } finally {
      setAddingParticipant(false);
    }
  };

  const handleQuickSettle = async (s: {
    fromParticipantId: string;
    toParticipantId: string;
    amountPaise: number;
    fromName: string;
    toName: string;
  }) => {
    if (
      !confirm(
        `Record payment of ${formatINR(s.amountPaise)} from ${s.fromName} to ${s.toName}?`
      )
    ) {
      return;
    }
    await onRecordSettlement(
      s.fromParticipantId,
      s.toParticipantId,
      s.amountPaise,
      `Settled via recommended transfer`
    );
  };

  const handleCustomSettleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(customSettleRupees);
    if (!customSettleFrom || !customSettleTo || isNaN(val) || val <= 0) return;
    if (customSettleFrom === customSettleTo) {
      alert('Payer and recipient cannot be the same person');
      return;
    }
    setSettling(true);
    try {
      await onRecordSettlement(
        customSettleFrom,
        customSettleTo,
        Math.round(val * 100),
        customSettleNote.trim() || undefined
      );
      setCustomSettleRupees('');
      setCustomSettleNote('');
    } finally {
      setSettling(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Breadcrumb & Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Trips</span>
        </button>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleCopyInviteLink}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs"
          >
            {copiedInvite ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-700 font-semibold">Link Copied!</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 text-slate-500" />
                <span>Invite Friends</span>
              </>
            )}
          </button>

          <button
            onClick={() => exportTripToCsv(trip, participants, expenses, settlements)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
            <span>CSV</span>
          </button>

          <button
            onClick={() => exportTripToPdf(trip, participants, expenses, settlements)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors shadow-2xs cursor-pointer"
            title="Download clean printable PDF report of expenses and settlement table"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Download Report</span>
          </button>

          <button
            onClick={() => setIsFoodBillModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-950 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/90 rounded-lg transition-colors shadow-2xs cursor-pointer whitespace-nowrap"
            title="Upload restaurant food bill to assign dishes and split who owes whom"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            <span>Scan Food Bill</span>
          </button>

          <button
            onClick={onAddExpense}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors shadow-sm cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {/* Trip Header Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-2xs bg-white">
        <div className="h-44 sm:h-52 w-full relative">
          {trip.coverImage ? (
            <img
              src={trip.coverImage}
              alt={trip.title}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-tr from-slate-900 to-slate-800" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />

          {/* Banner Details */}
          <div className="absolute bottom-4 left-4 right-4 text-white flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/20 backdrop-blur-md text-emerald-300">
                  {trip.status}
                </span>
                <span className="text-white/60 text-xs">·</span>
                <span className="text-xs text-white/80">{trip.currency}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white leading-tight">
                {trip.title}
              </h1>
              <div className="flex items-center gap-3 text-xs text-white/80 mt-1">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-white/60" />
                  {trip.destination}
                </span>
                {trip.startDate && (
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-white/60" />
                    {new Date(trip.startDate).toLocaleDateString()}
                    {trip.endDate ? ` — ${new Date(trip.endDate).toLocaleDateString()}` : ''}
                  </span>
                )}
              </div>
            </div>

            {/* Status Switcher & Options */}
            <div className="flex items-center gap-2">
              <select
                value={trip.status}
                onChange={(e) =>
                  onUpdateTripStatus(e.target.value as 'upcoming' | 'ongoing' | 'completed')
                }
                className="bg-black/40 backdrop-blur-md text-white text-xs px-2.5 py-1.5 rounded-lg border border-white/20 focus:outline-hidden"
              >
                <option value="upcoming" className="text-slate-900">
                  Status: Upcoming
                </option>
                <option value="ongoing" className="text-slate-900">
                  Status: Ongoing
                </option>
                <option value="completed" className="text-slate-900">
                  Status: Completed
                </option>
              </select>

              {trip.createdBy === currentUser?.id && (
                <button
                  onClick={async () => {
                    if (confirm(`Are you sure you want to delete "${trip.title}"?`)) {
                      await onDeleteTrip();
                    }
                  }}
                  title="Delete Trip"
                  className="p-1.5 bg-black/40 hover:bg-rose-900/60 text-white/80 hover:text-white rounded-lg border border-white/20 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="px-4 border-t border-slate-100 flex items-center gap-1 overflow-x-auto bg-white">
          <button
            onClick={() => setActiveTab('overview')}
            className={`py-3 px-3 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'overview'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Overview & Balances
          </button>
          <button
            onClick={() => setActiveTab('expenses')}
            className={`py-3 px-3 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
              activeTab === 'expenses'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>Expenses</span>
            <span className="font-mono text-[10px] bg-slate-100 px-1.5 py-0.2 rounded-md">
              {expenses.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('settlement')}
            className={`py-3 px-3 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
              activeTab === 'settlement'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>Settle Up</span>
            {suggestedSettlements.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('packing')}
            className={`py-3 px-3 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
              activeTab === 'packing'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>Packing & Gear</span>
            <span className="font-mono text-[10px] bg-slate-100 px-1.5 py-0.2 rounded-md">
              {packingItems.filter((i) => !i.isPacked).length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('analytics')}
            className={`py-3 px-3 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'analytics'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Charts & Analytics
          </button>
          <button
            onClick={() => setActiveTab('participants')}
            className={`py-3 px-3 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
              activeTab === 'participants'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>Participants</span>
            <span className="font-mono text-[10px] bg-slate-100 px-1.5 py-0.2 rounded-md">
              {participants.length}
            </span>
          </button>
        </div>
      </div>

      {/* ---------------- TAB 1: OVERVIEW & BALANCES ---------------- */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Trip Budget Planner & Spend Velocity */}
          <BudgetTrackerCard
            trip={trip}
            totalSpentPaise={totalTripExpenditurePaise}
            onUpdateBudget={onUpdateBudget}
          />

          {/* Key Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Total Trip Spent
              </span>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {formatINR(totalTripExpenditurePaise)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Across {expenses.length} recorded items
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Total Settled
              </span>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-600 mt-1">
                {formatINR(totalSettledPaise)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {settlements.filter((s) => s.isCompleted).length} transfers confirmed
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Your Balance ({currentUserParticipant ? currentUserParticipant.name : 'Guest'})
              </span>
              <div
                className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                  (currentUserFinancials?.netBalancePaise || 0) > 50
                    ? 'text-emerald-600'
                    : (currentUserFinancials?.netBalancePaise || 0) < -50
                    ? 'text-rose-600'
                    : 'text-slate-800'
                }`}
              >
                {currentUserFinancials
                  ? formatINR(currentUserFinancials.netBalancePaise, true)
                  : '₹0'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {currentUserFinancials?.status === 'receives' && 'You should receive this amount'}
                {currentUserFinancials?.status === 'owes' && 'You owe this amount to the group'}
                {currentUserFinancials?.status === 'settled' && 'All your expenses are settled'}
              </div>
            </div>
          </div>

          {/* Quick Settlement Recommendations Banner */}
          {suggestedSettlements.length > 0 && (
            <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900">
                    Recommended Settle-Up Transfers ({suggestedSettlements.length})
                  </h3>
                </div>
                <button
                  onClick={() => setActiveTab('settlement')}
                  className="text-xs font-semibold text-amber-900 hover:underline"
                >
                  View Settlement Hub →
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {suggestedSettlements.map((s, idx) => (
                  <div
                    key={idx}
                    className="bg-white p-3 rounded-lg border border-amber-200/60 shadow-2xs flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-medium text-slate-800">
                        <strong>{s.fromName}</strong> pays <strong>{s.toName}</strong>
                      </div>
                      <div className="text-amber-800 font-mono font-bold tabular-nums mt-0.5">
                        {formatINR(s.amountPaise)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          const toPart = participantMap.get(s.toParticipantId);
                          setUpiModalData({
                            fromParticipantId: s.fromParticipantId,
                            fromName: s.fromName,
                            toParticipantId: s.toParticipantId,
                            toName: s.toName,
                            amountPaise: s.amountPaise,
                            existingUpiId: toPart?.upiId,
                          });
                        }}
                        className="py-1 px-2 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold rounded-md transition-colors flex items-center gap-1 shadow-2xs"
                        title="Scan UPI QR or Open UPI App"
                      >
                        <QrCode className="w-3 h-3" />
                        <span>Pay UPI</span>
                      </button>
                      <button
                        onClick={() => handleQuickSettle(s)}
                        className="py-1 px-2.5 bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shadow-2xs"
                      >
                        Record Paid
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Outstanding Balances Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Participant Financial Ledger ({financials.length})
              </h2>
              <span className="text-xs text-slate-500">
                Formula: Net Balance = Total Paid - Total Share
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {financials.map((f) => {
                const isPositive = f.netBalancePaise > 50;
                const isNegative = f.netBalancePaise < -50;

                return (
                  <div
                    key={f.participantId}
                    className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-700 text-xs shrink-0">
                          {f.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-slate-900 truncate">{f.name}</h4>
                          <span className="text-[11px] text-slate-400">
                            {f.userId ? 'Registered User' : 'Participant'}
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <div
                          className={`text-sm font-bold font-mono tabular-nums ${
                            isPositive
                              ? 'text-emerald-600'
                              : isNegative
                              ? 'text-rose-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {formatINR(f.netBalancePaise, true)}
                        </div>
                        <div className="text-[10px] uppercase font-semibold text-slate-400">
                          {isPositive ? 'Gets back' : isNegative ? 'Owes' : 'Settled'}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-slate-400 text-[11px]">Actually Paid:</span>
                        <div className="font-mono font-semibold text-slate-800 tabular-nums">
                          {formatINR(f.paidPaise)}
                        </div>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[11px]">Fair Share:</span>
                        <div className="font-mono font-semibold text-slate-800 tabular-nums">
                          {formatINR(f.sharePaise)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Activity Mini-Feed */}
          <div className="space-y-3 pt-2">
            <h2 className="text-base font-bold text-slate-900">Trip Activity Log</h2>
            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden shadow-2xs">
              {activityLogs.slice(0, 5).map((log) => (
                <div key={log.id} className="p-3 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{log.userName}</span>
                    <span className="text-slate-600">{log.description}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {new Date(log.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ---------------- TAB 2: EXPENSES HISTORY ---------------- */}
      {activeTab === 'expenses' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search expense title, payer or notes..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900 focus:bg-white transition-colors"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                >
                  <option value="all">All Categories</option>
                  <option value="fuel">Fuel / Petrol</option>
                  <option value="food">Food & Drinks</option>
                  <option value="accommodation">Accommodation</option>
                  <option value="transport">Transport</option>
                  <option value="shopping">Shopping</option>
                  <option value="activities">Activities</option>
                  <option value="parking">Parking & Tolls</option>
                  <option value="other">Other</option>
                </select>

                <select
                  value={selectedPayer}
                  onChange={(e) => setSelectedPayer(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                >
                  <option value="all">All Payers</option>
                  {participants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedSplitMethod}
                  onChange={(e) => setSelectedSplitMethod(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                >
                  <option value="all">All Split Methods</option>
                  <option value="equal">Equal</option>
                  <option value="custom">Custom ₹</option>
                  <option value="percentage">Percentage %</option>
                  <option value="shares">Shares</option>
                </select>
              </div>
            </div>
          </div>

          {/* Expenses List */}
          {filteredExpenses.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
              <p className="text-xs text-slate-500">No expenses matched your search or filters.</p>
              <button
                onClick={onAddExpense}
                className="text-xs font-semibold text-slate-900 hover:underline"
              >
                + Add an expense now
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 shadow-2xs overflow-hidden">
              {filteredExpenses.map((expense) => {
                const Icon = CATEGORY_ICONS[expense.category] || HelpCircle;
                const payer = participantMap.get(expense.paidByParticipantId);
                const isExpanded = expandedExpenseId === expense.id;

                return (
                  <div key={expense.id} className="p-4 hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-center justify-between gap-4">
                      {/* Left: Icon & Title */}
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-900 truncate">
                              {expense.title}
                            </h3>
                            <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-sm uppercase tracking-wide">
                              {expense.splitMethod} split
                            </span>
                          </div>

                          <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                            <span>
                              Paid by <strong>{payer?.name || 'Unknown'}</strong>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{new Date(expense.date).toLocaleDateString()}</span>
                            {expense.description && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="italic truncate max-w-[200px]">
                                  {expense.description}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Amount & Actions */}
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                            {formatINR(expense.amountPaise)}
                          </div>
                          <button
                            onClick={() =>
                              setExpandedExpenseId(isExpanded ? null : expense.id)
                            }
                            className="text-[11px] text-slate-500 hover:text-slate-900 hover:underline"
                          >
                            {isExpanded ? 'Hide split' : `Split between ${expense.splits.length}`}
                          </button>
                        </div>

                        <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
                          <button
                            onClick={() => onEditExpense(expense)}
                            title="Edit Expense"
                            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={async () => {
                              if (confirm(`Delete expense "${expense.title}"?`)) {
                                await onDeleteExpense(expense.id);
                              }
                            }}
                            title="Delete Expense"
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-slate-100 rounded-md transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Expandable Split Details Drawer */}
                    {isExpanded && (
                      <div className="mt-3 pt-3 border-t border-slate-100 bg-slate-50 p-3 rounded-lg text-xs space-y-1.5">
                        <div className="font-semibold text-slate-700 text-[11px] uppercase tracking-wider mb-1">
                          Split Breakdown ({expense.splitMethod})
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                          {expense.splits.map((s) => {
                            const beneficiary = participantMap.get(s.participantId);
                            return (
                              <div
                                key={s.id}
                                className="bg-white p-2 rounded-md border border-slate-200 flex items-center justify-between"
                              >
                                <span className="font-medium text-slate-800 truncate mr-2">
                                  {beneficiary?.name || 'Unknown'}
                                </span>
                                <span className="font-mono font-bold tabular-nums text-slate-900">
                                  {formatINR(s.sharePaise)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ---------------- TAB 3: SETTLEMENT HUB ---------------- */}
      {activeTab === 'settlement' && (
        <div className="space-y-6">
          {/* Automated Settlement Matrix */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Automatic Debt Minimization Matrix
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Calculates the mathematically minimum number of transactions needed so everyone is completely settled.
                </p>
              </div>
              <button
                onClick={() => exportTripToPdf(trip, participants, expenses, settlements)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors shadow-2xs whitespace-nowrap self-start sm:self-auto cursor-pointer"
                title="Download clean printable PDF report of expenses and settlement table"
              >
                <Download className="w-3.5 h-3.5 text-slate-600" />
                <span>Download Report</span>
              </button>
            </div>

            {suggestedSettlements.length === 0 ? (
              <div className="py-6 text-center text-xs text-emerald-700 bg-emerald-50 rounded-lg border border-emerald-200">
                🎉 All trip participants are fully settled! No outstanding payments required.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[11px]">
                    <tr>
                      <th className="py-2.5 px-4">Debtor (Paying)</th>
                      <th className="py-2.5 px-4">Creditor (Receiving)</th>
                      <th className="py-2.5 px-4">Amount</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {suggestedSettlements.map((s, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-3 px-4 font-semibold text-slate-900">{s.fromName}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{s.toName}</td>
                        <td className="py-3 px-4 font-bold font-mono tabular-nums text-slate-900">
                          {formatINR(s.amountPaise)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                const toPart = participantMap.get(s.toParticipantId);
                                setUpiModalData({
                                  fromParticipantId: s.fromParticipantId,
                                  fromName: s.fromName,
                                  toParticipantId: s.toParticipantId,
                                  toName: s.toName,
                                  amountPaise: s.amountPaise,
                                  existingUpiId: toPart?.upiId,
                                });
                              }}
                              className="py-1 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-md transition-colors flex items-center gap-1 shadow-2xs"
                              title="Pay using UPI QR or Mobile App"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>Pay UPI</span>
                            </button>
                            <button
                              onClick={() => handleQuickSettle(s)}
                              className="py-1 px-3 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-md transition-colors shadow-2xs"
                            >
                              Mark Done
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Record Manual Settlement Form */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Record a Direct Settlement</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Record a UPI, cash, or card transfer between two participants to adjust balances.
              </p>
            </div>

            <form onSubmit={handleCustomSettleSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Paid By (Sender)</label>
                <select
                  required
                  value={customSettleFrom}
                  onChange={(e) => setCustomSettleFrom(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden"
                >
                  <option value="">Select payer</option>
                  {participants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Received By</label>
                <select
                  required
                  value={customSettleTo}
                  onChange={(e) => setCustomSettleTo(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden"
                >
                  <option value="">Select recipient</option>
                  {participants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Amount (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={customSettleRupees}
                  onChange={(e) => setCustomSettleRupees(e.target.value)}
                  placeholder="₹1500"
                  className="w-full px-2.5 py-1.5 font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={settling}
                  className="w-full py-2 px-4 bg-slate-900 text-white font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
                >
                  {settling ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>

          {/* Completed Settlement History */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Recorded Settlement Transactions</h3>
            {settlements.length === 0 ? (
              <p className="text-xs text-slate-500">No settlement transfers recorded yet.</p>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 shadow-2xs overflow-hidden">
                {settlements.map((s) => {
                  const fromP = participantMap.get(s.fromParticipantId);
                  const toP = participantMap.get(s.toParticipantId);
                  return (
                    <div key={s.id} className="p-3.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">
                          {fromP?.name || 'Unknown'} paid {toP?.name || 'Unknown'}
                        </div>
                        {s.note && <div className="text-[11px] text-slate-400 mt-0.5">{s.note}</div>}
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-emerald-600 tabular-nums">
                          {formatINR(s.amountPaise)}
                        </span>
                        <button
                          onClick={async () => {
                            if (confirm('Delete this settlement record?')) {
                              await onDeleteSettlement(s.id);
                            }
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- TAB 4: CHARTS & ANALYTICS ---------------- */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Category Pie Chart */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900 mb-1">Spending by Category</h3>
              <p className="text-xs text-slate-500 mb-4">Breakdown across travel categories</p>

              {categoryChartData.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                  No expense data to display
                </div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryChartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={80}
                        label={(entry) => `${entry.name} (₹${entry.value})`}
                      >
                        {categoryChartData.map((_, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={CHART_COLORS[index % CHART_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: any) => [`₹${Number(value || 0).toFixed(2)}`, 'Spent']} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Paid vs Share Bar Chart */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900 mb-1">
                Participant Contribution vs Fair Share
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Comparison of what each member paid vs what they owe
              </p>

              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={balanceChartData} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(val) => `₹${val}`} />
                    <Tooltip formatter={(value: any) => [`₹${Number(value || 0).toFixed(2)}`]} />
                    <Legend />
                    <Bar dataKey="Paid" fill="#0f172a" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Share" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- TAB 5: PARTICIPANTS & INVITES ---------------- */}
      {activeTab === 'participants' && (
        <div className="space-y-6">
          {/* Invite Link Card */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Shareable Invitation Link</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Send this link to your travel group. Friends can preview the trip and claim their spot or join with their account.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={`${window.location.origin}?invite=${trip.invitationToken}`}
                className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
              />
              <button
                onClick={handleCopyInviteLink}
                className="py-2 px-3.5 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-1.5 shrink-0"
              >
                {copiedInvite ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Add Participant Form */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Add Participant Directly</h3>
            {participantError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
                {participantError}
              </div>
            )}
            <form onSubmit={handleAddParticipantSubmit} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                value={newParticipantName}
                onChange={(e) => setNewParticipantName(e.target.value)}
                placeholder="Participant Name (e.g. Rohan)"
                className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900"
              />
              <input
                type="email"
                value={newParticipantEmail}
                onChange={(e) => setNewParticipantEmail(e.target.value)}
                placeholder="Email (optional)"
                className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900"
              />
              <button
                type="submit"
                disabled={addingParticipant}
                className="py-1.5 px-4 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors shrink-0"
              >
                {addingParticipant ? 'Adding...' : 'Add Member'}
              </button>
            </form>
          </div>

          {/* Members List */}
          <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 shadow-2xs overflow-hidden">
            {participants.map((p) => {
              const fin = financials.find((f) => f.participantId === p.id);
              return (
                <div key={p.id} className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-700 text-xs">
                      {p.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{p.name}</span>
                        {p.isCreator && (
                          <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-medium">
                            Organizer
                          </span>
                        )}
                        {p.userId && (
                          <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-medium">
                            Account Linked
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                        <span>Paid: {formatINR(fin?.paidPaise || 0)}</span>
                        <span>·</span>
                        <span>Share: {formatINR(fin?.sharePaise || 0)}</span>
                        {p.upiId ? (
                          <>
                            <span>·</span>
                            <span className="font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded text-[11px]">
                              UPI: {p.upiId}
                            </span>
                          </>
                        ) : (
                          <button
                            onClick={() => {
                              const upi = prompt(`Enter UPI ID / VPA for ${p.name} (e.g. name@okhdfcbank):`);
                              if (upi && upi.trim()) {
                                onUpdateRecipientUpi(p.id, upi.trim());
                              }
                            }}
                            className="text-[11px] text-indigo-600 hover:underline font-medium"
                          >
                            + Add UPI ID
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {!p.isCreator && (
                    <button
                      onClick={async () => {
                        if (
                          confirm(
                            `Remove participant "${p.name}"? Note: Participant must have zero outstanding debts or shares.`
                          )
                        ) {
                          try {
                            await onRemoveParticipant(p.id);
                          } catch (err: unknown) {
                            if (err instanceof Error) alert(err.message);
                          }
                        }
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                      title="Remove Participant"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ---------------- TAB 6: PACKING & SUPPLIES ---------------- */}
      {activeTab === 'packing' && (
        <PackingListTab
          items={packingItems}
          participants={participants}
          currentUser={currentUser}
          onToggleItem={onTogglePackingItem}
          onAddItem={onAddPackingItem}
          onDeleteItem={onDeletePackingItem}
          onAddPresets={onAddPackingPresets}
        />
      )}

      {/* UPI Payment & QR Code Modal */}
      {upiModalData && (
        <UpiPaymentModal
          isOpen={!!upiModalData}
          onClose={() => setUpiModalData(null)}
          fromName={upiModalData.fromName}
          toName={upiModalData.toName}
          toParticipantId={upiModalData.toParticipantId}
          existingUpiId={upiModalData.existingUpiId}
          amountPaise={upiModalData.amountPaise}
          tripTitle={trip.title}
          onConfirmPayment={async () => {
            await onRecordSettlement(
              upiModalData.fromParticipantId,
              upiModalData.toParticipantId,
              upiModalData.amountPaise,
              `Settled via UPI`
            );
          }}
          onUpdateRecipientUpi={onUpdateRecipientUpi}
        />
      )}

      {/* Food Bill Itemized Scanner Modal */}
      <FoodBillScannerModal
        isOpen={isFoodBillModalOpen}
        onClose={() => setIsFoodBillModalOpen(false)}
        tripId={trip.id}
        participants={participants}
        currentUserId={currentUser?.id}
        onSaveExpense={onSaveExpense}
      />
    </div>
  );
};
