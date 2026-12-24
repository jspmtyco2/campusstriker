import React, { useEffect, useState } from 'react';
import { Bell, Calendar, CheckCircle2, Clock, Send, X } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  addLocalServiceRequestId,
  getGuestProfile,
  getOrCreateGuestId,
  saveGuestProfile,
} from '../lib/guestPlayer';
import { futureIsoDate } from '../lib/starterData';
import {
  clampString,
  generateSafeId,
  normalizeIndianPhone,
  sanitizeDisplayName,
} from '../lib/validation';
import { BLUEPRINT_LIMITS } from '../types/cricket';

interface BookNetsModalProps {
  open: boolean;
  onClose: () => void;
  onRequestCreated: () => Promise<void> | void;
  onNotify: (msg: string) => void;
}

const NET_TYPES = [
  'Red Leather Ball Net',
  'White Leather Ball Net',
  'Tennis Ball Net',
  'Astro Turf Lane',
] as const;

const TIME_SLOTS = [
  '6:00 AM – 8:00 AM',
  '8:00 AM – 10:00 AM',
  '4:00 PM – 6:00 PM',
  '6:00 PM – 8:00 PM',
  '8:00 PM – 10:00 PM',
] as const;

const DURATIONS = [
  '1 Hour · 1–2 Players',
  '1 Hour · 3–6 Players',
  '2 Hours · Small Group',
  '2 Hours · Full Squad',
] as const;

export const BookNetsModal: React.FC<BookNetsModalProps> = ({
  open,
  onClose,
  onRequestCreated,
  onNotify,
}) => {
  const { user, isVerified, profile } = useAuth();

  const [playerName, setPlayerName] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [netType, setNetType] = useState<string>(NET_TYPES[0]);
  const [timeSlot, setTimeSlot] = useState<string>(TIME_SLOTS[0]);
  const [duration, setDuration] = useState<string>(DURATIONS[0]);
  const [preferredDate, setPreferredDate] = useState(futureIsoDate(1));
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>('unsupported');

  useEffect(() => {
    if (!open) return;
    const guest = getGuestProfile();
    setPlayerName(profile?.displayName || guest.displayName || '');
    setPhoneInput((guest.phone || '').replace(/^\+91/, ''));
    setPreferredDate(futureIsoDate(1));
    setNote('');
    setErrorMsg(null);
    setSubmitted(false);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPerm(Notification.permission);
    } else {
      setNotifPerm('unsupported');
    }
  }, [open, profile]);

  if (!open) return null;

  const handleEnableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const res = await Notification.requestPermission();
      setNotifPerm(res);
      if (res === 'granted') {
        onNotify('Notifications enabled! You will be alerted when Admin accepts.');
      }
    } catch {
      // ignore unsupported permission prompt
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const safeName = sanitizeDisplayName(playerName, '');
    if (playerName.trim().length < 2) {
      setErrorMsg('Please enter your Player or Team Name (at least 2 characters).');
      return;
    }

    const normalizedPhone = normalizeIndianPhone(phoneInput);
    if (!normalizedPhone) {
      setErrorMsg(
        'Please enter a valid 10-digit Indian Mobile Number starting with 6, 7, 8, or 9.'
      );
      return;
    }

    if (!BLUEPRINT_LIMITS.dateRegex.test(preferredDate)) {
      setErrorMsg('Please choose a valid preferred date.');
      return;
    }

    const summaryParts = [`${netType}`, `${timeSlot}`, `${duration}`];
    const trimmedNote = note.trim();
    const combinedDetails = clampString(
      trimmedNote ? `${summaryParts.join(' · ')} | ${trimmedNote}` : summaryParts.join(' · '),
      BLUEPRINT_LIMITS.serviceDetails.max
    );

    setSubmitting(true);
    const requestId = generateSafeId('net');
    const activeUid = user && isVerified ? user.uid : getOrCreateGuestId();
    const finalName = safeName || 'Campus Player';
    saveGuestProfile({ displayName: finalName, phone: normalizedPhone });

    try {
      await setDoc(doc(db, 'serviceRequests', requestId), {
        uid: activeUid,
        playerName: finalName,
        playerPhone: normalizedPhone,
        serviceType: 'Book a Nets',
        location: '',
        preferredDate,
        details: combinedDetails,
        status: 'pending',
        reviewedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      addLocalServiceRequestId(requestId);
      setSubmitted(true);
      await onRequestCreated();
      onNotify('Wait for Admin to accept your request.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `serviceRequests/${requestId}`);
      setErrorMsg('Unable to submit net booking right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#081526]/70 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-nets-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#E3E7E4] max-h-[92vh] overflow-y-auto">
        <div className="sm:hidden w-10 h-1.5 bg-[#D4DCD7] rounded-full mx-auto mt-3" />

        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-[#E3E7E4]">
          <div>
            <p className="text-xs font-semibold text-[#F97316]">
              Campus Striker · Practice Nets
            </p>
            <h2
              id="book-nets-title"
              className="font-display text-3xl font-bold text-[#111C18] tracking-tight mt-0.5"
            >
              Book a Nets
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Book a Nets modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#52605A] hover:text-[#111C18] hover:bg-[#F1F4F2] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submitted ? (
          <div className="p-6 space-y-5">
            <div className="rounded-2xl bg-[#0E5A3B]/8 border border-[#0E5A3B]/20 p-5 flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#0E5A3B] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#111C18]">
                  Wait for Admin to accept your request
                </p>
                <p className="text-xs text-[#32403A] leading-relaxed">
                  Your net booking request has been sent to Club Admin. Please wait for Admin to
                  accept your request.
                </p>
              </div>
            </div>

            {notifPerm === 'default' && (
              <button
                type="button"
                onClick={() => void handleEnableBrowserAlerts()}
                className="w-full min-h-[44px] px-4 py-2.5 text-xs font-semibold text-[#0E5A3B] bg-[#F1F4F2] hover:bg-[#E3E7E4] rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Bell className="w-4 h-4" />
                Enable Browser Alerts for Acceptance
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[46px] px-5 py-3 text-sm font-semibold text-white bg-[#111C18] hover:bg-[#23352E] rounded-xl transition-colors"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <p className="text-xs text-[#52605A] leading-relaxed">
              Submit your practice net booking below and wait for Admin to accept your request.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#52605A] mb-1">
                  Player / Team Name <span className="text-[#B42318]">*</span>
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#52605A] mb-1">
                  Indian Mobile No (+91) <span className="text-[#B42318]">*</span>
                </label>
                <div className="flex items-stretch">
                  <span className="inline-flex items-center px-3 text-xs font-mono font-semibold text-[#111C18] bg-[#F1F4F2] border border-r-0 border-[#D4DCD7] rounded-l-xl select-none">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={10}
                    value={phoneInput}
                    onChange={(e) =>
                      setPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    placeholder="10-digit mobile no"
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4DCD7] rounded-r-xl focus:outline-none focus:border-[#0E5A3B]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#52605A] mb-1">
                  Net / Ball Type
                </label>
                <select
                  value={netType}
                  onChange={(e) => setNetType(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
                >
                  {NET_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#52605A] mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Time Slot
                  </span>
                </label>
                <select
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#52605A] mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    Preferred Date <span className="text-[#B42318]">*</span>
                  </span>
                </label>
                <input
                  type="date"
                  required
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#52605A] mb-1">
                  Duration &amp; Players
                </label>
                <select
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
                >
                  {DURATIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#52605A] mb-1">
                Extra Note (Optional, {note.length}/200)
              </label>
              <input
                type="text"
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Need bowling machine or 2 side-by-side lanes"
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
              />
            </div>

            {errorMsg && (
              <p role="alert" className="text-xs text-[#B42318]">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Sending Net Booking...' : 'Send Book a Nets Request'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
