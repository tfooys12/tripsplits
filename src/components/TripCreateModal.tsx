import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { api } from '../lib/api';
import { Trip, TripParticipant } from '../types';
import {
  Calendar,
  MapPin,
  Plus,
  Trash2,
  Users,
  X,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Lock,
  Sparkles,
  QrCode,
  Smartphone,
  Copy,
  Check,
  Edit2,
  CreditCard,
  ExternalLink,
} from 'lucide-react';

interface TripCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (trip: Trip, participants: TripParticipant[]) => void;
  creatorName: string;
}

export const TripCreateModal: React.FC<TripCreateModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  creatorName,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [participantNames, setParticipantNames] = useState<string[]>(['', '', '']);
  const [loading, setLoading] = useState(false);

  // Payment states
  const [paymentMethod, setPaymentMethod] = useState<'upi_qr' | 'razorpay'>('upi_qr');
  const [merchantUpiId, setMerchantUpiId] = useState('avyaktn@okaxis');
  const [customReceiverUpi, setCustomReceiverUpi] = useState('');
  const [editingReceiverUpi, setEditingReceiverUpi] = useState(false);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);
  const [utrNumber, setUtrNumber] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);

  const [paymentStatus, setPaymentStatus] = useState<
    'idle' | 'preparing' | 'opened' | 'verifying' | 'success' | 'failed' | 'cancelled'
  >('idle');
  const [error, setError] = useState<string | null>(null);

  // Suggested popular destinations
  const popularDestinations = ['Goa, India', 'Manali, Himachal', 'Ladakh', 'Jaipur, Rajasthan', 'Munnar, Kerala'];

  const effectiveUpiId = (customReceiverUpi.trim() || merchantUpiId).trim();
  const upiPayUrl = `upi://pay?pa=${effectiveUpiId}&pn=${encodeURIComponent(
    'TripSplit Organizer'
  )}&am=10.00&cu=INR&tn=${encodeURIComponent(`Trip Creation Fee - ${title || 'New Trip'}`)}`;

  useEffect(() => {
    if (isOpen) {
      // Load payment configuration from server
      api.payments
        .getConfig()
        .then((cfg) => {
          if (cfg.merchantUpiId) setMerchantUpiId(cfg.merchantUpiId);
          setRazorpayConfigured(cfg.isConfigured);
        })
        .catch(console.error);

      // Pre-load Razorpay checkout script if not present
      if (!(window as any).Razorpay) {
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.async = true;
        document.body.appendChild(script);
      }
    }
  }, [isOpen]);

  // Generate QR code for UPI payment
  useEffect(() => {
    if (step === 3 && effectiveUpiId) {
      QRCode.toDataURL(upiPayUrl, {
        width: 220,
        margin: 1,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      })
        .then((url) => setQrCodeDataUrl(url))
        .catch((err) => console.error('Error generating UPI QR code:', err));
    }
  }, [step, effectiveUpiId, upiPayUrl]);

  if (!isOpen) return null;

  const handleAddParticipantField = () => {
    setParticipantNames([...participantNames, '']);
  };

  const handleUpdateParticipantName = (index: number, val: string) => {
    const copy = [...participantNames];
    copy[index] = val;
    setParticipantNames(copy);
  };

  const handleRemoveParticipantField = (index: number) => {
    const copy = participantNames.filter((_, i) => i !== index);
    setParticipantNames(copy);
  };

  const handleNextStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !destination.trim()) {
      setError('Please provide a trip title and destination.');
      return;
    }
    setError(null);
    setStep(2);
  };

  const handleNextStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStep(3); // Go to Payment Screen
  };

  const handleCopyUpi = () => {
    if (!effectiveUpiId) return;
    navigator.clipboard.writeText(effectiveUpiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  // Submit UPI Reference (UTR)
  const handleVerifyUpiPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!utrNumber.trim()) {
      setError('Please enter the 12-digit UPI transaction reference (UTR) from your payment app.');
      return;
    }
    if (utrNumber.trim().length < 6) {
      setError('UPI transaction reference must be at least 6 characters long.');
      return;
    }

    setError(null);
    setLoading(true);
    setPaymentStatus('verifying');

    try {
      const cleanParticipants = participantNames
        .map((p) => p.trim())
        .filter((p) => p.length > 0);

      const res = await api.trips.createWithUpi({
        title: title.trim(),
        destination: destination.trim(),
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        participantNames: cleanParticipants,
        utrNumber: utrNumber.trim(),
        receiverUpiId: effectiveUpiId,
      });

      setPaymentStatus('success');
      onSuccess(res.trip, res.participants);
      onClose();
    } catch (err: unknown) {
      setPaymentStatus('failed');
      if (err instanceof Error) setError(err.message);
      else setError('Failed to verify UPI payment.');
    } finally {
      setLoading(false);
    }
  };

  // Submit via Razorpay
  const handlePayViaRazorpay = async () => {
    setError(null);
    setLoading(true);
    setPaymentStatus('preparing');

    try {
      if (!(window as any).Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://checkout.razorpay.com/v1/checkout.js';
          s.async = true;
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('Failed to load Razorpay checkout SDK. Please use the UPI QR code option.'));
          document.body.appendChild(s);
        });
      }

      const orderData = await api.payments.createOrder({
        title: title.trim(),
      });

      setPaymentStatus('opened');

      const cleanParticipants = participantNames
        .map((p) => p.trim())
        .filter((p) => p.length > 0);

      const options = {
        key: orderData.keyId,
        amount: orderData.amount, // 1000 paise = ₹10.00
        currency: orderData.currency || 'INR',
        name: 'TripSplit',
        description: 'Trip creation fee – ₹10',
        order_id: orderData.orderId,
        prefill: {
          name: creatorName,
        },
        theme: {
          color: '#0f172a',
        },
        modal: {
          ondismiss: () => {
            setLoading(false);
            setPaymentStatus('cancelled');
            setError('Payment cancelled. Your trip has not been created. You can retry with Razorpay or use your UPI QR code.');
          },
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            setPaymentStatus('verifying');
            const res = await api.trips.createWithPayment({
              title: title.trim(),
              destination: destination.trim(),
              startDate: startDate || undefined,
              endDate: endDate || undefined,
              participantNames: cleanParticipants,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });

            setPaymentStatus('success');
            onSuccess(res.trip, res.participants);
            onClose();
          } catch (verifyErr: unknown) {
            setPaymentStatus('failed');
            setLoading(false);
            if (verifyErr instanceof Error) setError(verifyErr.message);
            else setError('Payment signature verification failed.');
          }
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on('payment.failed', (resp: any) => {
        setPaymentStatus('failed');
        setLoading(false);
        const reason = resp.error?.description || resp.error?.reason || 'Transaction could not be completed';
        setError(`Razorpay transaction failed: ${reason}. You can alternatively pay ₹10 via UPI QR Code.`);
      });
      rzp.open();
    } catch (err: unknown) {
      setPaymentStatus('failed');
      setLoading(false);
      if (err instanceof Error) setError(err.message);
      else setError('Failed to initiate Razorpay checkout. Please use the UPI QR code option.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6">
        {/* Modal Header */}
        <div className="px-6 pt-6 pb-4 flex items-center justify-between border-b border-slate-100">
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-0.5">
              Step {step} of 3
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              {step === 1 && 'Trip Destination & Dates'}
              {step === 2 && 'Add Friends & Participants'}
              {step === 3 && 'Trip creation fee – ₹10'}
            </h2>
          </div>
          <button
            onClick={onClose}
            disabled={loading && paymentStatus === 'verifying'}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-30"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">{error}</div>
          </div>
        )}

        {/* STEP 1: Destination & Dates */}
        {step === 1 && (
          <form onSubmit={handleNextStep1} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Where are you travelling? <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="e.g. Goa, India"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-colors"
                />
              </div>

              {/* Quick suggestions */}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {popularDestinations.map((dest) => (
                  <button
                    key={dest}
                    type="button"
                    onClick={() => {
                      setDestination(dest);
                      if (!title) setTitle(`${dest.split(',')[0]} Roadtrip 2026`);
                    }}
                    className="text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md transition-colors"
                  >
                    + {dest}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Trip Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Goa Roadtrip 2026"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-colors"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Start Date (Optional)
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  End Date (Optional)
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-colors"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="py-2.5 px-5 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <span>Continue to Participants</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: Add Friends */}
        {step === 2 && (
          <form onSubmit={handleNextStep2} className="p-6 space-y-4">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
              <div className="flex items-center gap-2 font-medium">
                <Users className="w-4 h-4 text-slate-700" />
                <span>Trip Organizer:</span>
                <strong className="text-slate-900">{creatorName}</strong>
              </div>
              <span className="text-[11px] text-slate-400">(Automatically included)</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Add Friends (Names)
              </label>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {participantNames.map((name, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => handleUpdateParticipantName(index, e.target.value)}
                      placeholder={`Participant ${index + 1} (e.g. ${
                        ['Rahul', 'Avyakt', 'Karan', 'Aditya', 'Rohan'][index % 5]
                      })`}
                      className="flex-1 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-colors"
                    />
                    {participantNames.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveParticipantField(index)}
                        className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleAddParticipantField}
                className="mt-3 text-xs font-semibold text-slate-700 hover:text-slate-900 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add another friend
              </button>
            </div>

            <div className="text-[11px] text-slate-500 bg-amber-50/70 border border-amber-200/60 p-2.5 rounded-lg">
              💡 You can also invite friends later via a unique invitation link that lets them claim their profile or join directly.
            </div>

            <div className="pt-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="py-2 px-3 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
              >
                Back
              </button>
              <button
                type="submit"
                className="py-2.5 px-5 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <span>Continue to Payment</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: Clear Payment Screen – “Trip creation fee – ₹10” */}
        {step === 3 && (
          <div className="p-6 space-y-4">
            {/* Payment Summary Box */}
            <div className="rounded-xl border border-slate-200 bg-linear-to-b from-slate-50 to-white p-4 space-y-2.5">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-xs font-medium text-slate-500">Service Fee</div>
                  <div className="text-base font-bold text-slate-900">Trip creation fee – ₹10</div>
                </div>
                <div className="flex items-center gap-1 px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>One-Time Fee</span>
                </div>
              </div>

              {/* Trip details pill */}
              <div className="text-xs text-slate-600 bg-slate-100/70 p-2.5 rounded-lg flex flex-col gap-1">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-800">{title}</span>
                  <span className="text-slate-500">{destination}</span>
                </div>
                <div className="text-[11px] text-slate-500 flex justify-between">
                  <span>
                    Organized by: <strong>{creatorName}</strong>
                  </span>
                  <span>
                    {participantNames.filter((p) => p.trim().length > 0).length + 1} participants
                  </span>
                </div>
              </div>

              {/* Pricing itemization */}
              <div className="pt-2 border-t border-slate-200 space-y-1 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Trip Activation License</span>
                  <span className="font-medium text-slate-900">₹10.00</span>
                </div>
                <div className="flex justify-between text-slate-500 text-[11px]">
                  <span>GST / Processing</span>
                  <span className="text-emerald-700 font-medium">Included (₹0 Extra)</span>
                </div>
                <div className="flex justify-between text-slate-900 font-bold text-sm pt-1 border-t border-slate-200/60">
                  <span>Total Amount Due</span>
                  <span className="text-slate-950 font-extrabold text-base">₹10.00</span>
                </div>
              </div>
            </div>

            {/* Payment Method Selector Tabs */}
            <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPaymentMethod('upi_qr')}
                className={`flex-1 py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  paymentMethod === 'upi_qr'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <QrCode className="w-3.5 h-3.5 text-emerald-600" />
                <span>My UPI QR Code (Direct)</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('razorpay')}
                className={`flex-1 py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  paymentMethod === 'razorpay'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5 text-indigo-600" />
                <span>Razorpay Gateway</span>
              </button>
            </div>

            {/* PAYMENT METHOD 1: Direct UPI QR Code (Default & Recommended) */}
            {paymentMethod === 'upi_qr' && (
              <div className="space-y-3">
                {/* Receiver UPI Info Box */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">Receiver UPI ID / VPA:</span>
                    <button
                      type="button"
                      onClick={() => setEditingReceiverUpi(!editingReceiverUpi)}
                      className="text-[11px] text-indigo-600 hover:text-indigo-800 font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>{editingReceiverUpi ? 'Done' : 'Change QR UPI ID'}</span>
                    </button>
                  </div>

                  {editingReceiverUpi ? (
                    <div className="space-y-1">
                      <input
                        type="text"
                        value={customReceiverUpi}
                        onChange={(e) => setCustomReceiverUpi(e.target.value)}
                        placeholder="e.g. yourname@okaxis or yourname@paytm"
                        className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-slate-900"
                      />
                      <p className="text-[10px] text-slate-500">
                        Enter the UPI ID where you want to receive the ₹10 fee.
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between bg-white px-3 py-1.5 rounded-lg border border-slate-200 font-mono text-xs font-bold text-slate-900">
                      <span>{effectiveUpiId}</span>
                      <button
                        type="button"
                        onClick={handleCopyUpi}
                        className="text-slate-500 hover:text-slate-900 p-1 rounded-sm hover:bg-slate-100 transition-colors cursor-pointer"
                        title="Copy UPI ID"
                      >
                        {copiedUpi ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {/* QR Code and Scan Instruction */}
                <div className="flex flex-col sm:flex-row items-center gap-4 bg-slate-50/60 p-3 rounded-xl border border-slate-200">
                  {qrCodeDataUrl && (
                    <div className="p-2 bg-white rounded-lg border border-slate-200 shadow-2xs shrink-0">
                      <img
                        src={qrCodeDataUrl}
                        alt="Scan UPI QR Code to pay ₹10"
                        className="w-32 h-32 object-contain"
                      />
                    </div>
                  )}
                  <div className="space-y-1.5 text-xs text-slate-600 flex-1">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-emerald-600" />
                      <span>Scan & Pay ₹10</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      1. Open <strong>GPay, PhonePe, Paytm, or BHIM</strong> on your phone.
                      <br />
                      2. Scan the QR code or transfer to <strong>{effectiveUpiId}</strong>.
                      <br />
                      3. Enter the <strong>12-digit UTR / Ref No.</strong> below to activate your trip.
                    </p>

                    {/* Direct mobile app link */}
                    <a
                      href={upiPayUrl}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold rounded-lg transition-colors shadow-2xs mt-1"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>Open UPI App on Phone</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                {/* UTR Reference Form */}
                <form onSubmit={handleVerifyUpiPayment} className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      12-Digit UPI Reference Number (UTR) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value.replace(/[^0-9a-zA-Z]/g, ''))}
                      placeholder="e.g. 412389745612"
                      maxLength={18}
                      className="w-full px-3 py-2 text-sm font-mono tracking-wider bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-colors"
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                      Found in payment details after sending ₹10 in your UPI app.
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => setStep(2)}
                      className="py-2 px-3 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors disabled:opacity-40"
                    >
                      Back to Friends
                    </button>
                    <button
                      type="submit"
                      disabled={loading || !utrNumber.trim()}
                      className="py-2.5 px-6 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
                    >
                      <Lock className="w-3.5 h-3.5 text-emerald-400" />
                      {loading ? 'Verifying Reference...' : 'Verify UTR & Create Trip'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* PAYMENT METHOD 2: Razorpay Gateway */}
            {paymentMethod === 'razorpay' && (
              <div className="space-y-4">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">Razorpay Merchant Gateway</span>
                    {razorpayConfigured ? (
                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-md border border-emerald-200">
                        Configured
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 bg-amber-50 text-amber-700 text-[10px] font-bold rounded-md border border-amber-200">
                        Requires Merchant Keys
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Accepts credit/debit cards, net banking, and merchant UPI via Razorpay Checkout.
                  </p>
                  {!razorpayConfigured && (
                    <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-800">
                      💡 If you haven&apos;t set up a Razorpay merchant account yet, please use the <strong>&ldquo;My UPI QR Code&rdquo;</strong> tab above to receive ₹10 directly into your personal bank account.
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => setStep(2)}
                    className="py-2 px-3 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors disabled:opacity-40"
                  >
                    Back to Friends
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handlePayViaRazorpay}
                    className="py-2.5 px-6 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
                  >
                    <Lock className="w-3.5 h-3.5 text-emerald-400" />
                    {loading ? (
                      <span>
                        {paymentStatus === 'verifying'
                          ? 'Verifying Signature...'
                          : paymentStatus === 'opened'
                          ? 'Waiting for Razorpay...'
                          : 'Connecting Gateway...'}
                      </span>
                    ) : (
                      <span>Pay ₹10 with Razorpay</span>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Guarantees */}
            <div className="flex items-center gap-2 text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                One-time ₹10 activation. Reopening, viewing, or editing this trip is <strong>100% free forever</strong>.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
