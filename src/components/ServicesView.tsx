import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Calendar, Check, MapPin, Send, Trash2 } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { useAuth, type AuthPortal } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  addLocalServiceRequestId,
  getGuestProfile,
  getLocalServiceRequestIds,
  getOrCreateGuestId,
  removeLocalServiceRequestId,
  saveGuestProfile,
} from '../lib/guestPlayer';
import { futureIsoDate } from '../lib/starterData';
import {
  clampString,
  formatCurrency,
  formatIndianPhoneDisplay,
  formatMatchDate,
  generateSafeId,
  normalizeIndianPhone,
  sanitizeDisplayName,
} from '../lib/validation';
import {
  BLUEPRINT_LIMITS,
  type CricketMatch,
  type MatchBooking,
  type MatchImageKey,
  type NavTab,
  type ServiceRequest,
  type ServiceType,
} from '../types/cricket';
import { ResilientImage } from './ResilientImage';
import { BookNetsModal } from './BookNetsModal';

interface ServicesViewProps {
  matches: CricketMatch[];
  userBookingsByMatch: Record<string, MatchBooking>;
  onSelectBookMatch: (match: CricketMatch) => void;
  onOpenAuth: (portal: AuthPortal, mode?: 'signin' | 'signup') => void;
  onNavigate: (tab: NavTab) => void;
  onNotify: (msg: string) => void;
  onRequestCreated?: () => void;
}

interface ServiceDefinition {
  indexLabel: string;
  id: ServiceType;
  shortTitle: string;
  subtitle: string;
  imageKey: MatchImageKey;
  startingFeeLabel: string;
  overview: string;
  operations: {
    title: string;
    detail: string;
  }[];
  placeholderNote: string;
  matchFormats?: CricketMatch['format'][];
}

const SERVICES_CATALOG: ServiceDefinition[] = [
  {
    indexLabel: '01',
    id: 'Turf Tournament & Matches',
    shortTitle: 'Turf Tournament & Matches',
    subtitle: 'Floodlit T20, Box Cricket & Knockout Turf Leagues',
    imageKey: 'night_turf_match',
    startingFeeLabel: 'From ₹250 / slot',
    overview:
      'Step onto high-grade floodlit turf arenas for structured T20 clashes, weekend box-cricket knockouts, and full team tournaments with transparent slot booking and live receipts.',
    operations: [
      {
        title: 'Team & Individual Slot Registration',
        detail:
          'Enter as a full squad or book an individual player slot into balanced Playing XIs organized by Campus Striker.',
      },
      {
        title: 'Knockout & League Match Fixtures',
        detail:
          'Play floodlit evening T20s and fast-paced turf box cricket tournaments with official overs and match balls provided.',
      },
      {
        title: 'Ground Umpiring & Match Coordination',
        detail:
          'Neutral umpiring, match-day check-in codes, and on-ground pitch & boundary setup handled by club coordinators.',
      },
      {
        title: 'Pay at Check-in / At Ground',
        detail:
          'Transparent ₹ INR match fees paid directly at ground check-in with downloadable PNG match passes for every player.',
      },
    ],
    placeholderNote:
      'e.g. Looking to register an 11-player corporate/campus team for Sunday floodlit turf tournament.',
    matchFormats: ['T20 Match', 'Turf Box Cricket', 'Tennis Match'],
  },
  {
    indexLabel: '02',
    id: 'Book a Nets',
    shortTitle: 'Book a Nets',
    subtitle: 'Practice Net Lanes, Turf Slots & Timed Sessions',
    imageKey: 'net_practice_session',
    startingFeeLabel: 'From ₹200 / session',
    overview:
      'Tap Book a Nets below to reserve red leather, white leather, tennis ball, or astro turf net lanes. Your request goes straight to Club Admin and you get a notification the moment it is accepted.',
    operations: [
      {
        title: 'Dedicated Turf & Astro Practice Lanes',
        detail:
          'Full 22-yard run-up lanes for pace and spin bowlers alongside batters in full protective gear.',
      },
      {
        title: 'Red Leather, White Leather & Tennis Nets',
        detail:
          'Choose your ball type and lane style for match-day preparation or casual group sessions.',
      },
      {
        title: 'Flexible Morning & Floodlit Time Slots',
        detail:
          'Pick 1-hour or 2-hour practice windows from 6:00 AM morning sessions to 10:00 PM floodlit slots.',
      },
      {
        title: 'Direct Admin Approval & Notification',
        detail:
          'Send your net booking directly to Club Admin — you receive a notification as soon as Admin accepts.',
      },
    ],
    placeholderNote:
      'e.g. Need 2-hour morning leather ball net lane for 4 batters.',
    matchFormats: ['Net Practice', '40-Over Leather'],
  },
  {
    indexLabel: '03',
    id: 'Cricket Training',
    shortTitle: 'Cricket Training',
    subtitle: 'Technical Batting, Bowling, Fielding & Match Fitness Coaching',
    imageKey: 'hero_cricket_turf',
    startingFeeLabel: 'Custom batch plans',
    overview:
      'Focused skill development for aspiring campus and club cricketers—covering stance, footwork, seam presentation, spin drift, ground fielding reflexes, and match temperament.',
    operations: [
      {
        title: 'Batting Technique & Shot Selection',
        detail:
          'Front-foot defense, back-foot punch, spin footwork, and boundary clearing drills tailored to leather and tennis ball cricket.',
      },
      {
        title: 'Fast & Spin Bowling Mechanics',
        detail:
          'Run-up rhythm alignment, wrist position for swing and seam, and variations for T20 and 40-over formats.',
      },
      {
        title: 'Fielding & Wicketkeeping Agility',
        detail:
          'High catches, slip reactions, direct-hit throwing drills, and wicketkeeping footwork sessions.',
      },
      {
        title: 'Match Fitness & Role Evaluation',
        detail:
          'Personal skill assessment to place players into competitive Campus Striker weekend match squads.',
      },
    ],
    placeholderNote:
      'e.g. Weekend evening batting and pace bowling training batch for beginner/club regular player.',
  },
  {
    indexLabel: '04',
    id: 'Net Bowler',
    shortTitle: 'Net Bowler',
    subtitle: 'Hire Verified Pace & Spin Net Bowlers or Join as a Bowler',
    imageKey: 'net_practice_session',
    startingFeeLabel: 'Per-session / spell',
    overview:
      'Book experienced leather-ball and turf net bowlers for personal batting practice, academy sessions, or team camps—or apply to bowl spells as an active Campus Striker net bowler.',
    operations: [
      {
        title: 'Right-Arm & Left-Arm Pace Options',
        detail:
          'Request high-arm fast-medium, swing, or left-arm angle bowlers to simulate real match new-ball spells.',
      },
      {
        title: 'Off-Spin, Leg-Spin & Left-Arm Orthodox',
        detail:
          'Sharpen your middle-overs strike rotation and sweep shots against disciplined finger and wrist spinners.',
      },
      {
        title: 'Academy, Team & 1-on-1 Batting Sessions',
        detail:
          'Book 1 to 4 net bowlers for two-hour morning or floodlit evening training blocks.',
      },
      {
        title: 'Join as a Campus Striker Net Bowler',
        detail:
          'Skilled bowlers can apply through this service to get assigned active net sessions.',
      },
    ],
    placeholderNote:
      'e.g. Need 2 leather-ball pace net bowlers + 1 leg-spinner for 7 AM batting practice.',
  },
  {
    indexLabel: '05',
    id: 'Organize of All Matches',
    shortTitle: 'Organize of All Matches',
    subtitle: 'End-to-End Leather Ball, Tennis Ball & Turf Match Organization',
    imageKey: 'team_huddle_pavilion',
    startingFeeLabel: 'Custom match package',
    overview:
      'Want us to organize a complete cricket match, corporate tournament, or college series? Campus Striker manages grounds, equipment, match officials, team scheduling, and player fee collection.',
    operations: [
      {
        title: 'All Formats Covered',
        detail:
          'Full organization for Red/White Leather Ball Cricket, Tennis Ball Cricket, and Floodlit Turf Cricket matches.',
      },
      {
        title: 'Ground, Pitch & Floodlight Booking',
        detail:
          'We lock vetted turf arenas and full-sized grounds for your scheduled match date.',
      },
      {
        title: 'Umpires, Balls, Stumps & Match Logistics',
        detail:
          'Complete match-day kit including official balls, boundary cones, umpiring, and balanced squad support.',
      },
      {
        title: 'Digital Player Booking & Fee Passes',
        detail:
          'Publish your match on Campus Striker so every player books online and receives a verified match receipt.',
      },
    ],
    placeholderNote:
      'e.g. Organize a 4-team Tennis Ball / Leather Ball weekend cup with umpires and balls.',
    matchFormats: ['40-Over Leather', 'T20 Match', 'Turf Box Cricket', 'Tennis Match'],
  },
];

export const ServicesView: React.FC<ServicesViewProps> = ({
  matches,
  userBookingsByMatch,
  onSelectBookMatch,
  onNavigate,
  onNotify,
  onRequestCreated,
}) => {
  const { user, isVerified, profile } = useAuth();

  const [selectedServiceId, setSelectedServiceId] = useState<ServiceType>(
    'Turf Tournament & Matches'
  );
  const [bookNetsOpen, setBookNetsOpen] = useState(false);
  const [playerNameInput, setPlayerNameInput] = useState(
    () => profile?.displayName || getGuestProfile().displayName || ''
  );
  const [phoneInput, setPhoneInput] = useState(() =>
    (getGuestProfile().phone || '').replace(/^\+91/, '')
  );
  const [location, setLocation] = useState('');
  const [preferredDate, setPreferredDate] = useState(futureIsoDate(5));
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [myRequests, setMyRequests] = useState<ServiceRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);

  const activeService = useMemo(
    () => SERVICES_CATALOG.find((s) => s.id === selectedServiceId) ?? SERVICES_CATALOG[0],
    [selectedServiceId]
  );

  const relatedMatches = useMemo(() => {
    return matches
      .filter((m) => {
        if (m.status !== 'open' || m.slotsFilled >= m.maxSlots) return false;
        if (m.operationType) return m.operationType === activeService.id;
        return Boolean(activeService.matchFormats?.includes(m.format));
      })
      .slice(0, 3);
  }, [matches, activeService]);

  const loadMyServiceRequests = async () => {
    setRequestsLoading(true);
    try {
      if (user && isVerified) {
        const q = query(
          collection(db, 'serviceRequests'),
          where('uid', '==', user.uid),
          limit(25)
        );
        const snap = await getDocs(q);
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceRequest, 'id'>) }))
          .sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
        setMyRequests(list);
      } else {
        const ids = getLocalServiceRequestIds();
        if (ids.length === 0) {
          setMyRequests([]);
          return;
        }
        const docs = await Promise.all(
          ids.map(async (id) => {
            try {
              const snap = await getDoc(doc(db, 'serviceRequests', id));
              return snap.exists()
                ? ({ id: snap.id, ...(snap.data() as Omit<ServiceRequest, 'id'>) } as ServiceRequest)
                : null;
            } catch {
              return null;
            }
          })
        );
        setMyRequests(
          docs
            .filter((item): item is ServiceRequest => item !== null)
            .sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0))
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'serviceRequests');
    } finally {
      setRequestsLoading(false);
    }
  };

  useEffect(() => {
    void loadMyServiceRequests();
  }, [user, isVerified]);

  const handleSelectService = (serviceId: ServiceType) => {
    setSelectedServiceId(serviceId);
    setFormError(null);
  };

  const handleSubmitServiceRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const safePlayerName = sanitizeDisplayName(
      playerNameInput || profile?.displayName || user?.displayName,
      ''
    );
    if (playerNameInput.trim().length < 2) {
      setFormError('Please enter your Name or Team Name (at least 2 characters).');
      return;
    }

    const normalizedPhone = normalizeIndianPhone(phoneInput);
    if (!normalizedPhone) {
      setFormError(
        'Please enter a valid 10-digit Indian Mobile Number starting with 6, 7, 8, or 9.'
      );
      return;
    }

    const safeLocation = clampString(location, BLUEPRINT_LIMITS.location.max);
    if (safeLocation.length < BLUEPRINT_LIMITS.location.min) {
      setFormError('Please enter your city or ground location (at least 2 characters).');
      return;
    }

    const safeDetails = clampString(details, BLUEPRINT_LIMITS.serviceDetails.max);
    if (safeDetails.length < BLUEPRINT_LIMITS.serviceDetails.min) {
      setFormError('Please enter at least 5 characters describing your requirement or timing.');
      return;
    }
    if (!BLUEPRINT_LIMITS.dateRegex.test(preferredDate)) {
      setFormError('Please select a valid preferred date.');
      return;
    }

    setSubmitting(true);
    const requestId = generateSafeId('srv');
    const activeUid = user && isVerified ? user.uid : getOrCreateGuestId();
    const playerName = safePlayerName || 'Campus Player';
    saveGuestProfile({ displayName: playerName, phone: normalizedPhone });

    try {
      await setDoc(doc(db, 'serviceRequests', requestId), {
        uid: activeUid,
        playerName,
        playerPhone: normalizedPhone,
        serviceType: activeService.id,
        location: safeLocation,
        preferredDate,
        details: safeDetails,
        status: 'pending',
        reviewedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (!user || !isVerified) {
        addLocalServiceRequestId(requestId);
      }

      setDetails('');
      await loadMyServiceRequests();
      onRequestCreated?.();
      onNotify(`Request submitted! Wait for Admin to accept your request.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `serviceRequests/${requestId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelServiceRequest = async (reqId: string) => {
    try {
      await deleteDoc(doc(db, 'serviceRequests', reqId));
      removeLocalServiceRequestId(reqId);
      await loadMyServiceRequests();
      onNotify('Service request removed.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `serviceRequests/${reqId}`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-white/15">
        <div>
          <p className="text-xs font-medium text-[#FDBA74]">
            Campus Striker Operations
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-white tracking-tight mt-1">
            Cricket Services &amp; Match Operations
          </h1>
          <p className="mt-2 text-sm text-slate-300 max-w-2xl leading-relaxed">
            Click any of our 5 core cricket services below to view every included operation, book
            open slots, or send a direct request without any sign-up, mobile number, or email ID.
            All services and operations are handled by Club Admin.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('matches')}
          className="min-h-[44px] px-5 py-2.5 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap self-start md:self-auto"
        >
          View Match Calendar
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Main 2-Column Interactive Services Explorer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left Column: Clickable 5 Services Selector */}
        <div className="lg:col-span-5 space-y-3" role="tablist" aria-label="Cricket Services">
          {SERVICES_CATALOG.map((service) => {
            if (service.id === 'Book a Nets') {
              return (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => setBookNetsOpen(true)}
                  className="w-full text-left rounded-2xl bg-[#F97316] hover:bg-[#EA580C] text-white p-5 transition-colors flex items-start justify-between gap-4 shadow-md"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-white/85">
                      <span className="font-mono font-semibold tabular-nums">
                        Service {service.indexLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{service.startingFeeLabel}</span>
                    </div>
                    <h2 className="font-display text-2xl font-bold tracking-tight leading-tight">
                      {service.indexLabel}. {service.shortTitle}
                    </h2>
                    <p className="text-xs leading-relaxed text-white/90">
                      {service.subtitle}
                    </p>
                  </div>
                  <ArrowRight className="w-5 h-5 shrink-0 mt-1 text-white" />
                </button>
              );
            }

            const selected = service.id === activeService.id;
            return (
              <button
                key={service.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => handleSelectService(service.id)}
                className={`w-full text-left rounded-2xl border p-5 transition-colors flex items-start justify-between gap-4 ${
                  selected
                    ? 'bg-[#111C18] text-white border-[#111C18]'
                    : 'bg-white text-[#111C18] border-[#E3E7E4] hover:border-[#0E5A3B]'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div
                    className={`flex flex-wrap items-center gap-x-2 text-xs ${
                      selected ? 'text-[#8FE3B5]' : 'text-[#0E5A3B]'
                    }`}
                  >
                    <span className="font-mono font-semibold tabular-nums">
                      Service {service.indexLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{service.startingFeeLabel}</span>
                  </div>
                  <h2 className="font-display text-2xl font-bold tracking-tight leading-tight">
                    {service.indexLabel}. {service.shortTitle}
                  </h2>
                  <p
                    className={`text-xs leading-relaxed ${
                      selected ? 'text-white/75' : 'text-[#52605A]'
                    }`}
                  >
                    {service.subtitle}
                  </p>
                </div>

                <ArrowRight
                  className={`w-4 h-4 shrink-0 mt-1 transition-transform ${
                    selected ? 'text-[#8FE3B5] translate-x-0.5' : 'text-[#52605A]'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Right Column: Selected Service Operations, Matching Fixtures & Direct Request */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-[#E3E7E4] rounded-2xl overflow-hidden">
            <div className="aspect-[16/9] w-full overflow-hidden bg-[#111C18] relative">
              <ResilientImage
                imageKey={activeService.imageKey}
                label={activeService.shortTitle}
                className={
                  activeService.imageKey === 'night_turf_match'
                    ? 'w-full h-full object-cover object-[50%_58%]'
                    : 'w-full h-full object-cover'
                }
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#111C18]/90 via-[#111C18]/45 to-transparent p-6 text-white">
                <p className="text-xs font-medium text-[#8FE3B5]">
                  Service {activeService.indexLabel} · Campus Striker
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight mt-1">
                  {activeService.shortTitle}
                </h2>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <p className="text-sm text-[#32403A] leading-relaxed">{activeService.overview}</p>

              {activeService.id === 'Book a Nets' && (
                <button
                  type="button"
                  onClick={() => setBookNetsOpen(true)}
                  className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl transition-colors inline-flex items-center justify-center gap-2"
                >
                  Book a Nets Now
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              {/* Operations List */}
              <div className="pt-5 border-t border-[#E3E7E4] space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-2xl font-bold text-[#111C18] tracking-tight">
                    Included Operations
                  </h3>
                  <span className="font-mono text-xs font-semibold text-[#0E5A3B] tabular-nums">
                    {activeService.operations.length} operations
                  </span>
                </div>

                <div className="divide-y divide-[#E3E7E4] border border-[#E3E7E4] rounded-xl">
                  {activeService.operations.map((op, idx) => (
                    <div key={op.title} className="p-4 flex items-start gap-3">
                      <span className="font-mono text-xs font-semibold text-[#0E5A3B] tabular-nums mt-0.5 shrink-0">
                        0{idx + 1}.
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#111C18]">{op.title}</p>
                        <p className="text-xs text-[#52605A] mt-1 leading-relaxed">{op.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Live Matching Fixtures for Tournament / Net Practice / Organize Matches */}
              {relatedMatches.length > 0 && (
                <div className="pt-5 border-t border-[#E3E7E4] space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-display text-2xl font-bold text-[#111C18] tracking-tight">
                      Live Scheduled Slots
                    </h3>
                    <button
                      type="button"
                      onClick={() => onNavigate('matches')}
                      className="text-xs font-semibold text-[#0E5A3B] hover:underline underline-offset-4 whitespace-nowrap"
                    >
                      All fixtures
                    </button>
                  </div>

                  <div className="space-y-3">
                    {relatedMatches.map((m) => {
                      const spotsLeft = Math.max(0, m.maxSlots - m.slotsFilled);
                      const existing = userBookingsByMatch[m.id];
                      return (
                        <div
                          key={m.id}
                          className="rounded-xl bg-[#F7F8F6] border border-[#E3E7E4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <p className="text-xs font-medium text-[#0E5A3B]">
                              {m.format}
                              {m.overs ? ` · ${m.overs} Overs` : ''} · {m.ballType}
                            </p>
                            <p className="text-sm font-semibold text-[#111C18] truncate">
                              {m.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#52605A]">
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                <Calendar className="w-3.5 h-3.5" />
                                {formatMatchDate(m.matchDate)} · {m.startTime}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5" />
                                {m.venue}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                            <span className="font-mono text-sm font-semibold text-[#111C18] tabular-nums">
                              {formatCurrency(m.feeAmount)}
                            </span>
                            {existing &&
                            (existing.status === 'pending' || existing.status === 'confirmed') ? (
                              <button
                                type="button"
                                onClick={() => onNavigate('bookings')}
                                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-[#0E5A3B] bg-[#0E5A3B]/10 rounded-xl whitespace-nowrap"
                              >
                                {existing.status === 'pending' ? 'Pending Pass' : 'Booked'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={m.status !== 'open' || spotsLeft === 0}
                                onClick={() => onSelectBookMatch(m)}
                                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors disabled:opacity-45 whitespace-nowrap"
                              >
                                {m.status !== 'open' || spotsLeft === 0 ? 'Full' : 'Book & Pay'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Direct Operational Request Form */}
              <form
                onSubmit={handleSubmitServiceRequest}
                className="pt-5 border-t border-[#E3E7E4] space-y-4"
              >
                <div>
                  <p className="text-xs font-medium text-[#0E5A3B]">
                    Direct Service Booking (All Details Compulsory · Handled by Admin)
                  </p>
                  <h3 className="font-display text-2xl font-bold text-[#111C18] tracking-tight">
                    Request {activeService.shortTitle}
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#52605A] mb-1">
                      Player or Team Name <span className="text-[#B42318]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={60}
                      value={playerNameInput}
                      onChange={(e) => setPlayerNameInput(e.target.value)}
                      placeholder="Enter your name or team name"
                      className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#52605A] mb-1">
                      Indian Mobile Number (+91) <span className="text-[#B42318]">*</span>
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
                      Preferred Location / City
                    </label>
                    <input
                      type="text"
                      required
                      minLength={BLUEPRINT_LIMITS.location.min}
                      maxLength={BLUEPRINT_LIMITS.location.max}
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Enter city or ground"
                      className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#52605A] mb-1">
                      Preferred Date
                    </label>
                    <input
                      type="date"
                      required
                      value={preferredDate}
                      onChange={(e) => setPreferredDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#52605A] mb-1">
                    Operation Details &amp; Timing ({details.length}/400)
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    maxLength={400}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder={activeService.placeholderNote}
                    className="w-full px-3 py-2.5 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
                  />
                </div>

                {formError && (
                  <p role="alert" className="text-xs text-[#B42318]">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  {submitting
                    ? 'Submitting Request...'
                    : `Submit ${activeService.shortTitle} Request`}
                </button>
              </form>
            </div>
          </div>

          {/* Player's Submitted Service Requests */}
          <section className="bg-white border border-[#E3E7E4] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#E3E7E4]">
              <div>
                <p className="text-xs text-[#52605A]">Your Service Queue (Saved Automatically)</p>
                <h2 className="font-display text-2xl font-bold text-[#111C18] tracking-tight">
                  My Submitted Service Requests
                </h2>
              </div>
              <span className="font-mono text-xs text-[#52605A] tabular-nums">
                {myRequests.length} total
              </span>
            </div>

              {requestsLoading ? (
                <p className="text-xs text-[#52605A]">Loading your service requests...</p>
              ) : myRequests.length === 0 ? (
                <p className="text-xs text-[#52605A] leading-relaxed">
                  No service requests submitted yet. Select any of the 5 services above to send a
                  booking or coordination request to Club Admin.
                </p>
              ) : (
                <div className="divide-y divide-[#E3E7E4]">
                  {myRequests.map((req) => (
                    <div
                      key={req.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#52605A]">
                          <span className="font-semibold text-[#111C18]">{req.serviceType}</span>
                          {req.playerPhone && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {formatIndianPhoneDisplay(req.playerPhone)}
                              </span>
                            </>
                          )}
                          {req.location && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{req.location}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatMatchDate(req.preferredDate)}
                          </span>
                        </div>
                        <p className="text-xs text-[#32403A] leading-relaxed">{req.details}</p>
                        <p
                          className={`text-xs font-semibold inline-flex items-center gap-1 ${
                            req.status === 'accepted'
                              ? 'text-[#0E5A3B]'
                              : req.status === 'rejected'
                                ? 'text-[#B42318]'
                                : 'text-[#B45309]'
                          }`}
                        >
                          {req.status === 'accepted' && <Check className="w-3.5 h-3.5" />}
                          {req.status === 'accepted'
                            ? `Accepted by ${req.reviewedBy || 'Club Admin'}`
                            : req.status === 'rejected'
                              ? `Declined by ${req.reviewedBy || 'Club Admin'}`
                              : 'Wait for Admin to accept your request'}
                        </p>
                      </div>

                      {req.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => void handleCancelServiceRequest(req.id)}
                          aria-label="Cancel service request"
                          className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-[#52605A] hover:text-[#B42318] hover:bg-[#FEF3F2] rounded-lg inline-flex items-center gap-1.5 self-start sm:self-center shrink-0 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Cancel
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
        </div>
      </div>

      <BookNetsModal
        open={bookNetsOpen}
        onClose={() => setBookNetsOpen(false)}
        onRequestCreated={async () => {
          await loadMyServiceRequests();
          onRequestCreated?.();
        }}
        onNotify={onNotify}
      />
    </div>
  );
};
