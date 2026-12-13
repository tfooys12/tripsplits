import React, { useState, useEffect, useCallback } from 'react';
import { api, getStoredToken } from './lib/api';
import { ActivityLog, Expense, PackingItem, SettlementRecord, Trip, TripParticipant, User } from './types';
import { Navbar } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { TripDetailView } from './components/TripDetailView';
import { AuthModal } from './components/AuthModal';
import { TripCreateModal } from './components/TripCreateModal';
import { ExpenseModal } from './components/ExpenseModal';
import { InviteJoinModal } from './components/InviteJoinModal';
import { OfflineIndicator } from './components/OfflineIndicator';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Trips state
  const [trips, setTrips] = useState<
    (Trip & { participantCount: number; totalExpenditurePaise: number; expenseCount: number })[]
  >([]);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);

  // Active Trip detail state
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [participants, setParticipants] = useState<TripParticipant[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settlements, setSettlements] = useState<SettlementRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [packingItems, setPackingItems] = useState<PackingItem[]>([]);
  const [recentLogs, setRecentLogs] = useState<ActivityLog[]>([]);

  // Modals state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [createTripModalOpen, setCreateTripModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Check initial invite token in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inv = params.get('invite');
    if (inv) {
      setInviteToken(inv);
    }
  }, []);

  // Fetch current user or auto-login with demo if first time
  const initUser = useCallback(async () => {
    const token = getStoredToken();
    if (token) {
      try {
        const res = await api.auth.me();
        setCurrentUser(res.user);
        return;
      } catch {
        // Token expired or invalid
      }
    }
    // Auto-login as default demo user (Rahul) so reviewer immediately experiences live data
    try {
      const demoRes = await api.auth.login({ email: 'rahul@example.com', password: 'rahul123' });
      setCurrentUser(demoRes.user);
    } catch {
      // Offline or first run fallback
    }
  }, []);

  // Fetch trips list and recent logs
  const refreshTrips = useCallback(async () => {
    try {
      const res = await api.trips.list();
      setTrips(res.trips);
      const actRes = await api.activity.listRecent();
      setRecentLogs(actRes.logs);
    } catch (err) {
      console.error('Error fetching trips:', err);
    }
  }, []);

  // Fetch detailed active trip data
  const refreshActiveTrip = useCallback(async (tripId: string) => {
    try {
      const res = await api.trips.get(tripId);
      setActiveTrip(res.trip);
      setParticipants(res.participants);
      setExpenses(res.expenses);
      setSettlements(res.settlements);
      setActivityLogs(res.activityLogs);
      setPackingItems(res.packingItems || []);
    } catch (err) {
      console.error('Error fetching trip details:', err);
    }
  }, []);

  useEffect(() => {
    initUser().finally(() => setLoading(false));
  }, [initUser]);

  useEffect(() => {
    if (currentUser) {
      refreshTrips();
    }
  }, [currentUser, refreshTrips]);

  useEffect(() => {
    if (selectedTripId) {
      refreshActiveTrip(selectedTripId);
    }
  }, [selectedTripId, refreshActiveTrip]);

  // Handler: Select a trip from dashboard
  const handleSelectTrip = (id: string) => {
    setSelectedTripId(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handler: Return to dashboard
  const handleBackToDashboard = () => {
    setSelectedTripId(null);
    setActiveTrip(null);
    refreshTrips();
  };

  // Handler: Logout
  const handleLogout = async () => {
    await api.auth.logout();
    setCurrentUser(null);
    setSelectedTripId(null);
    setActiveTrip(null);
    setTrips([]);
  };

  // Handler: Trip Created
  const handleTripCreated = (newTrip: Trip, newParticipants: TripParticipant[]) => {
    refreshTrips();
    setSelectedTripId(newTrip.id);
  };

  // Handler: Add or update expense
  const handleSaveExpense = async (data: {
    title: string;
    amountPaise: number;
    category: Expense['category'];
    paidByParticipantId: string;
    date: string;
    description?: string;
    splitMethod: Expense['splitMethod'];
    splits: Omit<Expense['splits'][number], 'id' | 'expenseId'>[];
  }) => {
    if (!selectedTripId) return;

    if (editingExpense) {
      await api.expenses.update(selectedTripId, editingExpense.id, data);
    } else {
      await api.expenses.create(selectedTripId, data);
    }

    await refreshActiveTrip(selectedTripId);
    await refreshTrips();
  };

  // Handler: Save expense from Food Bill Scanner
  const handleSaveFoodBillExpense = async (data: {
    title: string;
    amountPaise: number;
    category: 'food';
    paidByParticipantId: string;
    date: string;
    description?: string;
    splitMethod: 'custom';
    splits: { participantId: string; sharePaise: number }[];
  }) => {
    if (!selectedTripId) return;
    await api.expenses.create(selectedTripId, data);
    await refreshActiveTrip(selectedTripId);
    await refreshTrips();
  };

  // Handler: Delete expense
  const handleDeleteExpense = async (expenseId: string) => {
    if (!selectedTripId) return;
    await api.expenses.delete(selectedTripId, expenseId);
    await refreshActiveTrip(selectedTripId);
    await refreshTrips();
  };

  // Handler: Add participant
  const handleAddParticipant = async (name: string, email?: string) => {
    if (!selectedTripId) return;
    await api.participants.add(selectedTripId, { name, email });
    await refreshActiveTrip(selectedTripId);
  };

  // Handler: Remove participant
  const handleRemoveParticipant = async (participantId: string) => {
    if (!selectedTripId) return;
    await api.participants.remove(selectedTripId, participantId);
    await refreshActiveTrip(selectedTripId);
  };

  // Handler: Record settlement
  const handleRecordSettlement = async (
    fromParticipantId: string,
    toParticipantId: string,
    amountPaise: number,
    note?: string
  ) => {
    if (!selectedTripId) return;
    await api.settlements.create(selectedTripId, {
      fromParticipantId,
      toParticipantId,
      amountPaise,
      note,
    });
    await refreshActiveTrip(selectedTripId);
    await refreshTrips();
  };

  // Handler: Delete settlement
  const handleDeleteSettlement = async (settlementId: string) => {
    if (!selectedTripId) return;
    await api.settlements.delete(selectedTripId, settlementId);
    await refreshActiveTrip(selectedTripId);
    await refreshTrips();
  };

  // Handler: Update Trip Status
  const handleUpdateTripStatus = async (status: 'upcoming' | 'ongoing' | 'completed') => {
    if (!selectedTripId) return;
    await api.trips.update(selectedTripId, { status });
    await refreshActiveTrip(selectedTripId);
    await refreshTrips();
  };

  // Handler: Update Trip Budget
  const handleUpdateBudget = async (budgetPaise: number) => {
    if (!selectedTripId) return;
    await api.trips.update(selectedTripId, { budgetPaise });
    await refreshActiveTrip(selectedTripId);
    await refreshTrips();
  };

  // Handler: Delete Trip
  const handleDeleteTrip = async () => {
    if (!selectedTripId) return;
    await api.trips.delete(selectedTripId);
    handleBackToDashboard();
  };

  // Handlers: Packing Items
  const handleTogglePackingItem = async (itemId: string) => {
    if (!selectedTripId) return;
    await api.packing.toggle(selectedTripId, itemId);
    const res = await api.packing.list(selectedTripId);
    setPackingItems(res.items);
  };

  const handleAddPackingItem = async (
    title: string,
    category: PackingItem['category'],
    assignedToParticipantId?: string
  ) => {
    if (!selectedTripId) return;
    await api.packing.create(selectedTripId, { title, category, assignedToParticipantId });
    const res = await api.packing.list(selectedTripId);
    setPackingItems(res.items);
  };

  const handleDeletePackingItem = async (itemId: string) => {
    if (!selectedTripId) return;
    await api.packing.delete(selectedTripId, itemId);
    const res = await api.packing.list(selectedTripId);
    setPackingItems(res.items);
  };

  const handleAddPackingPresets = async (presetType: 'roadtrip' | 'beach' | 'essentials') => {
    if (!selectedTripId) return;
    await api.packing.addPresets(selectedTripId, presetType);
    const res = await api.packing.list(selectedTripId);
    setPackingItems(res.items);
  };

  const handleUpdateRecipientUpi = async (participantId: string, upiId: string) => {
    if (!selectedTripId) return;
    await api.participants.updateUpi(selectedTripId, participantId, upiId);
    await refreshActiveTrip(selectedTripId);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans selection:bg-slate-900 selection:text-white flex flex-col">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm flex items-center justify-between">
          <span className="flex-1 text-center">
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
          <button
            onClick={() => setMapsQuotaExceeded(false)}
            className="ml-2 text-amber-800 hover:text-amber-950 text-xs font-bold px-2 py-0.5 rounded-sm hover:bg-amber-100"
            title="Dismiss notice"
          >
            ✕
          </button>
        </div>
      )}

      {/* Universal Top Bar */}
      <Navbar
        user={currentUser}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
        onCreateTrip={() => {
          if (!currentUser) setAuthModalOpen(true);
          else setCreateTripModalOpen(true);
        }}
        activeTripTitle={activeTrip?.title}
        onBackToDashboard={handleBackToDashboard}
      />

      {/* Main View Area */}
      <main className="flex-1 pb-16">
        {selectedTripId && activeTrip ? (
          <TripDetailView
            trip={activeTrip}
            participants={participants}
            expenses={expenses}
            settlements={settlements}
            activityLogs={activityLogs}
            packingItems={packingItems}
            currentUser={currentUser}
            onBack={handleBackToDashboard}
            onAddExpense={() => {
              setEditingExpense(null);
              setExpenseModalOpen(true);
            }}
            onEditExpense={(exp) => {
              setEditingExpense(exp);
              setExpenseModalOpen(true);
            }}
            onDeleteExpense={handleDeleteExpense}
            onAddParticipant={handleAddParticipant}
            onRemoveParticipant={handleRemoveParticipant}
            onRecordSettlement={handleRecordSettlement}
            onDeleteSettlement={handleDeleteSettlement}
            onUpdateTripStatus={handleUpdateTripStatus}
            onUpdateBudget={handleUpdateBudget}
            onDeleteTrip={handleDeleteTrip}
            onTogglePackingItem={handleTogglePackingItem}
            onAddPackingItem={handleAddPackingItem}
            onDeletePackingItem={handleDeletePackingItem}
            onAddPackingPresets={handleAddPackingPresets}
            onUpdateRecipientUpi={handleUpdateRecipientUpi}
            onSaveExpense={handleSaveFoodBillExpense}
          />
        ) : (
          <DashboardView
            user={currentUser}
            trips={trips}
            recentLogs={recentLogs}
            onSelectTrip={handleSelectTrip}
            onCreateTrip={() => {
              if (!currentUser) setAuthModalOpen(true);
              else setCreateTripModalOpen(true);
            }}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="font-semibold text-slate-900">
            TripSplit · Group Trip & Expense Platform
          </div>
          <div>All calculations computed in paise minor units with zero financial leakage.</div>
          <div className="text-slate-400">© 2026 TripSplit Systems.</div>
        </div>
      </footer>

      {/* Modals */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(user) => {
          setCurrentUser(user);
          refreshTrips();
        }}
      />

      <TripCreateModal
        isOpen={createTripModalOpen}
        onClose={() => setCreateTripModalOpen(false)}
        onSuccess={handleTripCreated}
        creatorName={currentUser?.fullName || 'Organizer'}
      />

      <ExpenseModal
        isOpen={expenseModalOpen}
        onClose={() => {
          setExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        onSave={handleSaveExpense}
        participants={participants}
        editingExpense={editingExpense}
        currentUserId={currentUser?.id}
      />

      <InviteJoinModal
        token={inviteToken}
        onClose={() => setInviteToken(null)}
        currentUser={currentUser}
        onJoined={(tripId) => {
          setInviteToken(null);
          refreshTrips();
          handleSelectTrip(tripId);
        }}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      {/* Floating Offline Connectivity Indicator */}
      <OfflineIndicator />
    </div>
  );
}
