import React, { useState } from 'react';
import { PackingItem, TripParticipant, User } from '../types';
import {
  Check,
  CheckCircle2,
  Circle,
  Package,
  Plus,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';

interface PackingListTabProps {
  items: PackingItem[];
  participants: TripParticipant[];
  currentUser: User | null;
  onToggleItem: (itemId: string) => Promise<void>;
  onAddItem: (
    title: string,
    category: PackingItem['category'],
    assignedToParticipantId?: string
  ) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onAddPresets: (presetType: 'roadtrip' | 'beach' | 'essentials') => Promise<void>;
}

const CATEGORIES: { id: PackingItem['category']; label: string }[] = [
  { id: 'essentials', label: 'Essentials & Docs' },
  { id: 'electronics', label: 'Electronics & Cables' },
  { id: 'medical', label: 'First Aid & Medicine' },
  { id: 'entertainment', label: 'Fun & Games' },
  { id: 'clothing', label: 'Clothing & Gear' },
  { id: 'other', label: 'Other' },
];

export const PackingListTab: React.FC<PackingListTabProps> = ({
  items,
  participants,
  currentUser,
  onToggleItem,
  onAddItem,
  onDeleteItem,
  onAddPresets,
}) => {
  const [filter, setFilter] = useState<'all' | 'mine' | 'unpacked' | 'packed'>('all');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<PackingItem['category']>('essentials');
  const [newAssignee, setNewAssignee] = useState('');
  const [adding, setAdding] = useState(false);
  const [loadingPreset, setLoadingPreset] = useState(false);

  const participantMap = new Map(participants.map((p) => [p.id, p]));
  const currentUserParticipant = participants.find((p) => p.userId === currentUser?.id);

  const totalCount = items.length;
  const packedCount = items.filter((i) => i.isPacked).length;
  const percentPacked = totalCount > 0 ? Math.round((packedCount / totalCount) * 100) : 0;

  const filteredItems = items.filter((item) => {
    if (filter === 'packed') return item.isPacked;
    if (filter === 'unpacked') return !item.isPacked;
    if (filter === 'mine') {
      return currentUserParticipant && item.assignedToParticipantId === currentUserParticipant.id;
    }
    return true;
  });

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setAdding(true);
    try {
      await onAddItem(newTitle.trim(), newCategory, newAssignee || undefined);
      setNewTitle('');
    } finally {
      setAdding(false);
    }
  };

  const handleLoadPreset = async (presetType: 'roadtrip' | 'beach' | 'essentials') => {
    setLoadingPreset(true);
    try {
      await onAddPresets(presetType);
    } finally {
      setLoadingPreset(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Overview & Progress Box */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Shared Group Supplies & Packing Checklist
              </h2>
              <p className="text-xs text-slate-500">
                Ensure essential group gear is packed without duplicate bags or forgotten cables
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => handleLoadPreset('beach')}
              disabled={loadingPreset}
              className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1 shadow-2xs"
            >
              <Sparkles className="w-3 h-3 text-amber-500" />
              <span>+ Beach Essentials</span>
            </button>
            <button
              onClick={() => handleLoadPreset('roadtrip')}
              disabled={loadingPreset}
              className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1 shadow-2xs"
            >
              <Sparkles className="w-3 h-3 text-indigo-500" />
              <span>+ Roadtrip Gear</span>
            </button>
          </div>
        </div>

        {/* Packing Progress */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">
              Packing Progress: {packedCount} of {totalCount} items ready ({percentPacked}%)
            </span>
            <span className="text-slate-400 font-medium">
              {totalCount - packedCount} items remaining
            </span>
          </div>

          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              style={{ width: `${percentPacked}%` }}
              className="h-full bg-emerald-500 transition-all duration-300 rounded-full"
            />
          </div>
        </div>
      </div>

      {/* Add Item Form */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <form onSubmit={handleCreateItem} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="sm:col-span-2">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Bluetooth Speaker, First Aid Kit, Uno Cards"
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <div>
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as PackingItem['category'])}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={newAssignee}
              onChange={(e) => setNewAssignee(e.target.value)}
              className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden truncate"
            >
              <option value="">Assignee (Anyone)</option>
              {participants.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={adding}
              className="py-1.5 px-3 bg-slate-900 text-white font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors shrink-0 shadow-2xs"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 text-xs">
        <button
          onClick={() => setFilter('all')}
          className={`px-3 py-1 rounded-md font-medium transition-colors ${
            filter === 'all'
              ? 'bg-slate-900 text-white shadow-2xs'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
          }`}
        >
          All Items ({items.length})
        </button>

        {currentUserParticipant && (
          <button
            onClick={() => setFilter('mine')}
            className={`px-3 py-1 rounded-md font-medium transition-colors ${
              filter === 'mine'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            Assigned to Me
          </button>
        )}

        <button
          onClick={() => setFilter('unpacked')}
          className={`px-3 py-1 rounded-md font-medium transition-colors ${
            filter === 'unpacked'
              ? 'bg-slate-900 text-white shadow-2xs'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
          }`}
        >
          To Pack ({items.filter((i) => !i.isPacked).length})
        </button>

        <button
          onClick={() => setFilter('packed')}
          className={`px-3 py-1 rounded-md font-medium transition-colors ${
            filter === 'packed'
              ? 'bg-slate-900 text-white shadow-2xs'
              : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
          }`}
        >
          Packed ({packedCount})
        </button>
      </div>

      {/* Item Checklist */}
      {filteredItems.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
          <p className="text-xs text-slate-500">No items match this filter.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 shadow-2xs overflow-hidden">
          {filteredItems.map((item) => {
            const assignee = item.assignedToParticipantId
              ? participantMap.get(item.assignedToParticipantId)
              : null;

            return (
              <div
                key={item.id}
                className={`p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors ${
                  item.isPacked ? 'bg-slate-50/30' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => onToggleItem(item.id)}
                    className={`w-5 h-5 rounded-md flex items-center justify-center transition-colors shrink-0 ${
                      item.isPacked
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-300 hover:border-slate-500 bg-white'
                    }`}
                  >
                    {item.isPacked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </button>

                  <div className="min-w-0">
                    <span
                      className={`text-xs font-semibold block truncate ${
                        item.isPacked ? 'line-through text-slate-400' : 'text-slate-900'
                      }`}
                    >
                      {item.title}
                    </span>
                    <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                      <span className="capitalize">{item.category}</span>
                      {assignee && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-indigo-600 font-medium">
                            Bringing: {assignee.name}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  onClick={async () => {
                    if (confirm(`Remove "${item.title}" from checklist?`)) {
                      await onDeleteItem(item.id);
                    }
                  }}
                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                  title="Delete Item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
