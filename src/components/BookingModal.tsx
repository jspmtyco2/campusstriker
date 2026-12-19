import React, { useEffect, useState } from 'react';
import { Banknote, CheckCircle2, Download, ShieldCheck, X } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  getGuestProfile,
  getOrCreateGuestId,
  saveGuestProfile,
  saveLocalBooking,
} from '../lib/guestPlayer';
import { downloadBookingReceipt } from '../lib/receiptDownload';
import {
  formatCurrency,
  formatIndianPhoneDisplay,
  formatMatchDate,
  generateConfirmationCode,
  generatePaymentReference,
  normalizeIndianPhone,
  sanitizeDisplayName,
} from '../lib/validation';
import {
  PLAYING_ROLES,
  type CricketMatch,
  type MatchBooking,
  type PlayingRole,
} from '../types/cricket';

interface BookingModalProps {
  match: CricketMatch | null;
  onClose: () => void;
  onBooked: (booking: MatchBooking) => void;
}

const CHECK_IN_PAYMENT_METHOD = 'Pay at Check-in / At Ground' as const;

export const BookingModal: React.FC<BookingModalProps> = ({ match, onClose, onBooked }) => {
  const { user, isVerified, profile, privateContact } = useAuth();

  const [playerNameInput, setPlayerNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [playingRole, setPlayingRole] = useState<PlayingRole | ''>('');
  const [acceptedGroundPayment, setAcceptedGroundPayment] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<MatchBooking | null>(null);

  useEffect(() => {
    if (!match) return;
    const savedGuest = getGuestProfile();
    setPlayerNameInput(profile?.displayName || savedGuest.displayName || user?.displayName || '');
    const savedPhone = privateContact?.phone || savedGuest.phone || '';
    setPhoneInput(savedPhone.replace(/^\+91/, ''));
    setPlayingRole('');
    setAcceptedGroundPayment(false);
    setErrorMsg(null);
    setConfirmedBooking(null);
  }, [match, profile?.displayName, privateContact?.phone, user?.displayName]);

  if (!match) return null;

  const activePlayerUid = user && isVerified ? user.uid : getOrCreateGuestId();
  const spotsLeft = Math.max(0, match.maxSlots - match.slotsFilled);
  const normalizedPhone = normalizeIndianPhone(phoneInput);
  const isNameValid = playerNameInput.trim().length >= 2;
  const isAllDetailsComplete = Boolean(
    isNameValid && normalizedPhone && playingRole && acceptedGroundPayment
  );

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (match.status !== 'open' || spotsLeft <= 0) {
      setErrorMsg('This match is no longer open for booking.');
      return;
    }

    if (!isNameValid) {
      setErrorMsg('Please enter your Full Player Name (at least 2 characters).');
      return;
    }

    if (!normalizedPhone) {
      setErrorMsg(
        'Please enter a valid 10-digit Indian Mobile Number starting with 6, 7, 8, or 9.'
      );
      return;
    }

    if (!playingRole) {
      setErrorMsg('Please select your Playing Role before submitting your match request.');
      return;
    }

    if (!acceptedGroundPayment) {
      setErrorMsg('Please confirm the Pay at Check-in / At Ground payment option to continue.');
      return;
    }

    const bookingId = `${match.id}_${activePlayerUid}`;
    const confirmationCode = generateConfirmationCode();
    const paymentReference = generatePaymentReference(CHECK_IN_PAYMENT_METHOD);
    const playerName = sanitizeDisplayName(playerNameInput, '');
    if (playerName.length < 2) {
      setErrorMsg('Please enter a valid Player Name (at least 2 characters).');
      return;
    }

    setSubmitting(true);
    try {
      saveGuestProfile({
        displayName: playerName,
        phone: normalizedPhone,
        playingRole,
      });

      const nextSlotsFilled = match.slotsFilled + 1;
      const nextMatchStatus = nextSlotsFilled >= match.maxSlots ? 'full' : 'open';

      const batch = writeBatch(db);
      const bookingRef = doc(db, 'bookings', bookingId);
      const matchRef = doc(db, 'matches', match.id);

      batch.set(bookingRef, {
        matchId: match.id,
        matchTitle: match.title,
        matchDate: match.matchDate,
        startTime: match.startTime,
        venue: match.venue,
        format: match.format,
        playerUid: activePlayerUid,
        playerName,
        playerPhone: normalizedPhone,
        playingRole,
        feeAmount: match.feeAmount,
        currency: 'INR',
        paymentMethod: CHECK_IN_PAYMENT_METHOD,
        paymentStatus: 'pending',
        paymentReference,
        confirmationCode,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(matchRef, {
        slotsFilled: nextSlotsFilled,
        status: nextMatchStatus,
        lastBookingId: bookingId,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      const completed: MatchBooking = {
        id: bookingId,
        matchId: match.id,
        matchTitle: match.title,
        matchDate: match.matchDate,
        startTime: match.startTime,
        venue: match.venue,
        format: match.format,
        playerUid: activePlayerUid,
        playerName,
        playerPhone: normalizedPhone,
        playingRole,
        feeAmount: match.feeAmount,
        currency: 'INR',
        paymentMethod: CHECK_IN_PAYMENT_METHOD,
        paymentStatus: 'pending',
        paymentReference,
        confirmationCode,
        status: 'pending',
      };

      saveLocalBooking(completed);
      setConfirmedBooking(completed);
      onBooked(completed);
      downloadBookingReceipt(completed);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes('permission')) {
        setErrorMsg(
          'Unable to complete booking. You may already have an active or cancelled booking for this match, or the final slot was just claimed.'
        );
      } else {
        handleFirestoreError(error, OperationType.WRITE, `bookings/${match.id}_${activePlayerUid}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111C18]/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#E3E7E4] max-h-[92vh] overflow-y-auto">
        <div className="sm:hidden w-10 h-1.5 bg-[#D4DCD7] rounded-full mx-auto mt-3" />

        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-[#E3E7E4]">
          <div>
            <p className="text-xs font-medium text-[#52605A]">
              {match.operationType ? `${match.operationType} · ` : ''}
              {match.format}
              {match.overs ? ` · ${match.overs} Overs` : ''} · {formatMatchDate(match.matchDate)} ·{' '}
              {match.startTime}
            </p>
            <h2
              id="booking-modal-title"
              className="font-display text-3xl font-bold text-[#111C18] tracking-tight mt-0.5"
            >
              {confirmedBooking ? 'Slot Requested & Pass Ready' : 'Reserve Your Playing Slot'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking checkout"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#52605A] hover:text-[#111C18] hover:bg-[#F1F4F2] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmedBooking ? (
          <div className="p-6 space-y-5">
            <div className="rounded-xl bg-[#ECFDF3] border border-[#ABEFC6] p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#067647] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[#067647]">
                  Match Pass downloaded for {confirmedBooking.playerName}
                </p>
                <p className="text-xs text-[#067647]/90 mt-1">
                  Your slot request for {confirmedBooking.matchTitle} is sent to Club Admin for
                  approval. Pay {formatCurrency(confirmedBooking.feeAmount)} INR at Check-in / At
                  Ground before toss.
                </p>
              </div>
            </div>

            <div className="border border-[#E3E7E4] rounded-xl divide-y divide-[#E3E7E4] text-sm">
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#52605A]">Player Name</span>
                <span className="font-semibold text-[#111C18]">{confirmedBooking.playerName}</span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#52605A]">Indian Mobile No.</span>
                <span className="font-mono font-semibold text-[#111C18] tabular-nums">
                  {formatIndianPhoneDisplay(confirmedBooking.playerPhone)}
                </span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#52605A]">Check-in Code</span>
                <span className="font-mono font-semibold text-[#111C18] tabular-nums">
                  {confirmedBooking.confirmationCode}
                </span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#52605A]">Selected Role</span>
                <span className="font-medium text-[#111C18]">{confirmedBooking.playingRole}</span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#52605A]">Payment Option</span>
                <span className="font-semibold text-[#0E5A3B]">
                  {formatCurrency(confirmedBooking.feeAmount)} INR · Pay at Check-in / At Ground
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => downloadBookingReceipt(confirmedBooking)}
                className="flex-1 min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Download Match Pass
              </button>
              <button
                type="button"
                onClick={onClose}
                className="sm:w-32 min-h-[48px] px-5 py-3 text-sm font-semibold text-[#111C18] bg-[#F1F4F2] hover:bg-[#E3E7E4] rounded-xl transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirmBooking} className="p-6 space-y-5" noValidate>
            <div className="rounded-xl bg-[#F7F8F6] border border-[#E3E7E4] p-4 space-y-1.5">
              <p className="text-sm font-semibold text-[#111C18]">{match.title}</p>
              <p className="text-xs text-[#52605A]">
                {match.venue} · Captain: {match.captainName}
              </p>
              <div className="flex items-center justify-between pt-2 text-xs font-mono tabular-nums">
                <span className="text-[#52605A]">
                  Availability: {spotsLeft} of {match.maxSlots} spots open
                </span>
                <span className="text-sm font-semibold text-[#111C18]">
                  Match Fee: {formatCurrency(match.feeAmount)} INR
                </span>
              </div>
            </div>

            <p className="text-xs font-semibold text-[#0E5A3B]">
              All details below are compulsory to submit your match request.
            </p>

            <div>
              <label className="block text-xs font-semibold text-[#111C18] mb-1.5">
                Player Full Name <span className="text-[#B42318]">*</span>
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={playerNameInput}
                onChange={(e) => setPlayerNameInput(e.target.value)}
                placeholder="Enter your full name"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C18] mb-1.5">
                Indian Mobile Number (+91) <span className="text-[#B42318]">*</span>
              </label>
              <div className="flex items-stretch">
                <span className="inline-flex items-center px-3.5 text-sm font-mono font-semibold text-[#111C18] bg-[#F1F4F2] border border-r-0 border-[#D4DCD7] rounded-l-xl select-none">
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={10}
                  value={phoneInput}
                  onChange={(e) => {
                    const onlyDigits = e.target.value.replace(/\D/g, '').slice(0, 10);
                    setPhoneInput(onlyDigits);
                  }}
                  placeholder="10-digit mobile no (e.g. 9876543210)"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4DCD7] rounded-r-xl focus:outline-none focus:border-[#0E5A3B]"
                />
              </div>
              {phoneInput.length > 0 && !normalizedPhone && (
                <p className="mt-1 text-[11px] text-[#B42318]">
                  Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C18] mb-2">
                Select Your Playing Role <span className="text-[#B42318]">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {PLAYING_ROLES.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setPlayingRole(role)}
                    className={`min-h-[44px] px-3 py-2 text-sm font-medium rounded-xl border transition-colors whitespace-nowrap ${
                      playingRole === role
                        ? 'border-[#0E5A3B] bg-[#0E5A3B]/10 text-[#0E5A3B] font-semibold'
                        : 'border-[#E3E7E4] bg-white text-[#52605A] hover:border-[#B8C4BD]'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C18] mb-2">
                Payment Option <span className="text-[#B42318]">*</span>
              </label>
              <div className="rounded-xl border border-[#0E5A3B] bg-[#0E5A3B]/5 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Banknote className="w-5 h-5 text-[#0E5A3B] shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-[#111C18]">
                        Pay at Check-in / At Ground
                      </p>
                      <p className="text-xs text-[#52605A]">
                        No online or QR payment needed now. Pay directly at ground check-in.
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#0E5A3B] tabular-nums shrink-0">
                    {formatCurrency(match.feeAmount)}
                  </span>
                </div>

                <label className="flex items-start gap-2.5 pt-2 border-t border-[#D4DCD7] cursor-pointer text-xs text-[#111C18]">
                  <input
                    type="checkbox"
                    checked={acceptedGroundPayment}
                    onChange={(e) => setAcceptedGroundPayment(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#0E5A3B] rounded shrink-0"
                  />
                  <span>
                    I confirm my details are accurate and I will pay{' '}
                    <strong>{formatCurrency(match.feeAmount)} INR at Check-in / At Ground</strong>.
                  </span>
                </label>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl bg-[#FEF3F2] border border-[#FECDCA] px-4 py-3 text-xs text-[#B42318]"
              >
                {errorMsg}
              </div>
            )}

            <div className="flex items-center gap-2 text-xs text-[#52605A]">
              <ShieldCheck className="w-4 h-4 text-[#0E5A3B] shrink-0" />
              <span>
                Your Match Pass with your Name, Mobile No., and Check-in Code downloads automatically
                on submit.
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className={`w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-white rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50 ${
                isAllDetailsComplete
                  ? 'bg-[#0E5A3B] hover:bg-[#0A462D]'
                  : 'bg-[#52605A] hover:bg-[#32403A]'
              }`}
            >
              {submitting
                ? 'Submitting Match Request...'
                : `Submit Match Request · Pay ${formatCurrency(match.feeAmount)} at Check-in`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
