import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, LogOut, Send, ShieldCheck, XCircle } from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useAuth, type AuthPortal } from '../contexts/AuthContext';
import { db, FOUNDER_NAME, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  getGuestProfile,
  getOrCreateGuestId,
  saveGuestProfile,
} from '../lib/guestPlayer';
import {
  clampString,
  formatIndianPhoneDisplay,
  normalizeIndianPhone,
  sanitizeDisplayName,
} from '../lib/validation';
import {
  BATTING_STYLES,
  BLUEPRINT_LIMITS,
  EXPERIENCE_LEVELS,
  PLAYING_ROLES,
  PREFERRED_CRICKET_FORMATS,
  type BattingStyle,
  type ExperienceLevel,
  type JoinRequest,
  type NavTab,
  type PlayingRole,
  type PreferredCricketFormat,
} from '../types/cricket';
import { IndiaLocationPicker } from './IndiaLocationPicker';

interface ProfileViewProps {
  bookingsCount: number;
  onOpenAuth: (portal: AuthPortal, mode?: 'signin' | 'signup') => void;
  onNavigate: (tab: NavTab) => void;
  onNotify: (msg: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  bookingsCount,
  onNavigate,
  onNotify,
}) => {
  const { user, isVerified, isAdmin, profile, savePlayerProfile, logout } = useAuth();

  const initialGuest = getGuestProfile();
  const activePlayerUid = user && isVerified ? user.uid : getOrCreateGuestId();

  // Player Cricket Identity (Zero Mobile / Email required)
  const [displayName, setDisplayName] = useState(
    () => profile?.displayName || initialGuest.displayName || ''
  );
  const [playingRole, setPlayingRole] = useState<PlayingRole>(
    () => profile?.playingRole || initialGuest.playingRole
  );
  const [battingStyle, setBattingStyle] = useState<BattingStyle>(
    () => profile?.battingStyle || initialGuest.battingStyle
  );
  const [bowlingStyle, setBowlingStyle] = useState(
    () => profile?.bowlingStyle || initialGuest.bowlingStyle
  );
  const [jerseyNumber, setJerseyNumber] = useState(() =>
    String(profile?.jerseyNumber ?? initialGuest.jerseyNumber)
  );
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    () => profile?.experienceLevel || initialGuest.experienceLevel
  );
  const [bio, setBio] = useState(() => profile?.bio || initialGuest.bio || '');
  const [playerState, setPlayerState] = useState(
    () => profile?.state || initialGuest.state || ''
  );
  const [playerDistrict, setPlayerDistrict] = useState(
    () => profile?.district || initialGuest.district || ''
  );
  const [playerCityVillage, setPlayerCityVillage] = useState(
    () => profile?.cityVillage || initialGuest.cityVillage || ''
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // Team Join Request state
  const [joinRequest, setJoinRequest] = useState<JoinRequest | null>(null);
  const [joinLoading, setJoinLoading] = useState(false);
  const [reqPhoneInput, setReqPhoneInput] = useState(() =>
    (initialGuest.phone || '').replace(/^\+91/, '')
  );
  const [reqLocation, setReqLocation] = useState(() =>
    [initialGuest.cityVillage, initialGuest.district, initialGuest.state]
      .filter(Boolean)
      .join(', ')
  );
  const [reqFormat, setReqFormat] = useState<PreferredCricketFormat>('All Formats');
  const [reqNote, setReqNote] = useState('');
  const [submittingJoin, setSubmittingJoin] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setPlayingRole(profile.playingRole);
      setBattingStyle(profile.battingStyle);
      setBowlingStyle(profile.bowlingStyle);
      setJerseyNumber(String(profile.jerseyNumber));
      setExperienceLevel(profile.experienceLevel);
      setBio(profile.bio);
      if (profile.state !== undefined) setPlayerState(profile.state);
      if (profile.district !== undefined) setPlayerDistrict(profile.district);
      if (profile.cityVillage !== undefined) setPlayerCityVillage(profile.cityVillage);
    }
  }, [profile]);

  useEffect(() => {
    let active = true;
    const loadJoinReq = async () => {
      setJoinLoading(true);
      try {
        const snap = await getDoc(doc(db, 'joinRequests', activePlayerUid));
        if (!active) return;
        if (snap.exists()) {
          const data = { id: snap.id, ...(snap.data() as Omit<JoinRequest, 'id'>) };
          setJoinRequest(data);
          if (data.playerPhone) {
            setReqPhoneInput(data.playerPhone.replace(/^\+91/, ''));
          }
          setReqLocation(data.preferredLocation);
          setReqFormat(data.preferredFormat);
          setReqNote(data.note);
        } else {
          setJoinRequest(null);
        }
      } catch {
        // ignore missing join request
      } finally {
        if (active) setJoinLoading(false);
      }
    };
    void loadJoinReq();
    return () => {
      active = false;
    };
  }, [activePlayerUid]);

  const handleSubmitJoinRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);

    if (displayName.trim().length < 2) {
      setJoinError('Please enter your Player Name (at least 2 characters).');
      return;
    }

    const normalizedPhone = normalizeIndianPhone(reqPhoneInput);
    if (!normalizedPhone) {
      setJoinError(
        'Please enter a valid 10-digit Indian Mobile Number starting with 6, 7, 8, or 9.'
      );
      return;
    }

    const safeLocation = clampString(reqLocation, BLUEPRINT_LIMITS.location.max);
    if (safeLocation.length < BLUEPRINT_LIMITS.location.min) {
      setJoinError('Please enter your city or ground location (at least 2 characters).');
      return;
    }

    setSubmittingJoin(true);
    const ref = doc(db, 'joinRequests', activePlayerUid);
    const safeName = sanitizeDisplayName(
      displayName || profile?.displayName || user?.displayName,
      'Campus Player'
    );
    const safeNote = clampString(reqNote, BLUEPRINT_LIMITS.joinNote.max);
    saveGuestProfile({ displayName: safeName, phone: normalizedPhone, playingRole });

    try {
      if (joinRequest && joinRequest.status === 'rejected') {
        await updateDoc(ref, {
          playerName: safeName,
          playerPhone: normalizedPhone,
          playingRole,
          preferredLocation: safeLocation,
          preferredFormat: reqFormat,
          note: safeNote,
          status: 'pending',
          reviewedBy: '',
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          uid: activePlayerUid,
          playerName: safeName,
          playerPhone: normalizedPhone,
          playingRole,
          preferredLocation: safeLocation,
          preferredFormat: reqFormat,
          note: safeNote,
          status: 'pending',
          reviewedBy: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const updated = await getDoc(ref);
      if (updated.exists()) {
        setJoinRequest({ id: updated.id, ...(updated.data() as Omit<JoinRequest, 'id'>) });
      }
      onNotify('Wait for Admin to accept your request.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `joinRequests/${activePlayerUid}`);
    } finally {
      setSubmittingJoin(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const safeName = sanitizeDisplayName(displayName, 'Campus Player');
      const safeState = clampString(playerState, BLUEPRINT_LIMITS.locationPart.max);
      const safeDistrict = clampString(playerDistrict, BLUEPRINT_LIMITS.locationPart.max);
      const safeCityVillage = clampString(playerCityVillage, BLUEPRINT_LIMITS.locationPart.max);

      saveGuestProfile({
        displayName: safeName,
        playingRole,
        battingStyle,
        bowlingStyle,
        jerseyNumber: Math.max(0, Math.min(99, Number(jerseyNumber) || 0)),
        experienceLevel,
        bio,
        state: safeState,
        district: safeDistrict,
        cityVillage: safeCityVillage,
      });

      const combinedLocation = [safeCityVillage, safeDistrict, safeState].filter(Boolean).join(', ');
      if (combinedLocation && !reqLocation.trim()) {
        setReqLocation(combinedLocation);
      }

      if (user && isVerified && profile) {
        await savePlayerProfile({
          displayName: safeName,
          playingRole,
          battingStyle,
          bowlingStyle,
          jerseyNumber: Number(jerseyNumber) || 0,
          experienceLevel,
          bio,
          state: safeState,
          district: safeDistrict,
          cityVillage: safeCityVillage,
          isPublic: true,
        });
      }
      onNotify('Cricket profile saved! Your details will auto-fill during bookings & requests.');
    } finally {
      setSavingProfile(false);
    }
  };

  const savedLocationSummary = [playerCityVillage, playerDistrict, playerState]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/15">
        <div>
          <p className="text-xs font-medium text-[#FDBA74]">
            {isAdmin
              ? `Founder & Admin Account · ${FOUNDER_NAME}`
              : 'Instant Player Profile (No Mobile No or Email ID Needed)'}{' '}
            · <span className="font-mono tabular-nums">{bookingsCount} club bookings</span>
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-white tracking-tight mt-1">
            {displayName.trim() || profile?.displayName || 'Player Profile'}
          </h1>
          {savedLocationSummary && (
            <p className="text-xs text-slate-300 mt-1">{savedLocationSummary}</p>
          )}
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4" />
              Admin Portal
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
                onNavigate('home');
                onNotify('Logged out of Admin Portal.');
              }}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-[#B42318] bg-[#FEF3F2] hover:bg-[#FEE4E2] rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              Admin Log Out
            </button>
          </div>
        )}
      </div>

      {/* Team Join Request Card */}
      {!isAdmin && !joinLoading && (
        <section className="bg-white border border-[#E3E7E4] rounded-2xl p-6 space-y-4">
          {joinRequest && joinRequest.status === 'accepted' ? (
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#0E5A3B] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-[#0E5A3B]">
                  Squad Request Accepted by {joinRequest.reviewedBy || FOUNDER_NAME}
                </p>
                <h2 className="font-display text-2xl font-bold text-[#111C18] mt-0.5">
                  Official Campus Striker Squad Member
                </h2>
                <p className="text-xs sm:text-sm text-[#52605A] mt-1">
                  Location: {joinRequest.preferredLocation} · Format: {joinRequest.preferredFormat}{' '}
                  · Role: {joinRequest.playingRole}
                  {joinRequest.playerPhone
                    ? ` · ${formatIndianPhoneDisplay(joinRequest.playerPhone)}`
                    : ''}
                </p>
              </div>
            </div>
          ) : joinRequest && joinRequest.status === 'pending' ? (
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-[#B45309]">
                  Request Sent
                </p>
                <h2 className="font-display text-2xl font-bold text-[#111C18] mt-0.5">
                  Wait for Admin to accept your request
                </h2>
                <p className="text-xs sm:text-sm text-[#52605A] mt-1">
                  Your request for{' '}
                  <span className="font-medium text-[#111C18]">{joinRequest.preferredLocation}</span>{' '}
                  ({joinRequest.preferredFormat})
                  {joinRequest.playerPhone
                    ? ` · Mobile: ${formatIndianPhoneDisplay(joinRequest.playerPhone)}`
                    : ''}{' '}
                  has been sent. Please wait for Admin to accept your request.
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitJoinRequest} className="space-y-4">
              <div>
                {joinRequest?.status === 'rejected' && (
                  <p className="text-xs font-semibold text-[#B42318] flex items-center gap-1.5 mb-1">
                    <XCircle className="w-4 h-4" />
                    Previous request was declined — you may update details and re-apply below.
                  </p>
                )}
                <p className="text-xs font-medium text-[#0E5A3B]">
                  Campus Striker Squad Request (Handled by Admin)
                </p>
                <h2 className="font-display text-2xl font-bold text-[#111C18] mt-0.5">
                  Send Request to Join Our Cricket Team
                </h2>
                <p className="text-xs text-[#52605A] mt-1">
                  All details below including your 10-digit Indian mobile number (+91) are
                  compulsory so Club Admin can contact you.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#52605A] mb-1">
                    Your Player Name <span className="text-[#B42318]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Enter your name"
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
                      value={reqPhoneInput}
                      onChange={(e) =>
                        setReqPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="10-digit mobile no"
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4DCD7] rounded-r-xl focus:outline-none focus:border-[#0E5A3B]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#52605A] mb-1">
                    Preferred Location / City
                  </label>
                  <input
                    type="text"
                    required
                    minLength={BLUEPRINT_LIMITS.location.min}
                    maxLength={BLUEPRINT_LIMITS.location.max}
                    value={reqLocation}
                    onChange={(e) => setReqLocation(e.target.value)}
                    placeholder="Enter your city or ground"
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#52605A] mb-1">
                    Preferred Cricket Format
                  </label>
                  <select
                    value={reqFormat}
                    onChange={(e) => setReqFormat(e.target.value as PreferredCricketFormat)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
                  >
                    {PREFERRED_CRICKET_FORMATS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#52605A] mb-1">
                  Note for Admin (Optional, {reqNote.length}/300)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={reqNote}
                  onChange={(e) => setReqNote(e.target.value)}
                  placeholder="e.g. Right-arm pace bowler available weekends"
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
                />
              </div>

              {joinError && (
                <p role="alert" className="text-xs text-[#B42318]">
                  {joinError}
                </p>
              )}

              <button
                type="submit"
                disabled={submittingJoin}
                className="min-h-[44px] px-5 py-2.5 text-xs font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors inline-flex items-center gap-2 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {submittingJoin ? 'Sending Request...' : 'Send Team Join Request'}
              </button>
            </form>
          )}
        </section>
      )}

      {/* Player Cricket Identity (No Mobile Number or Email Required) */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white border border-[#E3E7E4] rounded-2xl p-6 space-y-5"
      >
        <div>
          <p className="text-xs font-medium text-[#0E5A3B]">
            Quick Player Card (Saved Locally · No Mobile or Email)
          </p>
          <h2 className="font-display text-2xl font-bold text-[#111C18] mt-0.5">
            Cricket Identity &amp; Playing Style
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#52605A] mb-1">Player Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter your name"
              className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605A] mb-1">
              Preferred Jersey Number (0–99)
            </label>
            <input
              type="number"
              min={0}
              max={99}
              value={jerseyNumber}
              onChange={(e) => setJerseyNumber(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605A] mb-1">
              Primary Playing Role
            </label>
            <select
              value={playingRole}
              onChange={(e) => setPlayingRole(e.target.value as PlayingRole)}
              className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
            >
              {PLAYING_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605A] mb-1">Experience Level</label>
            <select
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
              className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
            >
              {EXPERIENCE_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605A] mb-1">Batting Hand</label>
            <select
              value={battingStyle}
              onChange={(e) => setBattingStyle(e.target.value as BattingStyle)}
              className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
            >
              {BATTING_STYLES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605A] mb-1">Bowling Style</label>
            <input
              type="text"
              maxLength={50}
              value={bowlingStyle}
              onChange={(e) => setBowlingStyle(e.target.value)}
              placeholder="e.g. Right-arm off-break"
              className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
            />
          </div>
        </div>

        <IndiaLocationPicker
          value={{
            state: playerState,
            district: playerDistrict,
            cityVillage: playerCityVillage,
          }}
          onChange={(next) => {
            setPlayerState(next.state);
            setPlayerDistrict(next.district);
            setPlayerCityVillage(next.cityVillage);
          }}
        />

        <div>
          <label className="block text-xs font-medium text-[#52605A] mb-1">
            Short Cricket Note ({bio.length}/240)
          </label>
          <textarea
            rows={3}
            maxLength={240}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Share your strengths or preferred match formats..."
            className="w-full px-3 py-2.5 text-sm bg-white border border-[#D4DCD7] rounded-xl focus:outline-none focus:border-[#0E5A3B]"
          />
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-[#0E5A3B] hover:bg-[#0A462D] rounded-xl transition-colors disabled:opacity-60"
        >
          {savingProfile ? 'Saving...' : 'Save Cricket Card'}
        </button>
      </form>
    </div>
  );
};
