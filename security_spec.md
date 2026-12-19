# Security Specification — Campus Striker

## 1. Data Invariants

1. **PII Isolation**: Player email, phone number, emergency contact, and city reside exclusively in `/players/{userId}/private/contact` and are never readable by other authenticated users or public visitors. Public player profiles in `/players/{userId}` contain zero PII.
2. **Deterministic Atomic Booking**: A booking document `/bookings/{matchId}_{uid}` cannot exist unless `/matches/{matchId}` exists and is `'open'`. Creating a booking MUST atomically increment `/matches/{matchId}.slotsFilled` by `+1` in the same batch (and vice versa on cancellation).
3. **Terminal State Locking**: Once a match reaches `'completed'` or `'cancelled'`, or once a booking reaches `'cancelled'` or `'completed'`, non-admin players cannot mutate its state.
4. **Immutable Ownership & Timestamps**: `uid`, `playerUid`, `authorUid`, `createdBy`, `matchId`, and `createdAt` can never be changed on update. All `createdAt` and `updatedAt` timestamps must equal `request.time`.
5. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`. Admin bootstrap requires `request.auth.token.email == 'rohitkmali2006@gmail.com' && request.auth.token.email_verified == true` or an entry in `/admins/{uid}`.
6. **Subcollection Master Gate & Atomic Comment Count**: Comments in `/posts/{postId}/comments/{commentId}` require the parent `/posts/{postId}` document to exist and must atomically increment `commentsCount` by `+1` while setting `lastCommentId == commentId`.
7. **Query-Enforced List Access**: Every `allow list` rule validates `resource.data` directly (e.g., `resource.data.visibility == 'public'`, `resource.data.isPublic == true`, or `resource.data.playerUid == request.auth.uid`).

## 2. The "Dirty Dozen" Attack Payloads

1. **PII Snooping**: Authenticated user B attempts `get` on `/players/userA/private/contact`. Must return `PERMISSION_DENIED`.
2. **Shadow Field Injection on Profile**: User A creates `/players/userA` with extra ghost field `isAdmin: true`. Must return `PERMISSION_DENIED`.
3. **Identity Spoofing on Booking**: User B attempts to create `/bookings/match1_userA` with `playerUid: "userA"`. Must return `PERMISSION_DENIED`.
4. **Orphaned Booking Without Slot Increment**: User A creates `/bookings/match1_userA` without atomically incrementing `/matches/match1.slotsFilled`. Must return `PERMISSION_DENIED`.
5. **Match Slot Manipulation Without Booking**: User A updates `/matches/match1` setting `slotsFilled: 0` or changing `feeAmount: 0`. Must return `PERMISSION_DENIED`.
6. **Booking Fee Tampering**: User A creates `/bookings/match1_userA` with `feeAmount: 0` when `/matches/match1.feeAmount` is `20`. Must return `PERMISSION_DENIED`.
7. **Terminal State Re-opening**: User A updates a `'cancelled'` booking back to `'confirmed'`. Must return `PERMISSION_DENIED`.
8. **Unverified Admin Email Spoof**: Unverified token with `email: 'rohitkmali2006@gmail.com'` and `email_verified: false` tries to create `/matches/match2`. Must return `PERMISSION_DENIED`.
9. **Resource Poisoning via Oversized ID**: User A attempts to create a post with a 200-character ID or invalid characters `../admin`. Must return `PERMISSION_DENIED`.
10. **Value Poisoning on Post Update**: Post author updates `body` with a 5,000-character string exceeding `maxLength: 1500`. Must return `PERMISSION_DENIED`.
11. **Fake Comment Counter Inflation**: User A updates `/posts/post1.commentsCount` by `+1` without creating a corresponding comment document. Must return `PERMISSION_DENIED`.
12. **Cross-User Booking List Scraping**: User B queries `/bookings` without filtering to `playerUid == userB`. Must return `PERMISSION_DENIED`.
