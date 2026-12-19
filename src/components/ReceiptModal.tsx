import React from 'react';
import { Download, Printer, X } from 'lucide-react';
import { downloadBookingReceipt } from '../lib/receiptDownload';
import { formatCurrency, formatIndianPhoneDisplay, formatMatchDate } from '../lib/validation';
import type { MatchBooking } from '../types/cricket';

interface ReceiptModalProps {
  booking: MatchBooking | null;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ booking, onClose }) => {
  if (!booking) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111C18]/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E3E7E4] overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-[#D4DCD7] rounded-full mx-auto mt-3" />

        <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-[#E3E7E4]">
          <div>
            <p className="text-xs font-medium text-[#52605A]">Campus Striker Match Pass</p>
            <h2
              id="receipt-modal-title"
              className="font-display text-3xl font-bold text-[#111C18] tracking-tight"
            >
              Payment Receipt
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#52605A] hover:text-[#111C18] hover:bg-[#F1F4F2]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="rounded-xl bg-[#111C18] text-white p-5 flex items-center justify-between">
            <div>
              <p className="text-xs text-white/70">Check-in Code</p>
              <p className="font-mono text-2xl font-semibold tracking-wider tabular-nums mt-0.5">
                {booking.confirmationCode}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-white/70">Status</p>
              <p className="text-sm font-semibold capitalize mt-0.5">{booking.status}</p>
            </div>
          </div>

          <div className="border border-[#E3E7E4] rounded-xl divide-y divide-[#E3E7E4] text-sm">
            <div className="flex justify-between gap-4 px-4 py-3">
              <span className="text-[#52605A]">Player Name</span>
              <span className="font-semibold text-[#111C18] text-right">
                {booking.playerName} · {booking.playingRole}
              </span>
            </div>
            {booking.playerPhone && (
              <div className="flex justify-between gap-4 px-4 py-3">
                <span className="text-[#52605A]">Indian Mobile No.</span>
                <span className="font-mono font-semibold text-[#111C18] tabular-nums text-right">
                  {formatIndianPhoneDisplay(booking.playerPhone)}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-4 px-4 py-3">
              <span className="text-[#52605A]">Fixture</span>
              <span className="font-semibold text-[#111C18] text-right">{booking.matchTitle}</span>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <span className="text-[#52605A]">Date &amp; Time</span>
              <span className="font-mono text-xs text-[#111C18] tabular-nums text-right">
                {formatMatchDate(booking.matchDate)} · {booking.startTime}
              </span>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <span className="text-[#52605A]">Venue</span>
              <span className="text-[#111C18] text-right">{booking.venue}</span>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <span className="text-[#52605A]">Payment Option</span>
              <span className="text-[#111C18]">Pay at Check-in / At Ground</span>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <span className="text-[#52605A]">Pass Reference</span>
              <span className="font-mono text-xs text-[#111C18] tabular-nums">
                {booking.paymentReference}
              </span>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3 bg-[#F7F8F6]">
              <span className="font-semibold text-[#111C18]">
                {booking.paymentStatus === 'refunded'
                  ? 'Slot Cancelled'
                  : booking.paymentStatus === 'paid'
                    ? 'Total Paid at Ground'
                    : 'Due at Check-in / Ground'}
              </span>
              <span className="font-mono font-semibold text-[#0E5A3B] tabular-nums">
                {formatCurrency(booking.feeAmount)} INR
              </span>
            </div>
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => downloadBookingReceipt(booking)}
              className="flex-1 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Download PNG
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] px-4 py-2.5 text-sm font-semibold text-[#111C18] bg-[#F1F4F2] hover:bg-[#E3E7E4] rounded-xl transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
