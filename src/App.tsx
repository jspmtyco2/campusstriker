import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Calendar, CheckCircle2, Home, Layers, ShieldCheck, Ticket, User, X } from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { AdminView } from './components/AdminView';
import { AuthModal } from './components/AuthModal';
import { BookingModal } from './components/BookingModal';
import { BookingsView } from './components/BookingsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { MatchesView } from './components/MatchesView';
import { ProfileView } from './components/ProfileView';
import { ServicesView } from './components/ServicesView';
import { WHATSAPP_GROUP_URL, WhatsAppJoinPopup } from './components/WhatsAppJoinPopup';
import { AuthProvider, useAuth, type AuthPortal } from './contexts/AuthContext';
import { trackSectionExplore, trackSiteVisit, trackWhatsAppJoinClick } from './lib/analytics';
import { db, FOUNDER_NAME, handleFirestoreError, OperationType } from './lib/firebase';
import {
  getLocalBookings,
  getLocalServiceRequestIds,
  replaceLocalBookings,
} from './lib/guestPlayer';
import { LEGACY_STARTER_MATCH_IDS } from './lib/starterData';
import type { CricketMatch, MatchBooking, NavTab, ServiceRequest } from './types/cricket';

const CLUB_LOGO_URL = '/assets/aistudio/Campus_Strikers_Cricket_Club_Emblem_ca8c970b.png';
const SEEN_ACCEPTED_KEY = 'cs_seen_accepted_service_ids_v1';

function getSeenAcceptedIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEN_ACCEPTED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function markAcceptedIdSeen(id: string): void {
  try {
    const set = getSeenAcceptedIds();
    set.add(id);
    window.localStorage.setItem(SEEN_ACCEPTED_KEY, JSON.stringify(Array.from(set).slice(-60)));
  } catch {
    // ignore storage errors
  }
}

function CampusStrikerShell() {
  const { user, authReady, isVerified, isAdmin, activePortal, logout } = useAuth();

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalPortal, setAuthModalPortal] = useState<AuthPortal>('player');
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup'>('signin');

  const [matches, setMatches] = useState<CricketMatch[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(true);

  const [bookings, setBookings] = useState<MatchBooking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);

  const [bookingMatch, setBookingMatch] = useState<CricketMatch | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [serviceWatchVersion, setServiceWatchVersion] = useState(0);
  const [acceptedAlerts, setAcceptedAlerts] = useState<ServiceRequest[]>([]);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 4000);
  }, []);

  const loadMatches = useCallback(async () => {
    setMatchesLoading(true);
    try {
      const q = query(
        collection(db, 'matches'),
        where('visibility', '==', 'public'),
        limit(40)
      );
      const snap = await getDocs(q);
      const list = snap.docs
        .filter((d) => !LEGACY_STARTER_MATCH_IDS.has(d.id))
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CricketMatch, 'id'>) }))
        .sort((a, b) => a.matchDate.localeCompare(b.matchDate));
      setMatches(list);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'matches');
    } finally {
      setMatchesLoading(false);
    }
  }, []);

  const loadBookings = useCallback(async () => {
    if (!authReady) return;
    setBookingsLoading(true);
    try {
      if (user && isVerified) {
        const q = query(
          collection(db, 'bookings'),
          where('playerUid', '==', user.uid),
          limit(50)
        );
        const snap = await getDocs(q);
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MatchBooking, 'id'>) }))
          .sort((a, b) => b.matchDate.localeCompare(a.matchDate));
        setBookings(list);
      } else {
        const localSaved = getLocalBookings();
        if (localSaved.length === 0) {
          setBookings([]);
          return;
        }
        const refreshed = await Promise.all(
          localSaved.map(async (item) => {
            try {
              const snap = await getDoc(doc(db, 'bookings', item.id));
              if (snap.exists()) {
                return { id: snap.id, ...(snap.data() as Omit<MatchBooking, 'id'>) };
              }
            } catch {
              // keep local cached copy if temporarily unreachable
            }
            return item;
          })
        );
        const sorted = refreshed.sort((a, b) => b.matchDate.localeCompare(a.matchDate));
        replaceLocalBookings(sorted);
        setBookings(sorted);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'bookings');
    } finally {
      setBookingsLoading(false);
    }
  }, [authReady, user, isVerified]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadMatches(), loadBookings()]);
  }, [loadMatches, loadBookings]);

  useEffect(() => {
    void loadMatches();
  }, [loadMatches]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  useEffect(() => {
    if (!authReady || isAdmin) return;
    void trackSiteVisit(false);
  }, [authReady, isAdmin]);

  // Real-time listener: ONLY notifies player when Admin ACCEPTS their Book a Nets / service request
  useEffect(() => {
    if (!authReady || isAdmin) return;

    const handleAcceptedDoc = (req: ServiceRequest) => {
      if (req.status !== 'accepted') return;
      if (getSeenAcceptedIds().has(req.id)) return;
      setAcceptedAlerts((prev) => (prev.some((x) => x.id === req.id) ? prev : [req, ...prev]));
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(`Campus Striker: ${req.serviceType} Accepted!`, {
            body: `Your request for ${req.preferredDate}${req.location ? ` at ${req.location}` : ''} was accepted by ${req.reviewedBy || FOUNDER_NAME}.`,
          });
        } catch {
          // ignore browser notification failures
        }
      }
    };

    const unsubs: (() => void)[] = [];
    if (user && isVerified) {
      const q = query(collection(db, 'serviceRequests'), where('uid', '==', user.uid), limit(25));
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            snap.docs.forEach((d) => {
              handleAcceptedDoc({ id: d.id, ...(d.data() as Omit<ServiceRequest, 'id'>) });
            });
          },
          () => {
            // ignore transient snapshot permission/network hiccups
          }
        )
      );
    } else {
      const ids = getLocalServiceRequestIds().slice(0, 15);
      for (const id of ids) {
        unsubs.push(
          onSnapshot(
            doc(db, 'serviceRequests', id),
            (snap) => {
              if (!snap.exists()) return;
              handleAcceptedDoc({ id: snap.id, ...(snap.data() as Omit<ServiceRequest, 'id'>) });
            },
            () => {
              // ignore deleted/missing guest requests
            }
          )
        );
      }
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, isAdmin, user, isVerified, serviceWatchVersion]);

  const dismissAcceptedAlert = (id: string) => {
    markAcceptedIdSeen(id);
    setAcceptedAlerts((prev) => prev.filter((item) => item.id !== id));
  };

  // Automatically remove any pre-seeded starter matches from Firestore once Admin signs in
  useEffect(() => {
    if (!authReady || !user || !isAdmin) return;
    let cancelled = false;
    void (async () => {
      try {
        const snap = await getDocs(query(collection(db, 'matches'), limit(50)));
        const legacyDocs = snap.docs.filter((d) => LEGACY_STARTER_MATCH_IDS.has(d.id));
        if (legacyDocs.length === 0 || cancelled) return;
        const batch = writeBatch(db);
        for (const d of legacyDocs) {
          batch.delete(d.ref);
        }
        await batch.commit();
        if (!cancelled) {
          await loadMatches();
        }
      } catch {
        // Admin purge failure should not block UI rendering
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, isAdmin, loadMatches]);

  // Private direct route (#admin-access) known only to the Club Admin
  useEffect(() => {
    const checkHash = () => {
      if (window.location.hash === '#admin-access') {
        if (isAdmin) {
          setActiveTab('admin');
        } else {
          setAuthModalPortal('admin');
          setAuthModalMode('signin');
          setAuthModalOpen(true);
        }
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, [isAdmin]);

  const userBookingsByMatch = useMemo(() => {
    const map: Record<string, MatchBooking> = {};
    for (const b of bookings) {
      map[b.matchId] = b;
    }
    return map;
  }, [bookings]);

  const handleOpenAuth = useCallback((portal: AuthPortal = 'admin', mode: 'signin' | 'signup' = 'signin') => {
    setAuthModalPortal(portal);
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const handleAuthSuccess = useCallback(
    (portal: AuthPortal) => {
      if (portal === 'admin') {
        setActiveTab('admin');
        notify(`Signed in to Founder & Admin Portal (${FOUNDER_NAME}).`);
      } else {
        notify('Welcome to Campus Striker! Your player account is active.');
      }
    },
    [notify]
  );

  const showAdminNav = Boolean(user && isAdmin);

  const desktopNavItems: { id: NavTab; label: string }[] = showAdminNav
    ? [
        { id: 'home', label: 'Home' },
        { id: 'matches', label: 'Matches' },
        { id: 'services', label: 'Services' },
        { id: 'admin', label: 'Admin' },
        { id: 'profile', label: 'Profile' },
      ]
    : [
        { id: 'home', label: 'Home' },
        { id: 'matches', label: 'Matches' },
        { id: 'services', label: 'Services' },
        { id: 'bookings', label: 'Bookings' },
        { id: 'profile', label: 'Profile' },
      ];

  const mobileNavItems: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] =
    showAdminNav
      ? [
          { id: 'home', label: 'Home', icon: Home },
          { id: 'matches', label: 'Matches', icon: Calendar },
          { id: 'services', label: 'Services', icon: Layers },
          { id: 'admin', label: 'Admin', icon: ShieldCheck },
          { id: 'profile', label: 'Profile', icon: User },
        ]
      : [
          { id: 'home', label: 'Home', icon: Home },
          { id: 'matches', label: 'Matches', icon: Calendar },
          { id: 'services', label: 'Services', icon: Layers },
          { id: 'bookings', label: 'Bookings', icon: Ticket },
          { id: 'profile', label: 'Profile', icon: User },
        ];

  const handleNavigate = (tab: NavTab) => {
    setActiveTab(tab);
    if (!isAdmin && (tab === 'matches' || tab === 'services')) {
      void trackSectionExplore(tab, false);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col cs-page-bg text-[#111C18]">
      {/* Top Bar Contract: Single Row, 3 Zones (Wordmark — 5 Nav Links — 1 Primary CTA) */}
      <header className="sticky top-0 z-30 bg-[#081526]/92 backdrop-blur-md border-b border-white/12">
        <div className="max-w-7xl mx-auto h-14 md:h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Small Club Logo + Wordmark */}
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E5A3B] rounded"
          >
            <img
              src={CLUB_LOGO_URL}
              alt="Campus Strikers Cricket Club logo"
              className="w-9 h-9 sm:w-10 sm:h-10 object-contain shrink-0"
            />
            <span className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-white">
              CAMPUS STRIKER
            </span>
          </button>

          {/* Zone 2: 5 concise single-line text nav links (Desktop / Tablet) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
          >
            {desktopNavItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#F97316] text-white font-semibold'
                      : 'border-transparent hover:text-white hover:border-white/30'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action (Admin Login / Log Out only) */}
          <div className="flex items-center shrink-0">
            {isAdmin ? (
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  handleNavigate('home');
                  notify('Logged out of Admin Portal.');
                }}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/15 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Admin Log Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleOpenAuth('admin', 'signin')}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Admin Login
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-20 md:pb-8">
        {activeTab === 'home' && (
          <HomeView
            matches={matches}
            matchesLoading={matchesLoading}
            userBookingsByMatch={userBookingsByMatch}
            onNavigate={handleNavigate}
            onSelectBookMatch={(m) => setBookingMatch(m)}
            onOpenAuth={handleOpenAuth}
            onNotify={notify}
          />
        )}

        {activeTab === 'matches' && (
          <MatchesView
            matches={matches}
            loading={matchesLoading}
            userBookingsByMatch={userBookingsByMatch}
            onSelectBookMatch={(m) => setBookingMatch(m)}
            onNavigate={handleNavigate}
          />
        )}

        {activeTab === 'services' && (
          <ServicesView
            matches={matches}
            userBookingsByMatch={userBookingsByMatch}
            onSelectBookMatch={(m) => setBookingMatch(m)}
            onOpenAuth={handleOpenAuth}
            onNavigate={handleNavigate}
            onNotify={notify}
            onRequestCreated={() => setServiceWatchVersion((v) => v + 1)}
          />
        )}

        {activeTab === 'bookings' && (
          <BookingsView
            bookings={bookings}
            loading={bookingsLoading}
            onRefreshAll={refreshAll}
            onOpenAuth={handleOpenAuth}
            onNavigate={handleNavigate}
            onNotify={notify}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            bookingsCount={bookings.length}
            onOpenAuth={handleOpenAuth}
            onNavigate={handleNavigate}
            onNotify={notify}
          />
        )}

        {activeTab === 'admin' && (
          <AdminView
            matches={matches}
            onRefreshAll={refreshAll}
            onOpenAuth={handleOpenAuth}
            onNotify={notify}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="hidden md:block bg-[#081526]/92 border-t border-white/12">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-300">
          <div className="flex items-center gap-3">
            <img
              src={CLUB_LOGO_URL}
              alt="Campus Strikers Cricket Club logo"
              className="w-10 h-10 object-contain shrink-0"
            />
            <div>
              <p className="font-display text-lg font-bold text-white tracking-tight">
                CAMPUS STRIKER
              </p>
              <p className="mt-0.5 text-slate-400">
                Founder: {FOUNDER_NAME}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => handleNavigate('matches')}
              className="hover:text-white transition-colors"
            >
              Upcoming Matches
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('services')}
              className="hover:text-white transition-colors"
            >
              Services
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('bookings')}
              className="hover:text-white transition-colors"
            >
              My Bookings
            </button>
            <a
              href={WHATSAPP_GROUP_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void trackWhatsAppJoinClick(isAdmin)}
              className="text-[#86EFAC] hover:text-white font-semibold transition-colors"
            >
              Join WhatsApp Group
            </a>
            {isAdmin ? (
              <button
                type="button"
                onClick={() => handleNavigate('admin')}
                className="font-semibold text-[#FDBA74] hover:underline transition-colors"
              >
                Admin Portal
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleOpenAuth('admin', 'signin')}
                className="hover:text-white transition-colors"
              >
                Admin Login
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Tab Bar (Thumb-Zone Navigation, Total Sticky <= 15% Viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#081526]/95 backdrop-blur-md border-t border-white/12 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-[#FDBA74]' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold tracking-tight leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <AuthModal
        open={authModalOpen}
        initialPortal={authModalPortal}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      <BookingModal
        match={bookingMatch}
        onClose={() => setBookingMatch(null)}
        onBooked={async () => {
          await refreshAll();
          notify('Match slot booked! Confirmation receipt saved to My Bookings.');
        }}
      />

      <WhatsAppJoinPopup
        activeTab={activeTab}
        suppressed={isAdmin || authModalOpen || Boolean(bookingMatch)}
      />

      {/* Acceptance-Only Notification Banner (Shown strictly when Admin accepts) */}
      {acceptedAlerts.length > 0 && (
        <div
          role="alert"
          aria-live="polite"
          className="fixed top-16 md:top-20 right-4 left-4 sm:left-auto sm:w-full sm:max-w-sm z-50 space-y-2"
        >
          {acceptedAlerts.slice(0, 2).map((alert) => (
            <div
              key={alert.id}
              className="bg-[#0E5A3B] text-white border border-[#8FE3B5]/40 rounded-2xl p-4 shadow-2xl space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <CheckCircle2 className="w-5 h-5 text-[#8FE3B5] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8FE3B5] inline-flex items-center gap-1">
                      <Bell className="w-3 h-3" />
                      Booking Accepted!
                    </p>
                    <p className="text-sm font-bold leading-snug mt-0.5">
                      Your {alert.serviceType} request is confirmed
                    </p>
                    <p className="text-xs text-white/85 mt-0.5 leading-relaxed">
                      Accepted by {alert.reviewedBy || FOUNDER_NAME} · {alert.preferredDate}
                      {alert.location ? ` · ${alert.location}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissAcceptedAlert(alert.id)}
                  aria-label="Dismiss acceptance notification"
                  className="p-1 text-white/75 hover:text-white rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    dismissAcceptedAlert(alert.id);
                    handleNavigate('services');
                  }}
                  className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-[#0E5A3B] bg-white hover:bg-[#F1F4F2] rounded-lg transition-colors"
                >
                  View Details
                </button>
                <button
                  type="button"
                  onClick={() => dismissAcceptedAlert(alert.id)}
                  className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-white/85 hover:text-white rounded-lg transition-colors"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Quiet Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto z-50 max-w-sm bg-[#111C18] text-white text-xs font-medium px-4 py-3 rounded-xl shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <CampusStrikerShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
