import React, { useMemo, useState } from 'react';
import { Calendar, MapPin, Receipt, ShieldAlert } from 'lucide-react';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { type AuthPortal } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { saveLocalBooking } from '../lib/guestPlayer';
import {
  formatCurrency,
  formatIndianPhoneDisplay,
  formatMatchDate,
  getTodayIsoDate,
} from '../lib/validation';
import type { CricketMatch, MatchBooking, NavTab } from '../types/cricket';
import { ReceiptModal } from './ReceiptModal';

interface BookingsViewProps {
  bookings: MatchBooking[];
  loading: boolean;
  onRefreshAll: () => Promise<void>;
  onOpenAuth: (portal: AuthPortal, mode?: 'signin' | 'signup') => void;
  onNavigate: (tab: NavTab) => void;
  onNotify: (msg: string) => void;
}

export const BookingsView: React.FC<BookingsViewProps> = ({
  bookings,
  loading,
  onRefreshAll,
  onNavigate,
  onNotify,
}) => {
  const [tab, setTab] = useState<'upcoming' | 'history'>('upcoming');
  const [receiptBooking, setReceiptBooking] = useState<MatchBooking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<MatchBooking | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const today = getTodayIsoDate();

  const { upcoming, history, totalPaid } = useMemo(() => {
    const up: MatchBooking[] = [];
    const hist: MatchBooking[] = [];
    let paid = 0;

    for (const b of bookings) {
      if (b.paymentStatus === 'paid') {
        paid += b.feeAmount;
      }
      if ((b.status === 'confirmed' || b.status === 'pending') && b.matchDate >= today) {
        up.push(b);
      } else {
        hist.push(b);
      }
    }

    up.sort((a, b) => a.matchDate.localeCompare(b.matchDate));
    hist.sort((a, b) => b.matchDate.localeCompare(a.matchDate));

    return { upcoming: up, history: hist, totalPaid: paid };
  }, [bookings, today]);

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const matchRef = doc(db, 'matches', cancelTarget.matchId);
      const matchSnap = await getDoc(matchRef);
      if (!matchSnap.exists()) {
        throw new Error('Associated match document not found.');
      }
      const matchData = matchSnap.data() as Omit<CricketMatch, 'id'>;
      const nextSlotsFilled = Math.max(0, matchData.slotsFilled - 1);

      const batch = writeBatch(db);
      batch.update(doc(db, 'bookings', cancelTarget.id), {
        status: 'cancelled',
        paymentStatus: 'refunded',
        updatedAt: serverTimestamp(),
      });
      batch.update(matchRef, {
        slotsFilled: nextSlotsFilled,
        status: 'open',
        lastBookingId: cancelTarget.id,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      saveLocalBooking({
        ...cancelTarget,
        status: 'cancelled',
        paymentStatus: 'refunded',
      });
      setCancelTarget(null);
      await onRefreshAll();
      onNotify('Booking cancelled and slot released. Refund logged in your history.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${cancelTarget.id}`);
    } finally {
      setCancelling(false);
    }
  };

  const visibleList = tab === 'upcoming' ? upcoming : history;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/15">
        <div>
          <p className="text-xs font-medium text-[#FDBA74]">
            Private Player Ledger · Strictly Owner-Only Access
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-white tracking-tight mt-1">
            My Bookings &amp; Match History
          </h1>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('matches')}
          className="min-h-[44px] px-5 py-2.5 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          Book Another Match
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E3E7E4] rounded-xl p-5">
          <p className="text-xs text-[#52605A]">Upcoming Confirmed Matches</p>
          <p className="font-mono text-3xl font-semibold text-[#0E5A3B] tabular-nums mt-1">
            {upcoming.length}
          </p>
        </div>
        <div className="bg-white border border-[#E3E7E4] rounded-xl p-5">
          <p className="text-xs text-[#52605A]">Completed &amp; Past History</p>
          <p className="font-mono text-3xl font-semibold text-[#111C18] tabular-nums mt-1">
            {history.length}
          </p>
        </div>
        <div className="bg-white border border-[#E3E7E4] rounded-xl p-5">
          <p className="text-xs text-[#52605A]">Active Match Fees Paid</p>
          <p className="font-mono text-3xl font-semibold text-[#111C18] tabular-nums mt-1">
            {formatCurrency(totalPaid)}
          </p>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-white/10 border border-white/15 rounded-xl">
        <button
          type="button"
          onClick={() => setTab('upcoming')}
          className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            tab === 'upcoming'
              ? 'bg-white text-[#111C18] shadow-xs'
              : 'text-slate-200 hover:text-white'
          }`}
        >
          Upcoming Matches ({upcoming.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            tab === 'history'
              ? 'bg-white text-[#111C18] shadow-xs'
              : 'text-slate-200 hover:text-white'
          }`}
        >
          Booking History ({history.length})
        </button>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="bg-white border border-[#E3E7E4] rounded-2xl h-32 animate-pulse"
            />
          ))}
        </div>
      ) : visibleList.length === 0 ? (
        <div className="bg-white border border-[#E3E7E4] rounded-2xl p-8 sm:p-12 text-center">
          <h2 className="font-display text-2xl font-bold text-[#111C18]">
            {tab === 'upcoming' ? 'No Upcoming Matches Booked' : 'No Past Bookings Yet'}
          </h2>
          <p className="mt-2 text-sm text-[#52605A]">
            {tab === 'upcoming'
              ? 'Browse the upcoming fixtures calendar to reserve your spot with the Campus Striker squad.'
              : 'Your completed and cancelled match receipts will automatically appear here.'}
          </p>
          {tab === 'upcoming' && (
            <button
              type="button"
              onClick={() => onNavigate('matches')}
              className="mt-5 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors"
            >
              Browse Fixtures
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {visibleList.map((booking) => (
            <div
              key={booking.id}
              className="bg-white border border-[#E3E7E4] rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#52605A]">
                  <span className="font-semibold text-[#0E5A3B]">{booking.format}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-[#111C18] tabular-nums">
                    Code: {booking.confirmationCode}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      booking.status === 'cancelled' || booking.status === 'rejected'
                        ? 'text-[#B42318] font-semibold'
                        : booking.status === 'pending'
                          ? 'text-[#B45309] font-semibold'
                          : 'text-[#0E5A3B] font-semibold'
                    }
                  >
                    Status:{' '}
                    {booking.status === 'pending'
                      ? 'Pending Admin Approval'
                      : booking.status === 'confirmed'
                        ? 'Accepted by Admin'
                        : booking.status === 'rejected'
                          ? 'Declined by Admin'
                          : booking.status === 'completed'
                            ? 'Completed'
                            : 'Cancelled'}{' '}
                    ({booking.paymentStatus === 'paid'
                      ? 'Paid at Ground'
                      : booking.paymentStatus === 'refunded'
                        ? 'Released'
                        : 'Pay at Check-in / Ground'}
                    )
                  </span>
                </div>

                <h3 className="font-display text-2xl font-bold text-[#111C18] tracking-tight">
                  {booking.matchTitle}
                </h3>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#52605A]">
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[#111C18]">
                    <Calendar className="w-3.5 h-3.5 text-[#0E5A3B]" />
                    {formatMatchDate(booking.matchDate)} · {booking.startTime}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#0E5A3B]" />
                    {booking.venue}
                  </span>
                  <span>Role: {booking.playingRole}</span>
                  {booking.playerPhone && (
                    <span className="font-mono tabular-nums">
                      Mobile: {formatIndianPhoneDisplay(booking.playerPhone)}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 pt-4 lg:pt-0 border-t lg:border-t-0 border-[#E3E7E4]">
                <div className="mr-2">
                  <p className="text-[11px] text-[#52605A]">Pay at Check-in / At Ground</p>
                  <p className="font-mono text-lg font-semibold text-[#111C18] tabular-nums">
                    {formatCurrency(booking.feeAmount)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setReceiptBooking(booking)}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-[#111C18] bg-[#F1F4F2] hover:bg-[#E3E7E4] rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  Receipt
                </button>

                {(booking.status === 'confirmed' || booking.status === 'pending') &&
                  booking.matchDate >= today && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(booking)}
                      className="min-h-[44px] px-4 py-2 text-xs font-semibold text-[#B42318] bg-[#FEF3F2] hover:bg-[#FEE4E2] rounded-xl transition-colors whitespace-nowrap"
                    >
                      Cancel Slot
                    </button>
                  )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ReceiptModal booking={receiptBooking} onClose={() => setReceiptBooking(null)} />

      {/* Safe In-App Cancellation Confirmation Dialog */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111C18]/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full bg-white border border-[#E3E7E4] rounded-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-[#B42318] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display text-2xl font-bold text-[#111C18]">
                  Cancel Playing Slot?
                </h2>
                <p className="mt-1.5 text-sm text-[#52605A] leading-relaxed">
                  Cancelling releases your spot in{' '}
                  <span className="font-semibold text-[#111C18]">{cancelTarget.matchTitle}</span>{' '}
                  for another player ({formatCurrency(cancelTarget.feeAmount)} fee cancelled). This
                  action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setCancelTarget(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-[#111C18] bg-[#F1F4F2] hover:bg-[#E3E7E4] rounded-xl"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={() => void handleConfirmCancel()}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#B42318] hover:bg-[#912018] rounded-xl disabled:opacity-60"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
