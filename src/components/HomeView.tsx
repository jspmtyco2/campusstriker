import React from 'react';
import { ArrowRight, Calendar, MapPin, ShieldCheck, Users } from 'lucide-react';
import { useAuth, type AuthPortal } from '../contexts/AuthContext';
import { trackWhatsAppJoinClick } from '../lib/analytics';
import { FOUNDER_NAME } from '../lib/firebase';
import { formatCurrency, formatMatchDate } from '../lib/validation';
import type { CricketMatch, MatchBooking, NavTab } from '../types/cricket';
import { ResilientImage } from './ResilientImage';
import { ShareQrCard } from './ShareQrCard';
import { WHATSAPP_GROUP_URL } from './WhatsAppJoinPopup';

interface HomeViewProps {
  matches: CricketMatch[];
  matchesLoading: boolean;
  userBookingsByMatch: Record<string, MatchBooking>;
  onNavigate: (tab: NavTab) => void;
  onSelectBookMatch: (match: CricketMatch) => void;
  onOpenAuth: (portal: AuthPortal, mode?: 'signin' | 'signup') => void;
  onNotify?: (msg: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  matches,
  matchesLoading,
  userBookingsByMatch,
  onNavigate,
  onSelectBookMatch,
  onNotify,
}) => {
  const { isAdmin } = useAuth();
  const availableMatches = matches.filter((m) => m.status === 'open' && m.slotsFilled < m.maxSlots);
  const featuredMatches = availableMatches.slice(0, 3);
  const totalOpenSlots = availableMatches.reduce(
    (sum, m) => sum + Math.max(0, m.maxSlots - m.slotsFilled),
    0
  );

  return (
    <div className="space-y-16 pb-16">
      {/* Hero Split — balanced 2-column grid with items-stretch */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          <div className="lg:col-span-6 bg-white border border-[#E3E7E4] rounded-2xl p-6 sm:p-10 flex flex-col justify-between">
            <div>
              <p className="text-xs sm:text-sm font-medium text-[#52605A]">
                Campus Striker Cricket Community
              </p>
              <h1
                className="font-display font-bold text-[#111C18] tracking-tight leading-[1.04] mt-4 text-balance"
                style={{ fontSize: 'clamp(2.4rem, 4.2vw, 3.6rem)' }}
              >
                Join Our Team to Play Cricket &amp; Show Your Skills
              </h1>
              <p className="mt-5 text-base text-[#52605A] leading-relaxed max-w-[60ch]">
                Join our team for play cricket and then join our cricket community and play a
                cricket match — Leather Ball Cricket, Tennis Ball Cricket, and Turf Cricket — and
                show your skills.
              </p>
              <p className="mt-4 text-xs sm:text-sm font-medium text-[#0E5A3B]">
                Leather Ball Cricket · Tennis Ball Cricket · Turf Cricket
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-[#E3E7E4] space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('matches')}
                  className="min-h-[48px] px-6 py-3 text-sm font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  Browse &amp; Book Matches
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="min-h-[48px] px-5 py-3 text-sm font-semibold text-[#111C18] bg-[#F1F4F2] hover:bg-[#E3E7E4] rounded-xl transition-colors whitespace-nowrap"
                >
                  Explore Cricket Services
                </button>

                <a
                  href={WHATSAPP_GROUP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => void trackWhatsAppJoinClick(isAdmin)}
                  className="min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  Join WhatsApp Group
                </a>
              </div>

              {isAdmin && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#52605A]">
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="font-medium text-[#0E5A3B] hover:underline underline-offset-4 transition-colors"
                  >
                    Open Admin Portal
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-[#E3E7E4] min-h-[280px] sm:min-h-[360px] lg:min-h-full">
            <ResilientImage
              imageKey="hero_cricket_turf"
              label="Campus Striker Cricket Ground"
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#111C18]/90 via-[#111C18]/50 to-transparent p-6 sm:p-8 text-white">
              <p className="text-xs font-medium text-white/80">
                Leather Ball · Tennis Ball · Turf Cricket
              </p>
              <p className="font-display text-2xl sm:text-3xl font-bold tracking-tight mt-1">
                {featuredMatches[0]
                  ? `Next Fixture: ${featuredMatches[0].title}`
                  : 'Play Community Matches with Campus Striker'}
              </p>
              <p className="text-xs sm:text-sm text-white/85 mt-1 font-mono tabular-nums">
                {featuredMatches[0]
                  ? `${formatMatchDate(featuredMatches[0].matchDate)} · ${featuredMatches[0].startTime} · ${formatCurrency(featuredMatches[0].feeAmount)} match fee`
                  : 'Leather Ball · Tennis Ball · Turf Cricket'}
              </p>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Club Strip below Hero Split */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E3E7E4] rounded-xl p-5">
            <p className="text-xs font-medium text-[#52605A]">Available Matches</p>
            <p className="font-mono text-2xl font-semibold text-[#111C18] tabular-nums mt-1.5">
              {matchesLoading ? '--' : availableMatches.length}
            </p>
            <p className="text-xs text-[#52605A] mt-1">Open for instant slot booking</p>
          </div>
          <div className="bg-white border border-[#E3E7E4] rounded-xl p-5">
            <p className="text-xs font-medium text-[#52605A]">Open Player Slots</p>
            <p className="font-mono text-2xl font-semibold text-[#0E5A3B] tabular-nums mt-1.5">
              {matchesLoading ? '--' : totalOpenSlots}
            </p>
            <p className="text-xs text-[#52605A] mt-1">Available across open matches</p>
          </div>
          <div className="bg-white border border-[#E3E7E4] rounded-xl p-5">
            <p className="text-xs font-medium text-[#52605A]">Formats</p>
            <p className="font-display text-2xl font-bold text-[#111C18] tracking-tight mt-1">
              All Formats
            </p>
            <p className="text-xs text-[#52605A] mt-1">Leather Ball, Tennis Ball &amp; Turf</p>
          </div>
          <div className="bg-white border border-[#E3E7E4] rounded-xl p-5">
            <p className="text-xs font-medium text-[#52605A]">Player Access</p>
            <p className="font-display text-2xl font-bold text-[#111C18] tracking-tight mt-1">
              Instant &amp; Open
            </p>
            <p className="text-xs text-[#52605A] mt-1">No account sign-up needed to book</p>
          </div>
        </div>
      </section>

      {/* Upcoming Matches Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/15">
          <div>
            <p className="text-xs font-medium text-[#FDBA74]">01. Upcoming Schedule</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight mt-1">
              Reserve Your Spot With the Squad
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('matches')}
            className="text-sm font-semibold text-[#FDBA74] hover:text-white hover:underline underline-offset-4 inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
          >
            View full fixture calendar
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {matchesLoading ? (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="bg-white border border-[#E3E7E4] rounded-2xl h-80 animate-pulse"
              />
            ))}
          </div>
        ) : featuredMatches.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
            {featuredMatches.map((match) => {
              const spotsLeft = Math.max(0, match.maxSlots - match.slotsFilled);
              const existingBooking = userBookingsByMatch[match.id];
              const fillPct = Math.min(100, Math.round((match.slotsFilled / match.maxSlots) * 100));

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
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#52605A]">
                        {match.operationType && (
                          <>
                            <span className="font-medium text-[#0E5A3B]">{match.operationType}</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="font-medium text-[#0E5A3B]">{match.format}</span>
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
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{match.startTime}</span>
                      </div>
                      <h3 className="font-display text-2xl font-bold text-[#111C18] tracking-tight mt-1.5">
                        {match.title}
                      </h3>
                      <div className="mt-2.5 space-y-1 text-xs text-[#52605A]">
                        <p className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 shrink-0" />
                          <span className="font-mono tabular-nums">
                            {formatMatchDate(match.matchDate)}
                          </span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{match.venue}</span>
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 pt-3 border-t border-[#E3E7E4]">
                      <div>
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                          <span className="text-[#52605A]">
                            {match.slotsFilled}/{match.maxSlots} booked
                          </span>
                          <span
                            className={
                              spotsLeft > 0
                                ? 'text-[#0E5A3B] font-medium'
                                : 'text-[#B42318] font-medium'
                            }
                          >
                            {spotsLeft > 0 ? `${spotsLeft} spots left` : 'Match Full'}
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
                        <span className="font-mono text-lg font-semibold text-[#111C18] tabular-nums">
                          {formatCurrency(match.feeAmount)}
                        </span>
                        {existingBooking &&
                        (existingBooking.status === 'confirmed' ||
                          existingBooking.status === 'pending') ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('bookings')}
                            className={`min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                              existingBooking.status === 'pending'
                                ? 'text-[#B45309] bg-[#FEF3C7] hover:bg-[#FDE68A]'
                                : 'text-[#0E5A3B] bg-[#0E5A3B]/10 hover:bg-[#0E5A3B]/15'
                            }`}
                          >
                            {existingBooking.status === 'pending'
                              ? 'Request Pending'
                              : 'Accepted · View Pass'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={match.status !== 'open' || spotsLeft === 0}
                            onClick={() => onSelectBookMatch(match)}
                            className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors disabled:opacity-45 whitespace-nowrap"
                          >
                            {match.status !== 'open' || spotsLeft === 0 ? 'Full' : 'Book Slot'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt-6 bg-white border border-[#E3E7E4] rounded-2xl p-8 text-center">
            <h3 className="font-display text-2xl font-bold text-[#111C18]">
              No Available Matches Right Now
            </h3>
            <p className="mt-2 text-sm text-[#52605A] max-w-lg mx-auto">
              {isAdmin
                ? 'Host a new match in the Admin Portal with Operation and Over selection so players can book available slots.'
                : 'Club Admin has not published any open matches yet. Check back soon or explore our Cricket Services.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors whitespace-nowrap"
                >
                  Add Match in Admin Portal
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-[#111C18] bg-[#F1F4F2] hover:bg-[#E3E7E4] rounded-xl transition-colors whitespace-nowrap"
                >
                  Explore Cricket Services
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Match Formats Asymmetric Bento Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="pb-6 border-b border-white/15">
          <p className="text-xs font-medium text-[#FDBA74]">02. Cricket Formats</p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight mt-1">
            Leather Ball, Tennis Ball &amp; Turf Cricket
          </h2>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 bg-white border border-[#E3E7E4] rounded-2xl overflow-hidden flex flex-col">
            <div className="aspect-[16/10] w-full overflow-hidden">
              <ResilientImage
                imageKey="night_turf_match"
                label="Competitive Cricket"
                className="w-full h-full object-cover object-[50%_58%]"
              />
            </div>
            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs text-[#52605A]">
                  Turf Cricket &amp; Leather Ball Matches · Floodlit &amp; Day Fixtures
                </p>
                <h3 className="font-display text-3xl font-bold text-[#111C18] tracking-tight mt-1">
                  Competitive Turf &amp; Leather Ball Cricket
                </h3>
                <p className="mt-2 text-sm text-[#52605A] leading-relaxed">
                  Step onto maintained turf grounds for T20 floodlit matches, red leather ball
                  games, and fast-paced tennis ball tournaments with organized squads and instant
                  slot confirmation.
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-[#E3E7E4] flex items-center justify-between text-xs text-[#52605A]">
                <span>Open for batters, bowlers, all-rounders &amp; keepers</span>
                <span className="font-mono font-semibold text-[#111C18] tabular-nums">
                  All Formats
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-6">
            <div className="bg-white border border-[#E3E7E4] rounded-2xl overflow-hidden flex-1 flex flex-col">
              <div className="aspect-[16/9] w-full overflow-hidden">
                <ResilientImage imageKey="net_practice_session" label="Practice Nets" />
              </div>
              <div className="p-6">
                <p className="text-xs text-[#52605A]">Skill Development · Net Sessions</p>
                <h3 className="font-display text-2xl font-bold text-[#111C18] tracking-tight mt-1">
                  Practice Nets &amp; Tennis Ball Games
                </h3>
                <p className="mt-2 text-sm text-[#52605A] leading-relaxed">
                  Sharpen your batting and bowling in dedicated practice sessions and tennis ball
                  matches before stepping into weekend fixtures.
                </p>
              </div>
            </div>

            <div className="bg-[#111C18] text-white rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs text-white/75">
                  <ShieldCheck className="w-4 h-4 text-[#4ADE80]" />
                  <span>Pay at Check-in / At Ground</span>
                </div>
                <h3 className="font-display text-2xl font-bold tracking-tight mt-2">
                  Instant Match Pass &amp; Ground Check-in
                </h3>
                <p className="mt-2 text-sm text-white/80 leading-relaxed">
                  Reserve your playing slot with your name, Indian mobile number, and role, then
                  pay directly at check-in or at the ground. All operations are managed by Club
                  Admin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('bookings')}
                className="mt-5 self-start text-xs font-semibold text-white underline underline-offset-4 hover:text-[#4ADE80] transition-colors"
              >
                Open My Bookings &amp; Receipts
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Founder & Locations Section (Cleanly showing ONLY Founder Name & Locations) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="pb-6 border-b border-white/15">
          <p className="text-xs font-medium text-[#FDBA74]">03. Club Details</p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight mt-1">
            Founder &amp; Locations
          </h2>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[#E3E7E4] min-h-[260px] relative">
            <ResilientImage
              imageKey="team_huddle_pavilion"
              label="Campus Striker Squad"
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between gap-4">
            <div className="bg-white border border-[#E3E7E4] rounded-2xl p-6 sm:p-8 space-y-6">
              <div>
                <p className="text-xs font-medium text-[#52605A]">Founder Name</p>
                <h3 className="font-display text-3xl sm:text-4xl font-bold text-[#111C18] tracking-tight mt-1">
                  {FOUNDER_NAME}
                </h3>
                <p className="text-sm text-[#52605A] mt-3 leading-relaxed">
                  Community-led cricket club organizing turf tournaments, net bookings, cricket
                  training, net bowlers, and full match fixtures.
                </p>
              </div>
            </div>

            <div className="bg-[#F1F4F2] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Users className="w-5 h-5 text-[#0E5A3B] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[#111C18]">
                    Explore all Campus Striker cricket services
                  </p>
                  <p className="text-xs text-[#52605A] mt-0.5">
                    Click to view Turf Tournaments, Book a Nets, Cricket Training, Net Bowlers
                    &amp; Match Organization.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('services')}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Open Services
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Share Website QR Section (WhatsApp & Instagram) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="pb-6 border-b border-white/15">
          <p className="text-xs font-medium text-[#FDBA74]">04. Share Campus Striker</p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight mt-1">
            QR Code for WhatsApp &amp; Instagram
          </h2>
        </div>

        <div className="mt-6">
          <ShareQrCard onNotify={onNotify} />
        </div>
      </section>
    </div>
  );
};
