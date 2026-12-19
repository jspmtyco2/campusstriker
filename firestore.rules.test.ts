/**
 * Security Rules Verification Spec for Campus Striker.
 * Documents the 12 "Dirty Dozen" adversarial test cases expected to return PERMISSION_DENIED
 * against firestore.rules when run under the Firebase Rules Unit Testing harness.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: { uid: string; email: string; email_verified: boolean };
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'PII Snooping on private contact',
    operation: 'get',
    path: '/players/userA/private/contact',
    actor: { uid: 'userB', email: 'b@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Profile',
    operation: 'create',
    path: '/players/userA',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      uid: 'userA',
      displayName: 'Arjun',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity Spoofing on Booking',
    operation: 'create',
    path: '/bookings/match1_userA',
    actor: { uid: 'userB', email: 'b@example.com', email_verified: true },
    payload: {
      matchId: 'match1',
      playerUid: 'userA',
      status: 'confirmed',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Orphaned Booking Without Atomic Slot Increment',
    operation: 'create',
    path: '/bookings/match1_userA',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      matchId: 'match1',
      playerUid: 'userA',
      status: 'confirmed',
      paymentStatus: 'paid',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Match Fee Tampering by Non-Admin',
    operation: 'update',
    path: '/matches/match1',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { feeAmount: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Booking Fee Underpayment Mismatch',
    operation: 'create',
    path: '/bookings/match1_userA',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { matchId: 'match1', playerUid: 'userA', feeAmount: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Terminal State Re-opening on Cancelled Booking',
    operation: 'update',
    path: '/bookings/match1_userA',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { status: 'confirmed', paymentStatus: 'paid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unverified Admin Email Spoof',
    operation: 'create',
    path: '/matches/match2',
    actor: { uid: 'spoof', email: 'rohitkmali2006@gmail.com', email_verified: false },
    payload: { title: 'Spoofed Match' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Resource Poisoning via Oversized Invalid ID',
    operation: 'create',
    path: '/posts/' + 'a'.repeat(180),
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { title: 'Overflow' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Value Poisoning Exceeding Max Length on Post Body',
    operation: 'update',
    path: '/posts/post1',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { body: 'x'.repeat(2500) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Fake Comment Counter Inflation Without Comment Creation',
    operation: 'update',
    path: '/posts/post1',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { commentsCount: 99, lastCommentId: 'nonexistent' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-User Booking List Scraping',
    operation: 'list',
    path: '/bookings',
    actor: { uid: 'userB', email: 'b@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
