import type {
  BattingStyle,
  ExperienceLevel,
  MatchBooking,
  PlayingRole,
} from '../types/cricket';

const GUEST_ID_KEY = 'cs_guest_player_id_v1';
const GUEST_PROFILE_KEY = 'cs_guest_player_profile_v1';
const GUEST_BOOKINGS_KEY = 'cs_guest_bookings_v1';
const GUEST_SERVICE_IDS_KEY = 'cs_guest_service_ids_v1';

export interface GuestPlayerProfile {
  displayName: string;
  phone: string;
  playingRole: PlayingRole;
  battingStyle: BattingStyle;
  bowlingStyle: string;
  jerseyNumber: number;
  experienceLevel: ExperienceLevel;
  bio: string;
  state: string;
  district: string;
  cityVillage: string;
}

const DEFAULT_GUEST_PROFILE: GuestPlayerProfile = {
  displayName: '',
  phone: '',
  playingRole: 'All-Rounder',
  battingStyle: 'Right-hand bat',
  bowlingStyle: 'Right-arm medium',
  jerseyNumber: 7,
  experienceLevel: 'Club Regular',
  bio: '',
  state: '',
  district: '',
  cityVillage: '',
};

function randomAlphaNum(length: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function getOrCreateGuestId(): string {
  try {
    const existing = window.localStorage.getItem(GUEST_ID_KEY);
    if (existing && /^guest_[a-zA-Z0-9_-]{10,56}$/.test(existing)) {
      return existing;
    }
    const created = `guest_${Date.now().toString(36)}_${randomAlphaNum(12)}`;
    window.localStorage.setItem(GUEST_ID_KEY, created);
    return created;
  } catch {
    return `guest_${Date.now().toString(36)}_${randomAlphaNum(12)}`;
  }
}

export function getGuestProfile(): GuestPlayerProfile {
  try {
    const raw = window.localStorage.getItem(GUEST_PROFILE_KEY);
    if (!raw) return DEFAULT_GUEST_PROFILE;
    const parsed = JSON.parse(raw) as Partial<GuestPlayerProfile>;
    return {
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      playingRole: parsed.playingRole ?? 'All-Rounder',
      battingStyle: parsed.battingStyle ?? 'Right-hand bat',
      bowlingStyle: typeof parsed.bowlingStyle === 'string' ? parsed.bowlingStyle : 'Right-arm medium',
      jerseyNumber: typeof parsed.jerseyNumber === 'number' ? parsed.jerseyNumber : 7,
      experienceLevel: parsed.experienceLevel ?? 'Club Regular',
      bio: typeof parsed.bio === 'string' ? parsed.bio : '',
      state: typeof parsed.state === 'string' ? parsed.state : '',
      district: typeof parsed.district === 'string' ? parsed.district : '',
      cityVillage: typeof parsed.cityVillage === 'string' ? parsed.cityVillage : '',
    };
  } catch {
    return DEFAULT_GUEST_PROFILE;
  }
}

export function saveGuestProfile(updates: Partial<GuestPlayerProfile>): GuestPlayerProfile {
  const current = getGuestProfile();
  const next: GuestPlayerProfile = {
    ...current,
    ...updates,
  };
  try {
    window.localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function getLocalBookings(): MatchBooking[] {
  try {
    const raw = window.localStorage.getItem(GUEST_BOOKINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MatchBooking[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalBooking(booking: MatchBooking): void {
  const current = getLocalBookings();
  const filtered = current.filter((b) => b.id !== booking.id);
  filtered.unshift(booking);
  try {
    window.localStorage.setItem(GUEST_BOOKINGS_KEY, JSON.stringify(filtered.slice(0, 50)));
  } catch {
    // ignore
  }
}

export function replaceLocalBookings(bookings: MatchBooking[]): void {
  try {
    window.localStorage.setItem(GUEST_BOOKINGS_KEY, JSON.stringify(bookings.slice(0, 50)));
  } catch {
    // ignore
  }
}

export function getLocalServiceRequestIds(): string[] {
  try {
    const raw = window.localStorage.getItem(GUEST_SERVICE_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{4,128}$/.test(id))
      : [];
  } catch {
    return [];
  }
}

export function addLocalServiceRequestId(id: string): void {
  const current = getLocalServiceRequestIds().filter((item) => item !== id);
  current.unshift(id);
  try {
    window.localStorage.setItem(GUEST_SERVICE_IDS_KEY, JSON.stringify(current.slice(0, 40)));
  } catch {
    // ignore
  }
}

export function removeLocalServiceRequestId(id: string): void {
  const next = getLocalServiceRequestIds().filter((item) => item !== id);
  try {
    window.localStorage.setItem(GUEST_SERVICE_IDS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}
