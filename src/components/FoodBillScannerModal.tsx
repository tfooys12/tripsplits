import React, { useState, useRef, useMemo } from 'react';
import {
  TripParticipant,
  FoodBillParsedItem,
} from '../types';
import {
  formatINR,
  paiseToRupees,
  rupeesToPaise,
  calculateFoodBillSplits,
} from '../lib/calculations';
import { api } from '../lib/api';
import { optimizeReceiptImage } from '../lib/imageUtils';
import {
  X,
  Upload,
  Sparkles,
  Camera,
  Utensils,
  Plus,
  Trash2,
  Check,
  AlertCircle,
  Receipt,
  Users,
  ChevronDown,
  ChevronUp,
  FileText,
  DollarSign,
  ArrowRight,
  Info,
} from 'lucide-react';

interface FoodBillScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  tripId?: string;
  participants: TripParticipant[];
  currentUserId?: string;
  onSaveExpense?: (data: {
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

export const FoodBillScannerModal: React.FC<FoodBillScannerModalProps> = ({
  isOpen,
  onClose,
  tripId,
  participants,
  currentUserId,
  onSaveExpense,
}) => {
  if (!isOpen) return null;

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Default payer
  const defaultPayerId = useMemo(() => {
    if (currentUserId) {
      const match = participants.find((p) => p.userId === currentUserId);
      if (match) return match.id;
    }
    return participants[0]?.id || '';
  }, [participants, currentUserId]);

  // Form State
  const [restaurantName, setRestaurantName] = useState('Restaurant Food Bill');
  const [paidByParticipantId, setPaidByParticipantId] = useState(defaultPayerId);
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [taxSplitMode, setTaxSplitMode] = useState<'proportional' | 'equal'>('proportional');

  // Items State
  const [items, setItems] = useState<FoodBillParsedItem[]>([
    {
      id: '1',
      name: 'Paneer Butter Masala',
      quantity: 1,
      pricePaise: 38000,
      participantIds: participants.slice(0, 2).map((p) => p.id),
    },
    {
      id: '2',
      name: 'Butter Garlic Naan',
      quantity: 4,
      pricePaise: 24000,
      participantIds: participants.map((p) => p.id),
    },
    {
      id: '3',
      name: 'Biryani Special',
      quantity: 1,
      pricePaise: 45000,
      participantIds: participants.slice(1, 3).map((p) => p.id),
    },
  ]);

  // Tax and Fees in Rupees (string for input editing)
  const [taxRupees, setTaxRupees] = useState('53.50');
  const [serviceRupees, setServiceRupees] = useState('50.00');
  const [discountRupees, setDiscountRupees] = useState('0');

  // Scanner UI State
  const [isScanning, setIsScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState('Analyzing receipt with Gemini AI...');
  const [scanError, setScanError] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [showImagePreview, setShowImagePreview] = useState(false);
  const [saving, setSaving] = useState(false);

  // Extra fees calculation in paise
  const extraFeesPaise = useMemo(() => {
    const taxP = rupeesToPaise(parseFloat(taxRupees) || 0);
    const serviceP = rupeesToPaise(parseFloat(serviceRupees) || 0);
    const discountP = rupeesToPaise(parseFloat(discountRupees) || 0);
    return Math.max(0, taxP + serviceP - discountP);
  }, [taxRupees, serviceRupees, discountRupees]);

  // Calculate splits
  const splitResults = useMemo(() => {
    return calculateFoodBillSplits(items, participants, extraFeesPaise, taxSplitMode);
  }, [items, participants, extraFeesPaise, taxSplitMode]);

  const payerParticipant = useMemo(() => {
    return participants.find((p) => p.id === paidByParticipantId) || participants[0];
  }, [participants, paidByParticipantId]);

  // Handle image upload and scan with Gemini (optimized <50ms downscale to ~180KB for ultra-fast OCR)
  const handleFileUpload = async (file: File) => {
    if (!file) return;

    setIsScanning(true);
    setScanStatus('Optimizing image for fast upload...');
    setScanError(null);

    try {
      const { base64, mimeType } = await optimizeReceiptImage(file);
      setImagePreview(base64);
      setShowImagePreview(true);
      setScanStatus('Scanning receipt with Gemini 3.8 Flash...');
      await triggerScan(base64, mimeType);
    } catch (err: any) {
      console.warn('Image optimization fallback:', err);
      const reader = new FileReader();
      reader.onload = async (e) => {
        const base64Url = e.target?.result as string;
        setImagePreview(base64Url);
        setShowImagePreview(true);
        setScanStatus('Scanning receipt with Gemini 3.8 Flash...');
        await triggerScan(base64Url, file.type || 'image/jpeg');
      };
      reader.readAsDataURL(file);
    }
  };

  const triggerScan = async (base64Url: string, mimeType: string) => {
    setIsScanning(true);
    setScanError(null);

    try {
      const data = await api.bills.scan({
        imageBase64: base64Url,
        mimeType,
      });

      const bill = data.bill;
      if (bill) {
        if (bill.restaurantName) setRestaurantName(bill.restaurantName);
        if (typeof bill.tax === 'number') setTaxRupees(bill.tax.toFixed(2));
        if (typeof bill.serviceCharge === 'number') setServiceRupees(bill.serviceCharge.toFixed(2));
        if (typeof bill.discount === 'number') setDiscountRupees(bill.discount.toFixed(2));

        if (Array.isArray(bill.items) && bill.items.length > 0) {
          const parsedItems: FoodBillParsedItem[] = bill.items.map((it: any, idx: number) => ({
            id: `scan-${Date.now()}-${idx}`,
            name: it.name || `Dish ${idx + 1}`,
            quantity: it.quantity || 1,
            pricePaise: rupeesToPaise(Number(it.price) || 0),
            // Default to all participants
            participantIds: participants.map((p) => p.id),
          }));
          setItems(parsedItems);
        }
      }
    } catch (err: any) {
      console.warn('AI Scan Error:', err);
      setScanError(
        err?.message || 'Could not automatically scan receipt. You can adjust items manually or use sample bill.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  // Sample bill loader
  const handleLoadSample = async () => {
    setIsScanning(true);
    setScanStatus('Loading sample Goa restaurant bill...');
    setScanError(null);
    try {
      const data = await api.bills.scan({ useSample: true });
      if (data.bill) {
        setRestaurantName(data.bill.restaurantName || "Fisherman's Wharf, Goa");
        setTaxRupees((data.bill.tax || 0).toFixed(2));
        setServiceRupees((data.bill.serviceCharge || 0).toFixed(2));
        setDiscountRupees((data.bill.discount || 0).toFixed(2));

        const parsedItems: FoodBillParsedItem[] = data.bill.items.map((it: any, idx: number) => ({
          id: `sample-${idx}`,
          name: it.name,
          quantity: it.quantity || 1,
          pricePaise: rupeesToPaise(Number(it.price) || 0),
          // Assign varied sample distribution among group members
          participantIds:
            idx === 2 // Naan
              ? participants.map((p) => p.id)
              : idx % 2 === 0
              ? participants.slice(0, Math.max(1, Math.ceil(participants.length / 2))).map((p) => p.id)
              : participants.slice(1).map((p) => p.id),
        }));
        setItems(parsedItems);
      }
    } catch (e: any) {
      setScanError('Failed to load sample');
    } finally {
      setIsScanning(false);
    }
  };

  // Item Management
  const handleAddItem = () => {
    const newItem: FoodBillParsedItem = {
      id: `manual-${Date.now()}`,
      name: 'New Dish / Drink',
      quantity: 1,
      pricePaise: 20000,
      participantIds: participants.map((p) => p.id),
    };
    setItems((prev) => [...prev, newItem]);
  };

  const handleUpdateItem = (id: string, updates: Partial<FoodBillParsedItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...updates } : it)));
  };

  const handleDeleteItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleToggleParticipant = (itemId: string, participantId: string) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const exists = it.participantIds.includes(participantId);
        const nextIds = exists
          ? it.participantIds.filter((pid) => pid !== participantId)
          : [...it.participantIds, participantId];
        return { ...it, participantIds: nextIds };
      })
    );
  };

  const handleSelectAllForDish = (itemId: string) => {
    setItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, participantIds: participants.map((p) => p.id) } : it))
    );
  };

  const handleClearDish = (itemId: string) => {
    setItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, participantIds: [] } : it))
    );
  };

  // Save Expense to Trip
  const handleSaveToTrip = async () => {
    if (items.length === 0) {
      alert('Please add at least one food or drink item.');
      return;
    }

    if (splitResults.totalCalculatedPaise <= 0) {
      alert('Total bill amount must be greater than zero.');
      return;
    }

    if (splitResults.unassignedItems.length > 0) {
      const confirmSave = confirm(
        `Note: ${splitResults.unassignedItems.length} item(s) (${splitResults.unassignedItems.join(
          ', '
        )}) have not been assigned to anyone. Do you want to proceed anyway?`
      );
      if (!confirmSave) return;
    }

    setSaving(true);
    try {
      // Build clean splits array for the expense
      const splits = splitResults.participantSummaries.map((ps) => ({
        participantId: ps.participantId,
        sharePaise: ps.totalOwedPaise,
      }));

      // Generate structured itemized breakdown in description
      const itemBreakdownLines = items
        .map((it) => {
          const names = it.participantIds
            .map((pid) => participants.find((p) => p.id === pid)?.name || 'Guest')
            .join(', ');
          return `• ${it.name} (${formatINR(it.pricePaise)}): ${names || 'Unassigned'}`;
        })
        .join('\n');

      const description = `🍽️ Itemized Food Bill at ${restaurantName}
Paid by: ${payerParticipant?.name || 'Group member'} (${formatINR(splitResults.totalCalculatedPaise)})
Taxes & Fees: ${formatINR(extraFeesPaise)} (${taxSplitMode === 'proportional' ? 'Proportional GST' : 'Equal GST'})

Dish Breakdown:
${itemBreakdownLines}`;

      const expensePayload = {
        title: restaurantName.trim() || 'Restaurant Food Bill',
        amountPaise: splitResults.totalCalculatedPaise,
        category: 'food' as const,
        paidByParticipantId,
        date,
        description,
        splitMethod: 'custom' as const,
        splits,
      };

      if (typeof onSaveExpense === 'function') {
        await onSaveExpense(expensePayload);
      } else if (tripId) {
        await api.expenses.create(tripId, expensePayload);
      } else {
        throw new Error('Expense save handler is not available.');
      }

      onClose();
    } catch (err: any) {
      console.error('Error saving food bill:', err);
      alert(err?.message || 'Failed to save food bill expense');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 text-slate-800 my-auto">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-900 text-white rounded-t-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-bold">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white">Food Bill Scanner & Dish Splitter</h2>
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 border border-emerald-400/30">
                  <Sparkles className="w-3 h-3" />
                  AI Powered
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Tag who ate which dish and calculate exact amounts owed to the payer
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1 text-sm">
          {/* Section 1: Upload / Receipt Actions */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Camera className="w-4 h-4 text-emerald-600" />
                  Upload Food Bill / Restaurant Receipt
                </span>
                <p className="text-xs text-slate-500 mt-0.5">
                  Take a photo or upload receipt to auto-extract dishes and prices via Gemini AI
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileUpload(file);
                  }}
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isScanning}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {isScanning ? 'Scanning...' : 'Upload Receipt Photo'}
                </button>

                <button
                  type="button"
                  onClick={handleLoadSample}
                  disabled={isScanning}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Use Sample Goa Bill
                </button>
              </div>
            </div>

            {/* Scanning Progress */}
            {isScanning && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-3 text-emerald-900 text-xs animate-pulse">
                <div className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                <span className="font-medium">{scanStatus}</span>
              </div>
            )}

            {/* Error Message */}
            {scanError && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2.5 text-amber-900 text-xs">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">{scanError}</span>
                  <p className="text-amber-700 mt-0.5">
                    You can easily edit, add, or customize dishes and prices directly below!
                  </p>
                </div>
              </div>
            )}

            {/* Image Preview Thumbnail */}
            {imagePreview && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowImagePreview(!showImagePreview)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1"
                >
                  {showImagePreview ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  {showImagePreview ? 'Hide Receipt Image' : 'View Uploaded Receipt Image'}
                </button>
                {showImagePreview && (
                  <div className="mt-2 max-h-48 overflow-hidden rounded-lg border border-slate-200 bg-black flex justify-center">
                    <img
                      src={imagePreview}
                      alt="Receipt preview"
                      className="max-h-48 object-contain"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 2: Bill Details & Payer */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Restaurant / Place Name
              </label>
              <input
                type="text"
                value={restaurantName}
                onChange={(e) => setRestaurantName(e.target.value)}
                placeholder="e.g. Britto's, Fisherman's Wharf"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Who Paid The Entire Bill?
              </label>
              <select
                value={paidByParticipantId}
                onChange={(e) => setPaidByParticipantId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold text-slate-900 bg-white"
              >
                {participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.userId === currentUserId ? '(You)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Bill Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Highlight banner explaining payer role */}
          <div className="p-3 bg-emerald-50/70 border border-emerald-200/80 rounded-xl text-xs text-emerald-950 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>
                <strong>{payerParticipant?.name}</strong> paid the total restaurant bill. The app will calculate how much each friend owes {payerParticipant?.name}.
              </span>
            </div>
            <div className="font-bold text-slate-900 font-mono text-sm whitespace-nowrap">
              Total: {formatINR(splitResults.totalCalculatedPaise)}
            </div>
          </div>

          {/* Section 3: Dish-by-Dish Assignment Table */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Utensils className="w-4 h-4 text-slate-700" />
                  Itemized Dishes & Food Items
                </h3>
                <p className="text-xs text-slate-500">
                  Tap the friends who ate or shared each specific food item. Shared dishes are automatically split equally.
                </p>
              </div>

              <button
                type="button"
                onClick={handleAddItem}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Dish
              </button>
            </div>

            {/* List of Dishes */}
            <div className="space-y-2.5">
              {items.map((item, idx) => {
                const perPersonPaise =
                  item.participantIds.length > 0
                    ? Math.round(item.pricePaise / item.participantIds.length)
                    : item.pricePaise;

                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border transition-all ${
                      item.participantIds.length === 0
                        ? 'border-amber-300 bg-amber-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      {/* Dish Name & Price Inputs */}
                      <div className="flex items-center gap-2 flex-1">
                        <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-bold shrink-0">
                          {idx + 1}
                        </span>

                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => handleUpdateItem(item.id, { name: e.target.value })}
                          placeholder="Dish name"
                          className="font-semibold text-slate-900 text-xs px-2 py-1 border border-transparent hover:border-slate-200 focus:border-slate-300 rounded focus:outline-none flex-1"
                        />

                        {/* Price Input in Rupees */}
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-xs font-medium text-slate-500">₹</span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={paiseToRupees(item.pricePaise) || ''}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              handleUpdateItem(item.id, { pricePaise: rupeesToPaise(val) });
                            }}
                            className="w-20 font-mono font-bold text-xs px-2 py-1 border border-slate-200 rounded text-right focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>

                        {/* Delete Dish */}
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                          title="Remove dish"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Quick Dish Actions: All / Clear */}
                      <div className="flex items-center gap-1.5 self-end sm:self-auto text-[11px]">
                        <span className="text-slate-500 font-mono">
                          {item.participantIds.length > 0 ? (
                            <span className="text-emerald-700 font-semibold">
                              {formatINR(perPersonPaise)} / person ({item.participantIds.length})
                            </span>
                          ) : (
                            <span className="text-amber-700 font-semibold">Unassigned</span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSelectAllForDish(item.id)}
                          className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                        >
                          All
                        </button>
                        <button
                          type="button"
                          onClick={() => handleClearDish(item.id)}
                          className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    {/* Participant selector pills for this dish */}
                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-slate-500 mr-1 flex items-center gap-1">
                        <Users className="w-3 h-3 text-slate-400" />
                        Ate this:
                      </span>
                      {participants.map((p) => {
                        const isSelected = item.participantIds.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleToggleParticipant(item.id, p.id)}
                            className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-all ${
                              isSelected
                                ? 'bg-slate-900 text-white shadow-2xs font-semibold'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isSelected ? 'bg-emerald-400' : 'bg-slate-300'
                              }`}
                            />
                            <span>{p.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 4: Taxes, Service Charge, and Split Mode */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-slate-600" />
                  Taxes, Service Charges & Tips
                </h4>
                <p className="text-[11px] text-slate-500">
                  Extra restaurant charges added on top of food items
                </p>
              </div>

              {/* Tax Split Mode Selector */}
              <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200 text-xs">
                <button
                  type="button"
                  onClick={() => setTaxSplitMode('proportional')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                    taxSplitMode === 'proportional'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Fair: Diners with higher food bills pay a proportionally higher share of tax"
                >
                  Proportional to Food (Fair)
                </button>
                <button
                  type="button"
                  onClick={() => setTaxSplitMode('equal')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                    taxSplitMode === 'equal'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Equal: Taxes are split equally among all diners"
                >
                  Split Equally
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Taxes / GST (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={taxRupees}
                  onChange={(e) => setTaxRupees(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Service Charge / Tip (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={serviceRupees}
                  onChange={(e) => setServiceRupees(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Discount (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={discountRupees}
                  onChange={(e) => setDiscountRupees(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Section 5: Exact "Who Pays Whom" Settlement Breakdown */}
          <div className="space-y-3">
            <h3 className="font-bold text-slate-900 text-sm flex items-center justify-between">
              <span className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-600" />
                Live Breakdown: Who Owes What to {payerParticipant?.name}
              </span>
              <span className="text-xs font-normal text-slate-500">
                Sum of shares:{' '}
                <strong className="text-slate-900 font-mono">
                  {formatINR(splitResults.totalCalculatedPaise)}
                </strong>
              </span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {splitResults.participantSummaries.map((ps) => {
                const isPayer = ps.participantId === paidByParticipantId;
                const hasNoItems = ps.items.length === 0;

                return (
                  <div
                    key={ps.participantId}
                    className={`p-3.5 rounded-xl border transition-all ${
                      isPayer
                        ? 'border-emerald-300 bg-emerald-50/50'
                        : hasNoItems
                        ? 'border-slate-200 bg-slate-50/60 opacity-60'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ${
                            isPayer
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {ps.participantName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-bold text-xs text-slate-900">
                            {ps.participantName} {isPayer && '(Payer)'}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {ps.items.length} dish{ps.items.length === 1 ? '' : 'es'} consumed
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="font-bold font-mono text-sm text-slate-900">
                          {formatINR(ps.totalOwedPaise)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Food: {formatINR(ps.foodSubtotalPaise)} + Tax: {formatINR(ps.taxSharePaise)}
                        </div>
                      </div>
                    </div>

                    {/* Item list tags */}
                    {ps.items.length > 0 ? (
                      <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-slate-100">
                        {ps.items.map((it, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] bg-slate-100 text-slate-700 font-medium"
                          >
                            <span>{it.name}</span>
                            <span className="font-mono text-slate-500">
                              ({formatINR(it.sharePaise)})
                            </span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 italic mt-1">
                        No dishes assigned for {ps.participantName}
                      </div>
                    )}

                    {/* Clear Debt Statement */}
                    <div className="mt-2.5 pt-2 border-t border-slate-100 text-xs">
                      {isPayer ? (
                        <div className="text-emerald-800 font-semibold flex items-center justify-between">
                          <span>Paid ₹{paiseToRupees(splitResults.totalCalculatedPaise).toFixed(0)} to restaurant</span>
                          <span className="text-[11px] font-normal text-emerald-700">
                            Receives {formatINR(splitResults.totalCalculatedPaise - ps.totalOwedPaise)} back
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between text-slate-700">
                          <span className="font-semibold text-rose-700 flex items-center gap-1">
                            <span>Owes {payerParticipant?.name}:</span>
                            <span className="font-mono">{formatINR(ps.totalOwedPaise)}</span>
                          </span>
                          <span className="text-[10px] text-slate-500">Direct reimbursement</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Modal Footer / Action Button */}
        <div className="px-6 py-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 rounded-b-2xl">
          <div className="text-xs text-slate-600">
            Total Expense: <strong className="text-slate-900 font-mono text-sm">{formatINR(splitResults.totalCalculatedPaise)}</strong>
            <span className="text-slate-400 mx-2">|</span>
            Dishes: <strong className="text-slate-900">{items.length}</strong>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleSaveToTrip}
              disabled={saving || items.length === 0}
              className="flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-all shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4 text-emerald-400" />
              <span>{saving ? 'Saving Expense...' : 'Save & Split Expense'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
