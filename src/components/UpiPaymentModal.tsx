import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { formatINR, paiseToRupees } from '../lib/calculations';
import { ArrowUpRight, Check, Copy, ExternalLink, QrCode, Smartphone, X } from 'lucide-react';

interface UpiPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  fromName: string;
  toName: string;
  toParticipantId: string;
  existingUpiId?: string | null;
  amountPaise: number;
  tripTitle: string;
  onConfirmPayment: () => Promise<void>;
  onUpdateRecipientUpi: (participantId: string, upiId: string) => Promise<void>;
}

export const UpiPaymentModal: React.FC<UpiPaymentModalProps> = ({
  isOpen,
  onClose,
  fromName,
  toName,
  toParticipantId,
  existingUpiId,
  amountPaise,
  tripTitle,
  onConfirmPayment,
  onUpdateRecipientUpi,
}) => {
  const [upiId, setUpiId] = useState(existingUpiId || '');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [editingUpi, setEditingUpi] = useState(!existingUpiId);
  const [savingUpi, setSavingUpi] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const amountRupees = paiseToRupees(amountPaise).toFixed(2);

  // Generate UPI deep link
  const upiUrl = upiId
    ? `upi://pay?pa=${upiId}&pn=${encodeURIComponent(toName)}&am=${amountRupees}&cu=INR&tn=${encodeURIComponent(
        `TripSplit - ${tripTitle}`
      )}`
    : '';

  useEffect(() => {
    if (!isOpen) return;
    setUpiId(existingUpiId || '');
    setEditingUpi(!existingUpiId);
  }, [isOpen, existingUpiId]);

  useEffect(() => {
    if (!upiUrl) {
      setQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(upiUrl, {
      width: 240,
      margin: 1,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('Failed generating QR code:', err));
  }, [upiUrl]);

  if (!isOpen) return null;

  const handleCopyUpi = () => {
    if (!upiId) return;
    navigator.clipboard.writeText(upiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handleSaveUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upiId.trim()) return;
    setSavingUpi(true);
    try {
      await onUpdateRecipientUpi(toParticipantId, upiId.trim());
      setEditingUpi(false);
    } finally {
      setSavingUpi(false);
    }
  };

  const handleConfirmSettlement = async () => {
    setConfirming(true);
    try {
      await onConfirmPayment();
      onClose();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <QrCode className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Settle via UPI</h3>
              <p className="text-[11px] text-slate-500">Scan QR or tap to pay in any UPI app</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Amount & Beneficiary banner */}
        <div className="p-5 space-y-4">
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 text-center space-y-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Settlement Amount
            </span>
            <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
              {formatINR(amountPaise)}
            </div>
            <div className="text-xs text-slate-600">
              <strong>{fromName}</strong> pays <strong>{toName}</strong>
            </div>
          </div>

          {/* UPI ID Setting / Display */}
          {editingUpi ? (
            <form onSubmit={handleSaveUpi} className="space-y-2 p-3 bg-amber-50/70 border border-amber-200/60 rounded-xl">
              <label className="block text-xs font-semibold text-amber-900">
                Enter {toName}&apos;s UPI ID / VPA:
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="e.g. rahul@okhdfcbank"
                  className="flex-1 px-3 py-1.5 text-xs font-mono bg-white border border-amber-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                />
                <button
                  type="submit"
                  disabled={savingUpi}
                  className="py-1.5 px-3 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors shadow-2xs whitespace-nowrap"
                >
                  {savingUpi ? 'Saving...' : 'Set UPI'}
                </button>
              </div>
              <p className="text-[10px] text-amber-700">
                This will save {toName}&apos;s UPI ID for all future settlements.
              </p>
            </form>
          ) : (
            <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs">
              <div className="truncate mr-2">
                <span className="text-[10px] text-slate-400 block font-medium">RECIPIENT UPI ID</span>
                <span className="font-mono font-bold text-slate-900 truncate block">{upiId}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-200 transition-colors"
                  title="Copy UPI ID"
                >
                  {copiedUpi ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingUpi(true)}
                  className="text-[11px] text-indigo-600 hover:underline font-semibold ml-1"
                >
                  Edit
                </button>
              </div>
            </div>
          )}

          {/* QR Code */}
          {qrDataUrl && (
            <div className="flex flex-col items-center justify-center p-3 bg-white rounded-xl border border-slate-200 space-y-2">
              <div className="p-2 bg-white rounded-lg border border-slate-100 shadow-2xs">
                <img
                  src={qrDataUrl}
                  alt={`UPI QR code for ${toName}`}
                  className="w-44 h-44 object-contain"
                />
              </div>
              <span className="text-[11px] text-slate-400 text-center">
                Scan with Google Pay, PhonePe, Paytm, or BHIM
              </span>
            </div>
          )}

          {/* Direct Mobile Deep Link Button */}
          {upiUrl && (
            <a
              href={upiUrl}
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              <Smartphone className="w-4 h-4" />
              <span>Open in UPI App (GPay / PhonePe)</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          )}

          {/* Action to Mark Settled */}
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <button
              onClick={handleConfirmSettlement}
              disabled={confirming}
              className="w-full py-2.5 px-4 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors shadow-sm flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>{confirming ? 'Recording Settlement...' : "I've Sent Payment (Mark Settled)"}</span>
            </button>
            <button
              onClick={onClose}
              className="w-full py-1.5 text-xs text-slate-500 hover:text-slate-800 text-center"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
