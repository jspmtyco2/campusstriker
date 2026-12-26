import React, { useMemo, useState } from 'react';
import { Calendar, MapPin, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { FOUNDER_NAME } from '../lib/firebase';
import { formatCurrency, formatMatchDate } from '../lib/validation';
import {
  MATCH_FORMATS,
  type CricketMatch,
  type MatchBooking,
  type MatchFormat,
  type NavTab,
} from '../types/cricket';
import { ResilientImage } from './ResilientImage';

interface MatchesViewProps {
  matches: CricketMatch[];
  loading: boolean;
  userBookingsByMatch: Record<string, MatchBooking>;
  onSelectBookMatch: (match: CricketMatch) => void;
  onNavigate: (tab: NavTab) => void;
}

export const MatchesView: React.FC<MatchesViewProps> = ({
  matches,
  loading,
  userBookingsByMatch,
  onSelectBookMatch,
  onNavigate,
}) => {
  const { isAdmin } = useAuth();
  const [formatFilter, setFormatFilter] = useState<'All' | MatchFormat>('All');

  const availableMatches = useMemo(() => {
    return matches.filter((m) => m.status === 'open' && m.slotsFilled < m.maxSlots);
  }, [matches]);

  const filteredMatches = useMemo(() => {
    return availableMatches.filter((m) => {
      if (formatFilter !== 'All' && m.format !== formatFilter) return false;
      return true;
    });
  }, [availableMatches, formatFilter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-white/15">
        <div>
          <p className="text-xs font-medium text-[#FDBA74]">
            Campus Striker Available Matches · Open Slots Only
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-white tracking-tight mt-1">
            Available Matches &amp; Net Sessions
          </h1>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl transition-colors whitespace-nowrap self-start md:self-auto"
          >
            Host New Match (Admin)
          </button>
        )}
      </div>

      {/* Interactive Format Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-white/10 border border-white/15 rounded-xl overflow-x-auto max-w-full">
          {(['All', ...MATCH_FORMATS] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setFormatFilter(fmt)}
              className={`min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                formatFilter === fmt
                  ? 'bg-white text-[#111C18] shadow-xs'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              {fmt}
            </button>
          ))}
        </div>

        <p className="text-xs font-mono text-slate-300 tabular-nums">
          {filteredMatches.length} {filteredMatches.length === 1 ? 'match' : 'matches'} available
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="bg-white border border-[#E3E7E4] rounded-2xl h-96 animate-pulse"
            />
          ))}
        </div>
      ) : filteredMatches.length === 0 ? (
        <div className="bg-white border border-[#E3E7E4] rounded-2xl p-8 sm:p-12 text-center">
          <h2 className="font-display text-3xl font-bold text-[#111C18]">
            {availableMatches.length === 0
              ? 'No Available Matches Right Now'
              : 'No Matching Available Fixtures'}
          </h2>
          <p className="mt-2 text-sm text-[#52605A] max-w-md mx-auto">
            {availableMatches.length === 0
              ? isAdmin
                ? 'Host a new match in the Admin Portal using Operation and Over options so players can book open slots.'
                : `Check back soon as Founder & Admin ${FOUNDER_NAME} adds new available cricket matches.`
              : 'Try clearing your format filter to view all available Campus Striker matches.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {availableMatches.length === 0 && isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors"
              >
                Add Match in Admin Portal
              </button>
            )}
            {availableMatches.length > 0 && (
              <button
                type="button"
                onClick={() => setFormatFilter('All')}
                className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-[#111C18] bg-[#F1F4F2] hover:bg-[#E3E7E4] rounded-xl transition-colors"
              >
                Show All Formats
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredMatches.map((match) => {
            const spotsLeft = Math.max(0, match.maxSlots - match.slotsFilled);
            const fillPct = Math.min(100, Math.round((match.slotsFilled / match.maxSlots) * 100));
            const userBooking = userBookingsByMatch[match.id];
            const isConfirmed = userBooking?.status === 'confirmed';
            const isPending = userBooking?.status === 'pending';
            const isClosedByUser =
              userBooking?.status === 'cancelled' || userBooking?.status === 'rejected';

            return (
              <article
                key={match.id}
                className="bg-white border border-[#E3E7E4] rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#111C18]">
                  <ResilientImage
                    imageKey={match.imageKey}
                    customSrc={match.customImageUrl}
                    label={match.format}
                  />
                </div>

                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#52605A]">
                      {match.operationType && (
                        <>
                          <span className="font-semibold text-[#0E5A3B]">
                            {match.operationType}
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className="font-semibold text-[#0E5A3B]">{match.format}</span>
                      {match.overs && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-[#111C18] tabular-nums">
                            {match.overs} Overs
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{match.ballType}</span>
                    </div>

                    <h2 className="font-display text-2xl font-bold text-[#111C18] tracking-tight mt-2">
                      {match.title}
                    </h2>

                    <p className="mt-2 text-xs sm:text-sm text-[#52605A] leading-relaxed line-clamp-3">
                      {match.description}
                    </p>

                    <div className="mt-4 space-y-1.5 text-xs text-[#52605A]">
                      <p className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 shrink-0 text-[#0E5A3B]" />
                        <span className="font-mono tabular-nums text-[#111C18]">
                          {formatMatchDate(match.matchDate)} · {match.startTime}
                        </span>
                      </p>
                      <p className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-[#0E5A3B]" />
                        <span>{match.venue}</span>
                      </p>
                      <p className="flex items-center gap-2">
                        <User className="w-3.5 h-3.5 shrink-0 text-[#0E5A3B]" />
                        <span>Lead Captain: {match.captainName}</span>
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#E3E7E4] space-y-4">
                    <div>
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                        <span className="text-[#52605A]">
                          {match.slotsFilled} / {match.maxSlots} players
                        </span>
                        <span
                          className={
                            spotsLeft > 0 && match.status === 'open'
                              ? 'text-[#0E5A3B] font-semibold'
                              : 'text-[#B42318] font-semibold'
                          }
                        >
                          {match.status === 'open' && spotsLeft > 0
                            ? `${spotsLeft} spots left`
                            : match.status === 'completed'
                              ? 'Completed'
                              : match.status === 'cancelled'
                                ? 'Cancelled'
                                : 'Squad Full'}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full bg-[#ECEFED] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0E5A3B] rounded-full"
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] text-[#52605A]">Match Fee</p>
                        <p className="font-mono text-xl font-semibold text-[#111C18] tabular-nums">
                          {formatCurrency(match.feeAmount)}
                        </p>
                      </div>

                      {isConfirmed || isPending ? (
                        <button
                          type="button"
                          onClick={() => onNavigate('bookings')}
                          className={`min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                            isPending
                              ? 'text-[#B45309] bg-[#FEF3C7] hover:bg-[#FDE68A]'
                              : 'text-[#0E5A3B] bg-[#0E5A3B]/10 hover:bg-[#0E5A3B]/15'
                          }`}
                        >
                          {isPending
                            ? `Pending · ${userBooking.confirmationCode}`
                            : `Accepted · ${userBooking.confirmationCode}`}
                        </button>
                      ) : isClosedByUser ? (
                        <span className="text-xs font-medium text-[#52605A]">
                          {userBooking.status === 'rejected'
                            ? 'Declined by Admin'
                            : 'Previously Cancelled'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={match.status !== 'open' || spotsLeft === 0}
                          onClick={() => onSelectBookMatch(match)}
                          className="min-h-[44px] px-5 py-2.5 text-xs font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors disabled:opacity-45 whitespace-nowrap"
                        >
                          {match.status !== 'open' || spotsLeft === 0
                            ? 'Unavailable'
                            : `Book & Pay ${formatCurrency(match.feeAmount)}`}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
