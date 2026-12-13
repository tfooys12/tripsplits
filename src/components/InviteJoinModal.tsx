import React, { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { Trip, User } from '../types';
import { Compass, MapPin, Users, X, ArrowRight, Check } from 'lucide-react';

interface InviteJoinModalProps {
  token: string | null;
  onClose: () => void;
  currentUser: User | null;
  onJoined: (tripId: string) => void;
  onOpenAuth: () => void;
}

export const InviteJoinModal: React.FC<InviteJoinModalProps> = ({
  token,
  onClose,
  currentUser,
  onJoined,
  onOpenAuth,
}) => {
  const [tripPreview, setTripPreview] = useState<Partial<Trip> | null>(null);
  const [participants, setParticipants] = useState<{ id: string; name: string; hasAccount: boolean }[]>([]);
  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    api.invites
      .getPreview(token)
      .then((data) => {
        setTripPreview(data.trip);
        setParticipants(data.participants);
        // If there's an unclaimed slot matching current user name, select it
        if (currentUser) {
          const match = data.participants.find(
            (p) => !p.hasAccount && p.name.toLowerCase() === currentUser.fullName.toLowerCase()
          );
          if (match) setSelectedClaimId(match.id);
        }
      })
      .catch((err) => {
        setError(err.message || 'Invitation is invalid or has expired');
      })
      .finally(() => setLoading(false));
  }, [token, currentUser]);

  if (!token) return null;

  const handleJoin = async () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const res = await api.invites.join(token, selectedClaimId || undefined);
      onJoined(res.tripId);
      onClose();
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError('Failed to join trip');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 pt-6 pb-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold">
              <Compass className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Trip Invitation</h2>
              <p className="text-xs text-slate-500">You have been invited to join a trip</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="py-8 text-center text-xs text-slate-500">Loading trip details...</div>
          ) : error ? (
            <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl">
              {error}
            </div>
          ) : tripPreview ? (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80">
                <h3 className="text-lg font-bold text-slate-900">{tripPreview.title}</h3>
                <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>{tripPreview.destination}</span>
                </div>
                {tripPreview.startDate && (
                  <div className="text-[11px] text-slate-500 mt-2">
                    Trip Dates: {tripPreview.startDate} to {tripPreview.endDate || 'Ongoing'}
                  </div>
                )}
              </div>

              {/* Claim existing member slot */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Select your profile or join as a new member:
                </label>
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  <button
                    type="button"
                    onClick={() => setSelectedClaimId(null)}
                    className={`w-full text-left p-2.5 rounded-lg border text-xs font-medium flex items-center justify-between transition-all ${
                      selectedClaimId === null
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span>
                      Join as <strong>{currentUser ? currentUser.fullName : 'New Member'}</strong>
                    </span>
                    {selectedClaimId === null && <Check className="w-4 h-4 text-emerald-400" />}
                  </button>

                  {participants
                    .filter((p) => !p.hasAccount)
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedClaimId(p.id)}
                        className={`w-full text-left p-2.5 rounded-lg border text-xs font-medium flex items-center justify-between transition-all ${
                          selectedClaimId === p.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span>
                          I am <strong>{p.name}</strong> (Claim participant slot)
                        </span>
                        {selectedClaimId === p.id && <Check className="w-4 h-4 text-emerald-400" />}
                      </button>
                    ))}
                </div>
              </div>

              {/* Action */}
              <div className="pt-2">
                {currentUser ? (
                  <button
                    onClick={handleJoin}
                    disabled={joining}
                    className="w-full py-2.5 px-4 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                  >
                    <span>{joining ? 'Joining...' : 'Accept Invitation & Enter Trip'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    onClick={onOpenAuth}
                    className="w-full py-2.5 px-4 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                  >
                    <span>Sign in or Register to Join</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
