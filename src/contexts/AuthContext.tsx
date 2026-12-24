import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  auth,
  db,
  FOUNDER_NAME,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { clampString, sanitizeDisplayName } from '../lib/validation';
import type {
  PlayerPrivateContact,
  PlayerProfile,
  SignupDraft,
} from '../types/cricket';
import { BLUEPRINT_LIMITS } from '../types/cricket';

export type AuthPortal = 'player' | 'admin';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isVerified: boolean;
  isAdmin: boolean;
  activePortal: AuthPortal;
  setActivePortal: (portal: AuthPortal) => void;
  profile: PlayerProfile | null;
  privateContact: PlayerPrivateContact | null;
  profileLoading: boolean;
  signInPlayerWithGoogle: (draft?: SignupDraft) => Promise<void>;
  signInPlayerWithEmail: (email: string, password: string) => Promise<void>;
  signUpPlayerWithEmail: (
    email: string,
    password: string,
    draft: SignupDraft
  ) => Promise<{ needsVerification: boolean }>;
  sendPhoneOtp: (phoneNumber: string, containerId: string, draft?: SignupDraft) => Promise<void>;
  verifyPhoneOtp: (otpCode: string) => Promise<void>;
  signInAdminWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  signInAdminWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  resendVerification: () => Promise<void>;
  refreshVerification: () => Promise<boolean>;
  logout: () => Promise<void>;
  savePlayerProfile: (updates: {
    displayName: string;
    playingRole: PlayerProfile['playingRole'];
    battingStyle: PlayerProfile['battingStyle'];
    bowlingStyle: string;
    jerseyNumber: number;
    experienceLevel: PlayerProfile['experienceLevel'];
    bio: string;
    state?: string;
    district?: string;
    cityVillage?: string;
    isPublic: boolean;
  }) => Promise<void>;
  savePrivateContact: (updates: {
    email: string;
    phone: string;
    emergencyContact: string;
    city: string;
  }) => Promise<void>;
  reloadProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

function isUserVerified(firebaseUser: User | null): boolean {
  if (!firebaseUser) return false;
  return Boolean(firebaseUser.emailVerified || firebaseUser.phoneNumber);
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [activePortal, setActivePortal] = useState<AuthPortal>('player');
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [privateContact, setPrivateContact] = useState<PlayerPrivateContact | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const pendingDraftRef = useRef<SignupDraft | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const confirmationRef = useRef<ConfirmationResult | null>(null);

  const checkAdminAccess = useCallback(async (firebaseUser: User): Promise<boolean> => {
    if (!firebaseUser.emailVerified) return false;
    if (firebaseUser.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase()) {
      return true;
    }
    try {
      const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
      return adminSnap.exists();
    } catch {
      return false;
    }
  }, []);

  const ensureAndLoadPlayerData = useCallback(
    async (firebaseUser: User, draft?: SignupDraft | null) => {
      if (!isUserVerified(firebaseUser)) {
        setProfile(null);
        setPrivateContact(null);
        return;
      }

      setProfileLoading(true);
      const uid = firebaseUser.uid;
      const profileRef = doc(db, 'players', uid);
      const privateRef = doc(db, 'players', uid, 'private', 'contact');

      try {
        const [profileSnap, privateSnap] = await Promise.all([
          getDoc(profileRef),
          getDoc(privateRef),
        ]);

        if (!profileSnap.exists()) {
          const isFounderAccount =
            firebaseUser.emailVerified &&
            firebaseUser.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();
          const newProfile = {
            uid,
            displayName: sanitizeDisplayName(
              draft?.displayName || (isFounderAccount ? FOUNDER_NAME : firebaseUser.displayName),
              'Campus Player'
            ),
            photoUrl: clampString(firebaseUser.photoURL ?? '', BLUEPRINT_LIMITS.photoUrl.max),
            playingRole: draft?.playingRole ?? 'All-Rounder',
            battingStyle: draft?.battingStyle ?? 'Right-hand bat',
            bowlingStyle: 'Right-arm medium',
            jerseyNumber:
              typeof draft?.jerseyNumber === 'number' &&
              draft.jerseyNumber >= 0 &&
              draft.jerseyNumber <= 99
                ? Math.round(draft.jerseyNumber)
                : 7,
            experienceLevel: isFounderAccount
              ? ('League Competitive' as const)
              : ('Club Regular' as const),
            bio: 'Campus Striker cricket community player.',
            matchesPlayed: 0,
            isPublic: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };

          await setDoc(profileRef, newProfile);
          const createdSnap = await getDoc(profileRef);
          setProfile((createdSnap.data() as PlayerProfile) ?? null);
        } else {
          setProfile(profileSnap.data() as PlayerProfile);
        }

        if (!privateSnap.exists()) {
          const fallbackEmail = firebaseUser.email || 'mobile-member@campusstriker.club';
          const newPrivate = {
            uid,
            email: clampString(fallbackEmail, BLUEPRINT_LIMITS.email.max),
            phone: clampString(
              draft?.phone || firebaseUser.phoneNumber || '',
              BLUEPRINT_LIMITS.phone.max
            ),
            emergencyContact: '',
            city: '',
            updatedAt: serverTimestamp(),
          };
          await setDoc(privateRef, newPrivate);
          const createdPrivate = await getDoc(privateRef);
          setPrivateContact((createdPrivate.data() as PlayerPrivateContact) ?? null);
        } else {
          setPrivateContact(privateSnap.data() as PlayerPrivateContact);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `players/${uid}`);
      } finally {
        setProfileLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setIsAdmin(false);
        setProfile(null);
        setPrivateContact(null);
        setActivePortal('player');
        setAuthReady(true);
        return;
      }

      const adminStatus = await checkAdminAccess(firebaseUser);
      setIsAdmin(adminStatus);
      if (adminStatus) {
        setActivePortal('admin');
      }
      const draft = pendingDraftRef.current;
      pendingDraftRef.current = null;
      await ensureAndLoadPlayerData(firebaseUser, draft);
      setAuthReady(true);
    });

    return unsubscribe;
  }, [checkAdminAccess, ensureAndLoadPlayerData]);

  const signInPlayerWithGoogle = useCallback(async (draft?: SignupDraft) => {
    if (draft) {
      pendingDraftRef.current = draft;
    }
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInPlayerWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpPlayerWithEmail = useCallback(
    async (email: string, password: string, draft: SignupDraft) => {
      pendingDraftRef.current = draft;
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, {
        displayName: sanitizeDisplayName(draft.displayName),
      });
      await sendEmailVerification(cred.user);
      return { needsVerification: !cred.user.emailVerified };
    },
    []
  );

  const sendPhoneOtp = useCallback(
    async (phoneNumber: string, containerId: string, draft?: SignupDraft) => {
      if (draft) {
        pendingDraftRef.current = draft;
      }
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore cleanup error
        }
        recaptchaRef.current = null;
      }

      const host = document.getElementById(containerId);
      if (!host) {
        throw new Error('Verification container not ready. Please try again.');
      }
      // Replace inner DOM with a brand-new mount element so reCAPTCHA never collides with a prior render
      host.innerHTML = '';
      const freshMount = document.createElement('div');
      host.appendChild(freshMount);

      const verifier = new RecaptchaVerifier(auth, freshMount, {
        size: 'invisible',
      });
      recaptchaRef.current = verifier;

      const normalized = phoneNumber.trim().startsWith('+')
        ? phoneNumber.trim().replace(/\s+/g, '')
        : `+91${phoneNumber.replace(/\D/g, '')}`;

      try {
        const result = await signInWithPhoneNumber(auth, normalized, verifier);
        confirmationRef.current = result;
      } catch (err) {
        try {
          verifier.clear();
        } catch {
          // ignore
        }
        host.innerHTML = '';
        recaptchaRef.current = null;
        throw err;
      }
    },
    []
  );

  const verifyPhoneOtp = useCallback(async (otpCode: string) => {
    if (!confirmationRef.current) {
      throw new Error('Please request an OTP code first.');
    }
    await confirmationRef.current.confirm(otpCode.trim());
    confirmationRef.current = null;
  }, []);

  const signInAdminWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    const adminOk = await checkAdminAccess(cred.user);
    if (!adminOk) {
      await signOut(auth);
      setIsAdmin(false);
      setActivePortal('player');
      return {
        ok: false,
        error: 'Access denied. This account does not have Campus Striker Admin privileges.',
      };
    }
    setIsAdmin(true);
    setActivePortal('admin');
    return { ok: true };
  }, [checkAdminAccess]);

  const signInAdminWithEmail = useCallback(
    async (email: string, password: string) => {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const adminOk = await checkAdminAccess(cred.user);
      if (!adminOk) {
        await signOut(auth);
        setIsAdmin(false);
        setActivePortal('player');
        return {
          ok: false,
          error: 'Access denied. Only verified Campus Striker Admin accounts may sign in here.',
        };
      }
      setIsAdmin(true);
      setActivePortal('admin');
      return { ok: true };
    },
    [checkAdminAccess]
  );

  const resendVerification = useCallback(async () => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      await sendEmailVerification(auth.currentUser);
    }
  }, []);

  const refreshVerification = useCallback(async () => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    const refreshed = auth.currentUser;
    setUser(refreshed ? ({ ...refreshed } as User) : null);
    if (isUserVerified(refreshed)) {
      const adminOk = await checkAdminAccess(refreshed);
      setIsAdmin(adminOk);
      await ensureAndLoadPlayerData(refreshed);
      return true;
    }
    return false;
  }, [checkAdminAccess, ensureAndLoadPlayerData]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setPrivateContact(null);
    setIsAdmin(false);
    setActivePortal('player');
  }, []);

  const savePlayerProfile = useCallback(
    async (updates: {
      displayName: string;
      playingRole: PlayerProfile['playingRole'];
      battingStyle: PlayerProfile['battingStyle'];
      bowlingStyle: string;
      jerseyNumber: number;
      experienceLevel: PlayerProfile['experienceLevel'];
      bio: string;
      state?: string;
      district?: string;
      cityVillage?: string;
      isPublic: boolean;
    }) => {
      const current = auth.currentUser;
      if (!current || !isUserVerified(current)) {
        throw new Error('Please sign in with a verified account to update your profile.');
      }

      const path = `players/${current.uid}`;
      try {
        const sanitized = {
          displayName: sanitizeDisplayName(updates.displayName),
          photoUrl: clampString(
            profile?.photoUrl ?? current.photoURL ?? '',
            BLUEPRINT_LIMITS.photoUrl.max
          ),
          playingRole: updates.playingRole,
          battingStyle: updates.battingStyle,
          bowlingStyle: clampString(updates.bowlingStyle, BLUEPRINT_LIMITS.bowlingStyle.max),
          jerseyNumber: Math.max(0, Math.min(99, Math.round(Number(updates.jerseyNumber) || 0))),
          experienceLevel: updates.experienceLevel,
          bio: clampString(updates.bio, BLUEPRINT_LIMITS.bio.max),
          state: clampString(updates.state ?? '', BLUEPRINT_LIMITS.locationPart.max),
          district: clampString(updates.district ?? '', BLUEPRINT_LIMITS.locationPart.max),
          cityVillage: clampString(updates.cityVillage ?? '', BLUEPRINT_LIMITS.locationPart.max),
          isPublic: Boolean(updates.isPublic),
          updatedAt: serverTimestamp(),
        };

        await updateDoc(doc(db, 'players', current.uid), sanitized);
        const snap = await getDoc(doc(db, 'players', current.uid));
        setProfile((snap.data() as PlayerProfile) ?? null);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [profile?.photoUrl]
  );

  const savePrivateContact = useCallback(
    async (updates: { email: string; phone: string; emergencyContact: string; city: string }) => {
      const current = auth.currentUser;
      if (!current || !isUserVerified(current)) {
        throw new Error('Please sign in with a verified account to update contact details.');
      }

      const path = `players/${current.uid}/private/contact`;
      try {
        const safeEmail = clampString(
          updates.email || current.email || 'mobile-member@campusstriker.club',
          BLUEPRINT_LIMITS.email.max
        );
        const payload = {
          uid: current.uid,
          email: safeEmail.length >= 3 ? safeEmail : 'mobile-member@campusstriker.club',
          phone: clampString(updates.phone, BLUEPRINT_LIMITS.phone.max),
          emergencyContact: clampString(
            updates.emergencyContact,
            BLUEPRINT_LIMITS.emergencyContact.max
          ),
          city: clampString(updates.city, BLUEPRINT_LIMITS.city.max),
          updatedAt: serverTimestamp(),
        };

        await setDoc(doc(db, 'players', current.uid, 'private', 'contact'), payload);
        const snap = await getDoc(doc(db, 'players', current.uid, 'private', 'contact'));
        setPrivateContact((snap.data() as PlayerPrivateContact) ?? null);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    []
  );

  const reloadProfile = useCallback(async () => {
    if (auth.currentUser) {
      await ensureAndLoadPlayerData(auth.currentUser);
    }
  }, [ensureAndLoadPlayerData]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isVerified: isUserVerified(user),
        isAdmin,
        activePortal,
        setActivePortal,
        profile,
        privateContact,
        profileLoading,
        signInPlayerWithGoogle,
        signInPlayerWithEmail,
        signUpPlayerWithEmail,
        sendPhoneOtp,
        verifyPhoneOtp,
        signInAdminWithGoogle,
        signInAdminWithEmail,
        resendVerification,
        refreshVerification,
        logout,
        savePlayerProfile,
        savePrivateContact,
        reloadProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
