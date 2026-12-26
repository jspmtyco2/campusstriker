import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eye, Plus, RefreshCw, ShieldCheck, Trash2, Upload, Users, X } from 'lucide-react';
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
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { useAuth, type AuthPortal } from '../contexts/AuthContext';
import type { SiteStatsSnapshot } from '../lib/analytics';
import { db, FOUNDER_NAME, handleFirestoreError, OperationType } from '../lib/firebase';
import { futureIsoDate } from '../lib/starterData';
import { isSafeCustomImageSrc } from './ResilientImage';
import {
  clampString,
  formatCurrency,
  formatIndianPhoneDisplay,
  formatMatchDate,
  generateSafeId,
} from '../lib/validation';
import {
  BALL_TYPES,
  BLUEPRINT_LIMITS,
  MATCH_FORMATS,
  MATCH_OVER_OPTIONS,
  SERVICE_TYPES,
  type BallType,
  type CricketMatch,
  type JoinRequest,
  type MatchBooking,
  type MatchFormat,
  type MatchImageKey,
  type MatchStatus,
  type ServiceRequest,
  type ServiceType,
} from '../types/cricket';
import { ShareQrCard } from './ShareQrCard';

interface AdminViewProps {
  matches: CricketMatch[];
  onRefreshAll: () => Promise<void>;
  onOpenAuth: (portal: AuthPortal, mode?: 'signin' | 'signup') => void;
  onNotify: (msg: string) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({
  matches,
  onRefreshAll,
  onNotify,
}) => {
  const { user, isAdmin } = useAuth();

  const [allBookings, setAllBookings] = useState<MatchBooking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);

  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [joinRequestsLoading, setJoinRequestsLoading] = useState(false);

  const [serviceRequests, setServiceRequests] = useState<ServiceRequest[]>([]);
  const [serviceRequestsLoading, setServiceRequestsLoading] = useState(false);

  const [siteStats, setSiteStats] = useState<SiteStatsSnapshot>({
    totalViews: 0,
    uniqueVisitors: 0,
    matchesExplores: 0,
    servicesExplores: 0,
    whatsappJoins: 0,
  });
  const [statsLoading, setStatsLoading] = useState(false);

  const [requestTab, setRequestTab] = useState<'bookings' | 'services' | 'team'>('bookings');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create Match Form State
  const [title, setTitle] = useState('');
  const [operationType, setOperationType] = useState<ServiceType>('Turf Tournament & Matches');
  const [overs, setOvers] = useState<number>(20);
  const [format, setFormat] = useState<MatchFormat>('T20 Match');
  const [ballType, setBallType] = useState<BallType>('White Leather');
  const [venue, setVenue] = useState('');
  const [matchDate, setMatchDate] = useState(futureIsoDate(7));
  const [startTime, setStartTime] = useState('6:30 PM');
  const [feeAmount, setFeeAmount] = useState('350');
  const [maxSlots, setMaxSlots] = useState('22');
  const [captainName, setCaptainName] = useState(FOUNDER_NAME);
  const [imageKey, setImageKey] = useState<MatchImageKey>('night_turf_match');
  const [useCustomImage, setUseCustomImage] = useState(false);
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [customImageError, setCustomImageError] = useState<string | null>(null);
  const [compressingImage, setCompressingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [deletingAllMatches, setDeletingAllMatches] = useState(false);
  const [resettingFees, setResettingFees] = useState(false);

  const handleCustomImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCustomImageError(null);
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setCustomImageError('Please select a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setCustomImageError('Image is too large (max 12 MB).');
      return;
    }

    setCompressingImage(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Invalid image file'));
          img.onload = () => {
            const maxDimSteps = [900, 720, 560];
            const qualities = [0.78, 0.65, 0.52, 0.42];
            for (const maxW of maxDimSteps) {
              const scale = img.width > maxW ? maxW / img.width : 1;
              const width = Math.max(1, Math.round(img.width * scale));
              const height = Math.max(1, Math.round(img.height * scale));
              const canvas = document.createElement('canvas');
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                reject(new Error('Canvas not supported'));
                return;
              }
              ctx.drawImage(img, 0, 0, width, height);
              for (const q of qualities) {
                const encoded = canvas.toDataURL('image/jpeg', q);
                if (encoded.length <= BLUEPRINT_LIMITS.customImageUrl.max - 5000) {
                  resolve(encoded);
                  return;
                }
              }
            }
            reject(new Error('Image could not be compressed under limit'));
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });

      setCustomImageUrl(dataUrl);
    } catch {
      setCustomImageError('Could not process this image. Please try another photo or paste an https:// URL.');
    } finally {
      setCompressingImage(false);
    }
  };

  const loadAllClubBookings = async () => {
    if (!user || !isAdmin) return;
    setBookingsLoading(true);
    try {
      const q = query(collection(db, 'bookings'), limit(60));
      const snap = await getDocs(q);
      let list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MatchBooking, 'id'>),
      }));

      // Reset any legacy pre-check-in 'paid' test bookings so Collected Fees starts at ₹0
      const legacyPaid = list.filter(
        (b) => b.paymentStatus === 'paid' && b.paymentMethod !== 'Pay at Check-in / At Ground'
      );
      if (legacyPaid.length > 0) {
        const batch = writeBatch(db);
        for (const b of legacyPaid) {
          batch.update(doc(db, 'bookings', b.id), {
            paymentStatus: 'pending',
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        list = list.map((b) =>
          legacyPaid.some((lp) => lp.id === b.id) ? { ...b, paymentStatus: 'pending' } : b
        );
      }

      list.sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (b.status === 'pending' && a.status !== 'pending') return 1;
        return b.matchDate.localeCompare(a.matchDate);
      });
      setAllBookings(list);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'bookings');
    } finally {
      setBookingsLoading(false);
    }
  };

  const loadAllJoinRequests = async () => {
    if (!user || !isAdmin) return;
    setJoinRequestsLoading(true);
    try {
      const q = query(collection(db, 'joinRequests'), limit(60));
      const snap = await getDocs(q);
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<JoinRequest, 'id'>) }))
        .sort((a, b) => {
          if (a.status === 'pending' && b.status !== 'pending') return -1;
          if (b.status === 'pending' && a.status !== 'pending') return 1;
          return (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0);
        });
      setJoinRequests(list);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'joinRequests');
    } finally {
      setJoinRequestsLoading(false);
    }
  };

  const loadAllServiceRequests = async () => {
    if (!user || !isAdmin) return;
    setServiceRequestsLoading(true);
    try {
      const q = query(collection(db, 'serviceRequests'), limit(60));
      const snap = await getDocs(q);
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceRequest, 'id'>) }))
        .sort((a, b) => {
          if (a.status === 'pending' && b.status !== 'pending') return -1;
          if (b.status === 'pending' && a.status !== 'pending') return 1;
          return (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0);
        });
      setServiceRequests(list);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'serviceRequests');
    } finally {
      setServiceRequestsLoading(false);
    }
  };

  const loadSiteStats = async () => {
    if (!user || !isAdmin) return;
    setStatsLoading(true);
    try {
      const snap = await getDoc(doc(db, 'clubStats', 'overview'));
      if (snap.exists()) {
        const data = snap.data() as Partial<SiteStatsSnapshot>;
        setSiteStats({
          totalViews: typeof data.totalViews === 'number' ? data.totalViews : 0,
          uniqueVisitors: typeof data.uniqueVisitors === 'number' ? data.uniqueVisitors : 0,
          matchesExplores: typeof data.matchesExplores === 'number' ? data.matchesExplores : 0,
          servicesExplores: typeof data.servicesExplores === 'number' ? data.servicesExplores : 0,
          whatsappJoins: typeof data.whatsappJoins === 'number' ? data.whatsappJoins : 0,
          updatedAt: data.updatedAt,
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'clubStats/overview');
    } finally {
      setStatsLoading(false);
    }
  };

  useEffect(() => {
    if (user && isAdmin) {
      void loadAllClubBookings();
      void loadAllServiceRequests();
      void loadAllJoinRequests();
      void loadSiteStats();
    }
  }, [user, isAdmin]);

  const activePlayersCount = useMemo(() => {
    const keys = new Set<string>();
    for (const b of allBookings) {
      keys.add(b.playerPhone || b.playerUid);
    }
    for (const r of serviceRequests) {
      keys.add(r.playerPhone || r.uid);
    }
    for (const j of joinRequests) {
      keys.add(j.playerPhone || j.uid);
    }
    return keys.size;
  }, [allBookings, serviceRequests, joinRequests]);

  if (!user || !isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-white border border-[#E3E7E4] rounded-2xl p-8 sm:p-12">
          <ShieldCheck className="w-10 h-10 text-[#111C18] mx-auto" />
          <h1 className="font-display text-4xl font-bold text-[#111C18] tracking-tight mt-4">
            Restricted Area
          </h1>
          <p className="mt-3 text-sm text-[#52605A] max-w-md mx-auto leading-relaxed">
            This section is restricted to verified Campus Striker administrators.
          </p>
        </div>
      </div>
    );
  }

  const pendingBookings = allBookings.filter((b) => b.status === 'pending');
  const pendingServiceRequests = serviceRequests.filter((r) => r.status === 'pending');
  const pendingJoinRequests = joinRequests.filter((r) => r.status === 'pending');
  const totalCollected = allBookings
    .filter((b) => b.paymentStatus === 'paid')
    .reduce((sum, b) => sum + b.feeAmount, 0);

  const handleAcceptBooking = async (booking: MatchBooking) => {
    setBusyId(booking.id);
    try {
      await updateDoc(doc(db, 'bookings', booking.id), {
        status: 'confirmed',
        updatedAt: serverTimestamp(),
      });
      await Promise.all([loadAllClubBookings(), onRefreshAll()]);
      onNotify(`Accepted ${booking.playerName}'s slot for ${booking.matchTitle}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectBooking = async (booking: MatchBooking) => {
    setBusyId(booking.id);
    try {
      const matchRef = doc(db, 'matches', booking.matchId);
      const matchSnap = await getDoc(matchRef);
      const batch = writeBatch(db);

      batch.update(doc(db, 'bookings', booking.id), {
        status: 'rejected',
        paymentStatus: booking.paymentStatus === 'paid' ? 'refunded' : 'pending',
        updatedAt: serverTimestamp(),
      });

      if (matchSnap.exists()) {
        const matchData = matchSnap.data() as Omit<CricketMatch, 'id'>;
        batch.update(matchRef, {
          slotsFilled: Math.max(0, matchData.slotsFilled - 1),
          status: matchData.status === 'full' ? 'open' : matchData.status,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      await Promise.all([loadAllClubBookings(), onRefreshAll()]);
      onNotify(`Declined ${booking.playerName}'s request and released the match slot.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleResetCollectedFees = async () => {
    const paidBookings = allBookings.filter((b) => b.paymentStatus === 'paid');
    if (paidBookings.length === 0) {
      onNotify('Collected fees are already ₹0.');
      return;
    }
    setResettingFees(true);
    try {
      const batch = writeBatch(db);
      for (const b of paidBookings) {
        batch.update(doc(db, 'bookings', b.id), {
          paymentStatus: 'pending',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await loadAllClubBookings();
      onNotify('Collected fees reset to ₹0.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'bookings');
    } finally {
      setResettingFees(false);
    }
  };

  const handleMarkFeePaidAtGround = async (booking: MatchBooking) => {
    setBusyId(booking.id);
    try {
      await updateDoc(doc(db, 'bookings', booking.id), {
        paymentStatus: 'paid',
        updatedAt: serverTimestamp(),
      });
      await loadAllClubBookings();
      onNotify(`Recorded ${formatCurrency(booking.feeAmount)} paid at ground for ${booking.playerName}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewJoinRequest = async (req: JoinRequest, decision: 'accepted' | 'rejected') => {
    setBusyId(req.id);
    try {
      await updateDoc(doc(db, 'joinRequests', req.id), {
        status: decision,
        reviewedBy: FOUNDER_NAME,
        updatedAt: serverTimestamp(),
      });
      await loadAllJoinRequests();
      onNotify(
        decision === 'accepted'
          ? `Accepted ${req.playerName} into the Campus Striker squad.`
          : `Declined ${req.playerName}'s squad join request.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `joinRequests/${req.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewServiceRequest = async (
    req: ServiceRequest,
    decision: 'accepted' | 'rejected'
  ) => {
    setBusyId(req.id);
    try {
      await updateDoc(doc(db, 'serviceRequests', req.id), {
        status: decision,
        reviewedBy: FOUNDER_NAME,
        updatedAt: serverTimestamp(),
      });
      await loadAllServiceRequests();
      onNotify(
        decision === 'accepted'
          ? `Accepted ${req.playerName}'s ${req.serviceType} request.`
          : `Declined ${req.playerName}'s ${req.serviceType} request.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `serviceRequests/${req.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const safeTitle = clampString(title, BLUEPRINT_LIMITS.matchTitle.max);
    const safeVenue = clampString(venue, BLUEPRINT_LIMITS.venue.max);
    const safeStartTime = clampString(startTime, BLUEPRINT_LIMITS.startTime.max);
    const safeCaptain = clampString(captainName, BLUEPRINT_LIMITS.captainName.max);
    const safeDescription = clampString(description, BLUEPRINT_LIMITS.matchDescription.max);
    const fee = Math.max(0, Math.min(50000, Number(feeAmount) || 0));
    const slots = Math.max(2, Math.min(30, Math.round(Number(maxSlots) || 22)));

    if (safeTitle.length < 3) {
      setFormError('Match title must be at least 3 characters.');
      return;
    }
    if (!BLUEPRINT_LIMITS.dateRegex.test(matchDate)) {
      setFormError('Match date must be in YYYY-MM-DD format.');
      return;
    }

    const trimmedCustomImage = customImageUrl.trim();
    if (useCustomImage) {
      if (!trimmedCustomImage) {
        setFormError('Please upload a custom image or paste an https:// image URL.');
        return;
      }
      if (trimmedCustomImage.length > BLUEPRINT_LIMITS.customImageUrl.max) {
        setFormError('Custom image is too large. Please upload a smaller image or use an https:// URL.');
        return;
      }
      if (!isSafeCustomImageSrc(trimmedCustomImage)) {
        setFormError('Custom image must be a valid uploaded JPEG/PNG/WebP image or an https:// URL.');
        return;
      }
    }

    setCreating(true);
    const matchId = generateSafeId('match');
    const clampedOvers = Math.max(1, Math.min(50, Math.round(Number(overs) || 20)));
    try {
      await setDoc(doc(db, 'matches', matchId), {
        title: safeTitle,
        operationType,
        overs: clampedOvers,
        format,
        ballType,
        venue: safeVenue.length >= 3 ? safeVenue : 'Campus Striker Ground',
        matchDate,
        startTime: safeStartTime.length >= 3 ? safeStartTime : '6:30 PM',
        feeAmount: fee,
        currency: 'INR',
        maxSlots: slots,
        slotsFilled: 0,
        captainName: safeCaptain.length >= 2 ? safeCaptain : FOUNDER_NAME,
        description: safeDescription,
        imageKey,
        ...(useCustomImage && trimmedCustomImage ? { customImageUrl: trimmedCustomImage } : {}),
        status: 'open',
        visibility: 'public',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setTitle('');
      setDescription('');
      setUseCustomImage(false);
      setCustomImageUrl('');
      setCustomImageError(null);
      await onRefreshAll();
      onNotify(`Published available fixture: ${safeTitle} (${clampedOvers} Overs)`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `matches/${matchId}`);
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateMatchStatus = async (match: CricketMatch, nextStatus: MatchStatus) => {
    try {
      await updateDoc(doc(db, 'matches', match.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await onRefreshAll();
      onNotify(`Updated ${match.title} to ${nextStatus}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `matches/${match.id}`);
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    try {
      await deleteDoc(doc(db, 'matches', matchId));
      await onRefreshAll();
      onNotify('Match fixture deleted.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `matches/${matchId}`);
    }
  };

  const handleDeleteAllMatches = async () => {
    if (matches.length === 0) return;
    setDeletingAllMatches(true);
    try {
      const batch = writeBatch(db);
      for (const m of matches) {
        batch.delete(doc(db, 'matches', m.id));
      }
      await batch.commit();
      setConfirmClearAll(false);
      await onRefreshAll();
      onNotify('All fixtures removed. Host a new match whenever ready.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'matches');
    } finally {
      setDeletingAllMatches(false);
    }
  };

  const handleMarkBookingCompleted = async (booking: MatchBooking) => {
    setBusyId(booking.id);
    try {
      await updateDoc(doc(db, 'bookings', booking.id), {
        status: 'completed',
        updatedAt: serverTimestamp(),
      });
      await loadAllClubBookings();
      onNotify(`Marked ${booking.playerName}'s booking completed.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-white/15">
        <div>
          <p className="text-xs font-medium text-[#FDBA74]">
            Campus Striker Admin Portal · Founder &amp; Admin: {FOUNDER_NAME}
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-white tracking-tight mt-1">
            Club Control Center
          </h1>
        </div>
        <p className="text-xs font-medium text-slate-300">
          Only Admin-published open matches appear to players
        </p>
      </div>

      {/* Admin KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E3E7E4] rounded-xl p-5">
          <p className="text-xs text-[#52605A]">Pending Booking Requests</p>
          <p className="font-mono text-3xl font-semibold text-[#B45309] tabular-nums mt-1">
            {pendingBookings.length}
          </p>
        </div>
        <div className="bg-white border border-[#E3E7E4] rounded-xl p-5">
          <p className="text-xs text-[#52605A]">Pending Squad Requests</p>
          <p className="font-mono text-3xl font-semibold text-[#B45309] tabular-nums mt-1">
            {pendingJoinRequests.length}
          </p>
        </div>
        <div className="bg-white border border-[#E3E7E4] rounded-xl p-5">
          <p className="text-xs text-[#52605A]">Total Fixtures</p>
          <p className="font-mono text-3xl font-semibold text-[#111C18] tabular-nums mt-1">
            {matches.length}
          </p>
        </div>
        <div className="bg-white border border-[#E3E7E4] rounded-xl p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs text-[#52605A]">Collected Fees (At Ground)</p>
            <p className="font-mono text-3xl font-semibold text-[#0E5A3B] tabular-nums mt-1">
              {formatCurrency(totalCollected)}
            </p>
          </div>
          {totalCollected > 0 && (
            <button
              type="button"
              disabled={resettingFees}
              onClick={() => void handleResetCollectedFees()}
              className="mt-2 self-start text-[11px] font-semibold text-[#B42318] hover:underline disabled:opacity-50"
            >
              {resettingFees ? 'Resetting...' : 'Reset Collected Fees to ₹0'}
            </button>
          )}
        </div>
      </div>

      {/* Visitors, Users & Explore Views (Admin Only) */}
      <section className="bg-white border border-[#E3E7E4] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E3E7E4]">
          <div>
            <p className="text-xs font-medium text-[#0E5A3B]">Live Website Traffic (Admin Only)</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111C18] tracking-tight mt-0.5">
              Visitors, Active Users &amp; Explore Views
            </h2>
          </div>
          <button
            type="button"
            disabled={statsLoading}
            onClick={() => {
              void loadSiteStats();
              void loadAllClubBookings();
              void loadAllServiceRequests();
              void loadAllJoinRequests();
            }}
            className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-[#111C18] bg-[#F1F4F2] hover:bg-[#E3E7E4] rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${statsLoading ? 'animate-spin' : ''}`} />
            {statsLoading ? 'Refreshing...' : 'Refresh Counts'}
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          <div className="rounded-xl bg-[#F4F7F5] border border-[#E3E7E4] p-4">
            <div className="flex items-center gap-1.5 text-xs text-[#52605A]">
              <Users className="w-3.5 h-3.5 text-[#0E5A3B]" />
              <span>Unique Visitors</span>
            </div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#111C18] tabular-nums mt-1.5">
              {statsLoading ? '—' : siteStats.uniqueVisitors}
            </p>
            <p className="text-[11px] text-[#52605A] mt-0.5">New devices/users</p>
          </div>

          <div className="rounded-xl bg-[#F4F7F5] border border-[#E3E7E4] p-4">
            <div className="flex items-center gap-1.5 text-xs text-[#52605A]">
              <Eye className="w-3.5 h-3.5 text-[#0E5A3B]" />
              <span>Total Site Views</span>
            </div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#111C18] tabular-nums mt-1.5">
              {statsLoading ? '—' : siteStats.totalViews}
            </p>
            <p className="text-[11px] text-[#52605A] mt-0.5">Explore sessions</p>
          </div>

          <div className="rounded-xl bg-[#F4F7F5] border border-[#E3E7E4] p-4">
            <div className="flex items-center gap-1.5 text-xs text-[#52605A]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0E5A3B]" />
              <span>Players Joined / Added</span>
            </div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#0E5A3B] tabular-nums mt-1.5">
              {activePlayersCount}
            </p>
            <p className="text-[11px] text-[#52605A] mt-0.5">Bookings &amp; requests</p>
          </div>

          <div className="rounded-xl bg-[#F4F7F5] border border-[#E3E7E4] p-4">
            <div className="flex items-center gap-1.5 text-xs text-[#52605A]">
              <Eye className="w-3.5 h-3.5 text-[#0E5A3B]" />
              <span>Matches Explored</span>
            </div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#111C18] tabular-nums mt-1.5">
              {statsLoading ? '—' : siteStats.matchesExplores}
            </p>
            <p className="text-[11px] text-[#52605A] mt-0.5">Matches page views</p>
          </div>

          <div className="rounded-xl bg-[#F4F7F5] border border-[#E3E7E4] p-4">
            <div className="flex items-center gap-1.5 text-xs text-[#52605A]">
              <Eye className="w-3.5 h-3.5 text-[#0E5A3B]" />
              <span>Services Explored</span>
            </div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#111C18] tabular-nums mt-1.5">
              {statsLoading ? '—' : siteStats.servicesExplores}
            </p>
            <p className="text-[11px] text-[#52605A] mt-0.5">Services page views</p>
          </div>

          <div className="rounded-xl bg-[#16A34A]/10 border border-[#16A34A]/30 p-4">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
              <Users className="w-3.5 h-3.5 text-[#16A34A]" />
              <span>WhatsApp Group</span>
            </div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#15803D] tabular-nums mt-1.5">
              {statsLoading ? '—' : siteStats.whatsappJoins}
            </p>
            <p className="text-[11px] text-[#15803D] mt-0.5">Added via website</p>
          </div>
        </div>
      </section>

      {/* Share Website QR Poster (WhatsApp & Instagram) */}
      <ShareQrCard compact onNotify={onNotify} />

      {/* Player Requests Approval Center (Top Priority Admin Queue) */}
      <section className="bg-white border border-[#E3E7E4] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E3E7E4]">
          <div>
            <p className="text-xs font-medium text-[#0E5A3B]">Admin Approval Queue</p>
            <h2 className="font-display text-3xl font-bold text-[#111C18] tracking-tight mt-0.5">
              Player Requests — Accept or Decline
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#ECEFED] rounded-xl">
              <button
                type="button"
                onClick={() => setRequestTab('bookings')}
                className={`min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  requestTab === 'bookings'
                    ? 'bg-white text-[#111C18] shadow-xs'
                    : 'text-[#52605A] hover:text-[#111C18]'
                }`}
              >
                Match Requests ({pendingBookings.length} pending)
              </button>
              <button
                type="button"
                onClick={() => setRequestTab('services')}
                className={`min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  requestTab === 'services'
                    ? 'bg-white text-[#111C18] shadow-xs'
                    : 'text-[#52605A] hover:text-[#111C18]'
                }`}
              >
                Service &amp; Nets ({pendingServiceRequests.length} pending)
              </button>
              <button
                type="button"
                onClick={() => setRequestTab('team')}
                className={`min-h-[40px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  requestTab === 'team'
                    ? 'bg-white text-[#111C18] shadow-xs'
                    : 'text-[#52605A] hover:text-[#111C18]'
                }`}
              >
                Squad Join Requests ({pendingJoinRequests.length} pending)
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                void loadAllClubBookings();
                void loadAllServiceRequests();
                void loadAllJoinRequests();
              }}
              className="min-h-[40px] px-3 text-xs font-semibold text-[#0E5A3B] hover:underline whitespace-nowrap"
            >
              Refresh
            </button>
          </div>
        </div>

        {requestTab === 'bookings' ? (
          bookingsLoading ? (
            <p className="text-xs text-[#52605A]">Loading match booking requests...</p>
          ) : allBookings.length === 0 ? (
            <p className="text-sm text-[#52605A]">
              No match booking requests yet. When players book a slot, their request will appear
              here for your approval.
            </p>
          ) : (
            <div className="divide-y divide-[#E3E7E4]">
              {allBookings.map((b) => (
                <div
                  key={b.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#52605A]">
                      <span className="font-semibold text-[#111C18]">{b.playerName}</span>
                      {b.playerPhone && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-[#0E5A3B] tabular-nums">
                            {formatIndianPhoneDisplay(b.playerPhone)}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{b.playingRole}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">Code: {b.confirmationCode}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          b.status === 'pending'
                            ? 'font-semibold text-[#B45309]'
                            : b.status === 'confirmed' || b.status === 'completed'
                              ? 'font-semibold text-[#0E5A3B]'
                              : 'font-semibold text-[#B42318]'
                        }
                      >
                        Status: {b.status === 'pending' ? 'Pending Approval' : b.status}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#111C18]">
                      {b.matchTitle} ·{' '}
                      <span className="font-mono font-normal text-xs text-[#52605A] tabular-nums">
                        {formatMatchDate(b.matchDate)} ({b.startTime})
                      </span>
                    </p>
                    <p className="text-xs text-[#52605A] font-mono tabular-nums">
                      Fee: {formatCurrency(b.feeAmount)} (Pay at Check-in / At Ground ·{' '}
                      {b.paymentStatus === 'paid'
                        ? 'Paid at Ground'
                        : b.paymentStatus === 'refunded'
                          ? 'Released'
                          : 'Due at Ground'}
                      ) · Ref: {b.paymentReference}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {b.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => void handleAcceptBooking(b)}
                          className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Accept Request
                        </button>
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => void handleRejectBooking(b)}
                          className="min-h-[40px] px-4 py-2 text-xs font-semibold text-[#B42318] bg-[#FEF3F2] hover:bg-[#FEE4E2] rounded-xl inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                        >
                          <X className="w-3.5 h-3.5" />
                          Decline
                        </button>
                      </>
                    )}
                    {b.status === 'confirmed' && b.paymentStatus === 'pending' && (
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => void handleMarkFeePaidAtGround(b)}
                        className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-[#111C18] bg-[#ECEFED] hover:bg-[#DDE3DF] rounded-xl transition-colors whitespace-nowrap"
                      >
                        Mark Fee Paid at Ground
                      </button>
                    )}
                    {b.status === 'confirmed' && (
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => void handleMarkBookingCompleted(b)}
                        className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-[#0E5A3B] bg-[#0E5A3B]/10 hover:bg-[#0E5A3B]/15 rounded-xl transition-colors whitespace-nowrap"
                      >
                        Mark Match Played
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : requestTab === 'services' ? (
          serviceRequestsLoading ? (
            <p className="text-xs text-[#52605A]">Loading service requests...</p>
          ) : serviceRequests.length === 0 ? (
            <p className="text-sm text-[#52605A]">
              No service or net booking requests yet. Players can tap Book a Nets or use Services
              to send a request for your approval.
            </p>
          ) : (
            <div className="divide-y divide-[#E3E7E4]">
              {serviceRequests.map((req) => (
                <div
                  key={req.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#52605A]">
                      <span className="font-semibold text-[#111C18] text-sm">{req.playerName}</span>
                      {req.playerPhone && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-[#0E5A3B] tabular-nums">
                            {formatIndianPhoneDisplay(req.playerPhone)}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          req.serviceType === 'Book a Nets' ? 'text-[#EA580C]' : 'text-[#0E5A3B]'
                        }`}
                      >
                        {req.serviceType}
                      </span>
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
                    <p className="text-xs text-[#52605A]">
                      Status:{' '}
                      <span
                        className={
                          req.status === 'pending'
                            ? 'font-semibold text-[#B45309]'
                            : req.status === 'accepted'
                              ? 'font-semibold text-[#0E5A3B]'
                              : 'font-semibold text-[#B42318]'
                        }
                      >
                        {req.status === 'pending'
                          ? 'Pending Review'
                          : req.status === 'accepted'
                            ? `Accepted by ${req.reviewedBy || FOUNDER_NAME}`
                            : 'Declined'}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {req.status !== 'accepted' && (
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => void handleReviewServiceRequest(req, 'accepted')}
                        className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Accept Request
                      </button>
                    )}
                    {req.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => void handleReviewServiceRequest(req, 'rejected')}
                        className="min-h-[40px] px-4 py-2 text-xs font-semibold text-[#B42318] bg-[#FEF3F2] hover:bg-[#FEE4E2] rounded-xl inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                      >
                        <X className="w-3.5 h-3.5" />
                        Decline
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : joinRequestsLoading ? (
          <p className="text-xs text-[#52605A]">Loading squad join requests...</p>
        ) : joinRequests.length === 0 ? (
          <p className="text-sm text-[#52605A]">
            No squad join requests yet. Players can submit a request from their Profile page to
            join Campus Striker.
          </p>
        ) : (
          <div className="divide-y divide-[#E3E7E4]">
            {joinRequests.map((req) => (
              <div
                key={req.id}
                className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#52605A]">
                    <span className="font-semibold text-[#111C18] text-sm">{req.playerName}</span>
                    {req.playerPhone && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-[#0E5A3B] tabular-nums">
                          {formatIndianPhoneDisplay(req.playerPhone)}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{req.playingRole}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#111C18]">{req.preferredLocation}</span>
                    <span aria-hidden="true">·</span>
                    <span>{req.preferredFormat}</span>
                  </div>
                  {req.note && (
                    <p className="text-xs text-[#32403A] leading-relaxed">{req.note}</p>
                  )}
                  <p className="text-xs text-[#52605A]">
                    Status:{' '}
                    <span
                      className={
                        req.status === 'pending'
                          ? 'font-semibold text-[#B45309]'
                          : req.status === 'accepted'
                            ? 'font-semibold text-[#0E5A3B]'
                            : 'font-semibold text-[#B42318]'
                      }
                    >
                      {req.status === 'pending'
                        ? 'Pending Review'
                        : req.status === 'accepted'
                          ? `Accepted by ${req.reviewedBy || FOUNDER_NAME}`
                          : 'Declined'}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {req.status !== 'accepted' && (
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => void handleReviewJoinRequest(req, 'accepted')}
                      className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accept Player
                    </button>
                  )}
                  {req.status !== 'rejected' && (
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => void handleReviewJoinRequest(req, 'rejected')}
                      className="min-h-[40px] px-4 py-2 text-xs font-semibold text-[#B42318] bg-[#FEF3F2] hover:bg-[#FEE4E2] rounded-xl inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      <X className="w-3.5 h-3.5" />
                      Decline
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Host New Match Form */}
        <form
          onSubmit={handleCreateMatch}
          className="lg:col-span-5 bg-white border border-[#E3E7E4] rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Plus className="w-5 h-5 text-[#0E5A3B]" />
            <h2 className="font-display text-2xl font-bold text-[#111C18]">Host New Match</h2>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605A] mb-1">Fixture Title</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Sunday Turf Clash"
              className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111C18] mb-2">
              Operation Select Button
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SERVICE_TYPES.map((op) => {
                const selected = operationType === op;
                return (
                  <button
                    key={op}
                    type="button"
                    onClick={() => setOperationType(op)}
                    className={`min-h-[42px] px-3 py-2 text-xs font-semibold rounded-xl border text-left transition-colors ${
                      selected
                        ? 'border-[#0E5A3B] bg-[#0E5A3B] text-white'
                        : 'border-[#D4DCD7] bg-[#F7F8F6] text-[#111C18] hover:border-[#0E5A3B]'
                    }`}
                  >
                    {op}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="block text-xs font-semibold text-[#111C18]">
                Over Button (Select Overs)
              </label>
              <span className="font-mono text-xs font-semibold text-[#0E5A3B] tabular-nums">
                {overs} Overs
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {MATCH_OVER_OPTIONS.map((overCount) => {
                const selected = overs === overCount;
                return (
                  <button
                    key={overCount}
                    type="button"
                    onClick={() => setOvers(overCount)}
                    className={`min-h-[40px] px-2 py-1.5 text-xs font-mono font-semibold rounded-xl border transition-colors ${
                      selected
                        ? 'border-[#0E5A3B] bg-[#0E5A3B] text-white'
                        : 'border-[#D4DCD7] bg-[#F7F8F6] text-[#111C18] hover:border-[#0E5A3B]'
                    }`}
                  >
                    {overCount} Ov
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <label htmlFor="custom-overs-input" className="text-[11px] text-[#52605A] shrink-0">
                Custom Overs (1–50):
              </label>
              <input
                id="custom-overs-input"
                type="number"
                min={1}
                max={50}
                value={overs}
                onChange={(e) => {
                  const next = Math.max(1, Math.min(50, Math.round(Number(e.target.value) || 1)));
                  setOvers(next);
                }}
                className="w-24 min-h-[38px] px-2.5 py-1 text-xs font-mono tabular-nums bg-white border border-[#D4DCD7] rounded-lg focus:outline-none focus:border-[#0E5A3B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#52605A] mb-1">Format</label>
              <select
                value={format}
                onChange={(e) => {
                  const nextFormat = e.target.value as MatchFormat;
                  setFormat(nextFormat);
                  if (nextFormat === 'Tennis Match') {
                    setBallType('Tennis Ball');
                  }
                }}
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl"
              >
                {MATCH_FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#52605A] mb-1">Ball Type</label>
              <select
                value={ballType}
                onChange={(e) => setBallType(e.target.value as BallType)}
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl"
              >
                {BALL_TYPES.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605A] mb-1">Venue / Ground</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Enter venue or ground name"
              className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#52605A] mb-1">Match Date</label>
              <input
                type="date"
                required
                value={matchDate}
                onChange={(e) => setMatchDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-white border border-[#D4DCD7] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#52605A] mb-1">Start Time</label>
              <input
                type="text"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                placeholder="6:30 PM"
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#52605A] mb-1">Fee (₹ INR)</label>
              <input
                type="number"
                min={0}
                max={50000}
                value={feeAmount}
                onChange={(e) => setFeeAmount(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4DCD7] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#52605A] mb-1">Max Slots</label>
              <input
                type="number"
                min={2}
                max={30}
                value={maxSlots}
                onChange={(e) => setMaxSlots(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4DCD7] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#52605A] mb-1">Photo</label>
              <select
                value={useCustomImage ? 'custom' : imageKey}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'custom') {
                    setUseCustomImage(true);
                  } else {
                    setUseCustomImage(false);
                    setCustomImageError(null);
                    setImageKey(val as MatchImageKey);
                  }
                }}
                className="w-full min-h-[44px] px-2 py-2 text-xs bg-white border border-[#D4DCD7] rounded-xl"
              >
                <option value="night_turf_match">Floodlit Turf</option>
                <option value="hero_cricket_turf">Leather Oval</option>
                <option value="net_practice_session">Practice Nets</option>
                <option value="team_huddle_pavilion">Campus Striker Squad</option>
                <option value="custom">Custom Image</option>
              </select>
            </div>
          </div>

          {useCustomImage && (
            <div className="p-3 bg-[#F6F8F6] border border-[#D4DCD7] rounded-xl space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#111C18]">Custom Match Photo</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleCustomImageFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={compressingImage}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-lg transition-colors disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  {compressingImage ? 'Processing...' : 'Upload Photo'}
                </button>
              </div>

              <input
                type="url"
                value={customImageUrl.startsWith('data:') ? '' : customImageUrl}
                onChange={(e) => {
                  setCustomImageError(null);
                  setCustomImageUrl(e.target.value);
                }}
                placeholder={
                  customImageUrl.startsWith('data:')
                    ? 'Photo uploaded — paste https:// URL to replace'
                    : 'Or paste image URL (https://...)'
                }
                className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-[#D4DCD7] rounded-lg focus:outline-none focus:border-[#0E5A3B]"
              />

              {customImageError && (
                <p className="text-[11px] text-[#B42318]">{customImageError}</p>
              )}

              {customImageUrl && isSafeCustomImageSrc(customImageUrl) && (
                <div className="relative rounded-lg overflow-hidden border border-[#D4DCD7] aspect-[4/3] max-w-[220px] bg-[#111C18]">
                  <img
                    src={customImageUrl}
                    alt="Custom match preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label="Remove custom image"
                    onClick={() => {
                      setCustomImageUrl('');
                      setCustomImageError(null);
                    }}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center transition-colors"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              <p className="text-[11px] text-[#52605A]">
                JPEG, PNG, or WebP supported. Uploaded photos are auto-compressed for fast loading.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#52605A] mb-1">Lead Captain</label>
            <input
              type="text"
              required
              value={captainName}
              onChange={(e) => setCaptainName(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605A] mb-1">
              Match Details &amp; Kit Notes
            </label>
            <textarea
              rows={3}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include ball details, reporting time, and ground info..."
              className="w-full px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl"
            />
          </div>

          {formError && <p className="text-xs text-[#B42318]">{formError}</p>}

          <button
            type="submit"
            disabled={creating}
            className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors disabled:opacity-60"
          >
            {creating ? 'Publishing Fixture...' : 'Publish Match to Public Schedule'}
          </button>
        </form>

        {/* Manage Fixtures */}
        <div className="lg:col-span-7 bg-white border border-[#E3E7E4] rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#111C18]">Manage Fixtures</h2>
              <p className="text-xs text-[#52605A] mt-0.5">
                Players only see Open matches with available spots.
              </p>
            </div>
            {matches.length > 0 && (
              <div className="flex items-center gap-2">
                {confirmClearAll ? (
                  <>
                    <button
                      type="button"
                      disabled={deletingAllMatches}
                      onClick={() => void handleDeleteAllMatches()}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-white bg-[#B42318] hover:bg-[#912018] rounded-lg transition-colors disabled:opacity-60"
                    >
                      {deletingAllMatches ? 'Deleting...' : 'Confirm Remove All'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#111C18] bg-[#F1F4F2] hover:bg-[#E3E7E4] rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#B42318] bg-[#FEF3F2] hover:bg-[#FEE4E2] rounded-lg transition-colors"
                  >
                    Remove All Matches
                  </button>
                )}
              </div>
            )}
          </div>

          {matches.length === 0 ? (
            <p className="text-sm text-[#52605A]">
              No matches published yet. Use the Host New Match form on the left to add matches with
              Operation and Over options.
            </p>
          ) : (
            <div className="divide-y divide-[#E3E7E4]">
              {matches.map((m) => (
                <div
                  key={m.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#0E5A3B] truncate">
                      {m.operationType ? `${m.operationType} · ` : ''}
                      {m.overs ? `${m.overs} Overs · ` : ''}
                      {m.format}
                    </p>
                    <p className="text-sm font-semibold text-[#111C18] truncate mt-0.5">{m.title}</p>
                    <p className="text-xs text-[#52605A] font-mono tabular-nums mt-0.5">
                      {formatMatchDate(m.matchDate)} · {m.slotsFilled}/{m.maxSlots} slots ·{' '}
                      {formatCurrency(m.feeAmount)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Status for ${m.title}`}
                      value={m.status}
                      onChange={(e) =>
                        void handleUpdateMatchStatus(m, e.target.value as MatchStatus)
                      }
                      className="min-h-[40px] px-2.5 py-1.5 text-xs font-medium bg-[#F7F8F6] border border-[#D4DCD7] rounded-lg"
                    >
                      <option value="open">Open</option>
                      <option value="full">Full</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleDeleteMatch(m.id)}
                      aria-label={`Delete ${m.title}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#52605A] hover:text-[#B42318] hover:bg-[#FEF3F2]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
