import type { Timestamp } from 'firebase/firestore';

export type PlayingRole = 'Batter' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';
export type BattingStyle = 'Right-hand bat' | 'Left-hand bat';
export type ExperienceLevel = 'Beginner' | 'Club Regular' | 'League Competitive';
export type MatchFormat = 'T20 Match' | '40-Over Leather' | 'Turf Box Cricket' | 'Net Practice';
export type BallType = 'Red Leather' | 'White Leather' | 'Tennis Ball';
export type MatchStatus = 'open' | 'full' | 'completed' | 'cancelled';
export type PaymentMethod =
  | 'Pay at Check-in / At Ground'
  | 'UPI'
  | 'Razorpay'
  | 'Cash'
  | 'Card'
  | 'Club Wallet';
export type PaymentStatus = 'pending' | 'paid' | 'refunded';
export type BookingStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'completed';
export type JoinRequestStatus = 'pending' | 'accepted' | 'rejected';
export type PreferredLocation =
  | 'Pune - Hadapsar'
  | 'Pune - Katraj'
  | 'Rajasthan - Pali'
  | 'Rajasthan - Jaipur'
  | 'Rajasthan - Udaipur';
export type PreferredCricketFormat =
  | 'Leather Ball Cricket'
  | 'Tennis Ball Cricket'
  | 'Turf Cricket'
  | 'All Formats';
export type PostCategory = 'Match Chatter' | 'Training & Nets' | 'Team Announcements' | 'Gear & Kit';
export type MatchImageKey =
  | 'hero_cricket_turf'
  | 'night_turf_match'
  | 'net_practice_session'
  | 'team_huddle_pavilion';

export type ServiceType =
  | 'Turf Tournament & Matches'
  | 'Net Practice (Leather Ball Cricket)'
  | 'Cricket Training'
  | 'Net Bowler'
  | 'Organize of All Matches';

export type NavTab = 'home' | 'matches' | 'services' | 'bookings' | 'profile' | 'admin';

export interface PlayerProfile {
  uid: string;
  displayName: string;
  photoUrl: string;
  playingRole: PlayingRole;
  battingStyle: BattingStyle;
  bowlingStyle: string;
  jerseyNumber: number;
  experienceLevel: ExperienceLevel;
  bio: string;
  matchesPlayed: number;
  isPublic: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PlayerPrivateContact {
  uid: string;
  email: string;
  phone: string;
  emergencyContact: string;
  city: string;
  updatedAt?: Timestamp;
}

export interface CricketMatch {
  id: string;
  title: string;
  format: MatchFormat;
  ballType: BallType;
  venue: string;
  matchDate: string; // YYYY-MM-DD
  startTime: string;
  feeAmount: number;
  currency: 'INR' | 'USD';
  maxSlots: number;
  slotsFilled: number;
  captainName: string;
  description: string;
  imageKey: MatchImageKey;
  status: MatchStatus;
  visibility: 'public';
  lastBookingId?: string;
  operationType?: ServiceType;
  overs?: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const MATCH_OVER_OPTIONS = [6, 8, 10, 12, 16, 20, 30, 40] as const;

export interface MatchBooking {
  id: string;
  matchId: string;
  matchTitle: string;
  matchDate: string;
  startTime: string;
  venue: string;
  format: MatchFormat;
  playerUid: string;
  playerName: string;
  playerPhone?: string;
  playingRole: PlayingRole;
  feeAmount: number;
  currency: 'INR' | 'USD';
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference: string;
  confirmationCode: string;
  status: BookingStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface JoinRequest {
  id: string;
  uid: string;
  playerName: string;
  playerPhone?: string;
  playingRole: PlayingRole;
  preferredLocation: PreferredLocation;
  preferredFormat: PreferredCricketFormat;
  note: string;
  status: JoinRequestStatus;
  reviewedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CommunityPost {
  id: string;
  authorUid: string;
  authorName: string;
  authorRole: string;
  category: PostCategory;
  title: string;
  body: string;
  commentsCount: number;
  lastCommentId: string;
  visibility: 'public';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PostComment {
  id: string;
  postId: string;
  authorUid: string;
  authorName: string;
  authorRole: string;
  body: string;
  visibility: 'public';
  createdAt?: Timestamp;
}

export interface SignupDraft {
  displayName: string;
  playingRole: PlayingRole;
  battingStyle: BattingStyle;
  jerseyNumber: number;
  phone: string;
}

export interface ClubPaymentSettings {
  upiId: string;
  payeeName: string;
  instructions: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface ServiceRequest {
  id: string;
  uid: string;
  playerName: string;
  playerPhone?: string;
  serviceType: ServiceType;
  location: PreferredLocation;
  preferredDate: string;
  details: string;
  status: JoinRequestStatus;
  reviewedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// Synchronized verbatim with firebase-blueprint.json constraints
export const BLUEPRINT_LIMITS = {
  idRegex: /^[a-zA-Z0-9_-]+$/,
  dateRegex: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  codeRegex: /^[A-Z0-9-]+$/,
  upiIdRegex: /^[a-zA-Z0-9.\-_]{2,60}@[a-zA-Z0-9]{2,20}$/,
  indianPhoneRegex: /^\+91[6-9][0-9]{9}$/,
  displayName: { min: 2, max: 60 },
  photoUrl: { max: 500 },
  bowlingStyle: { max: 50 },
  bio: { max: 240 },
  email: { min: 3, max: 120 },
  phone: { max: 24 },
  emergencyContact: { max: 80 },
  city: { max: 60 },
  matchTitle: { min: 3, max: 100 },
  venue: { min: 3, max: 120 },
  startTime: { min: 3, max: 20 },
  captainName: { min: 2, max: 60 },
  matchDescription: { max: 500 },
  joinNote: { max: 300 },
  serviceDetails: { min: 5, max: 400 },
  postTitle: { min: 3, max: 120 },
  postBody: { min: 5, max: 1500 },
  commentBody: { min: 1, max: 600 },
} as const;

export const PLAYING_ROLES: PlayingRole[] = ['Batter', 'Bowler', 'All-Rounder', 'Wicketkeeper'];
export const BATTING_STYLES: BattingStyle[] = ['Right-hand bat', 'Left-hand bat'];
export const EXPERIENCE_LEVELS: ExperienceLevel[] = [
  'Beginner',
  'Club Regular',
  'League Competitive',
];
export const MATCH_FORMATS: MatchFormat[] = [
  'T20 Match',
  '40-Over Leather',
  'Turf Box Cricket',
  'Net Practice',
];
export const BALL_TYPES: BallType[] = ['Red Leather', 'White Leather', 'Tennis Ball'];
export const PAYMENT_METHODS: PaymentMethod[] = ['Pay at Check-in / At Ground'];
export const POST_CATEGORIES: PostCategory[] = [
  'Team Announcements',
  'Match Chatter',
  'Training & Nets',
  'Gear & Kit',
];
export const PREFERRED_LOCATIONS: PreferredLocation[] = [
  'Pune - Hadapsar',
  'Pune - Katraj',
  'Rajasthan - Pali',
  'Rajasthan - Jaipur',
  'Rajasthan - Udaipur',
];
export const PREFERRED_CRICKET_FORMATS: PreferredCricketFormat[] = [
  'Leather Ball Cricket',
  'Tennis Ball Cricket',
  'Turf Cricket',
  'All Formats',
];
export const SERVICE_TYPES: ServiceType[] = [
  'Turf Tournament & Matches',
  'Net Practice (Leather Ball Cricket)',
  'Cricket Training',
  'Net Bowler',
  'Organize of All Matches',
];
