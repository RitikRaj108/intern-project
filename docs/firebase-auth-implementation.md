# Firebase Authentication — Implementation Guide

> **Scope:** Firebase Auth only. No NestJS backend. Firebase handles all auth for both the **Admin CMS** (Next.js) and the **Mobile App** (React Native / Expo).

---

## Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                    FIREBASE-ONLY AUTH                        │
│                                                              │
│  Admin CMS (Next.js)                                        │
│  ────────────────────                                        │
│  Client → Firebase signInWithEmailAndPassword()             │
│  Client → Firebase onAuthStateChanged() for session         │
│  Client → firebaseUser.getIdToken() for API calls           │
│  Middleware → check Firebase session cookie (SSR)            │
│                                                              │
│  Mobile App (React Native)                                   │
│  ────────────────────────                                    │
│  Client → Firebase signInWithEmailAndPassword()             │
│  Client → Firebase onAuthStateChanged() for session         │
│  Client → createUserWithEmailAndPassword() for register     │
│  Persist auth state → AsyncStorage (Expo default)           │
└──────────────────────────────────────────────────────────────┘
```

**What Firebase replaces:**
- ❌ No `bcrypt.compare()` — Firebase verifies passwords
- ❌ No `jwtService.sign()` — Firebase issues ID tokens
- ❌ No refresh token table in DB — Firebase handles refresh automatically
- ❌ No `/auth/login` or `/auth/register` backend endpoints

**What stays the same:**
- Role-based access (stored in Firestore custom claims or a `users` Firestore collection)
- Middleware route protection in Next.js
- Device binding logic (can be stored in Firestore)

---

## 1. Firebase Console Setup

1. Go to [Firebase Console](https://console.firebase.google.com/) → project **tracking-aa41a**
2. **Authentication** → **Sign-in method** → Enable **Email/Password**
3. (Optional) Enable **Phone** provider for OTP login

> [!NOTE]
> Your Firebase config already exists in `admin-cms/lib/firebase.ts` and `mobile-app/src/lib/firebase.ts` (currently used for FCM only). You'll add Auth alongside it.

---

## 2. Admin CMS (Next.js) — Login & Register

### 2.1 Install Firebase Auth (already installed)

Firebase is already in `package.json`. You just need to import the Auth module.

### 2.2 Update `admin-cms/lib/firebase.ts`

Add Auth exports alongside existing Messaging:

```typescript
import { getAuth, Auth } from 'firebase/auth';  // ← ADD

let auth: Auth | null = null;

export function getFirebaseAuth(): Auth {
  const app = getFirebaseApp();
  if (!auth) {
    auth = getAuth(app);
  }
  return auth;
}
```

### 2.3 Update `admin-cms/contexts/AuthContext.tsx`

Replace the current login flow (which calls your backend API) with Firebase Auth directly:

```typescript
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(true);

  // ─── Listen to Firebase auth state ───
  useEffect(() => {
    const auth = getFirebaseAuth();
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setFirebaseUser(user);

        // Get custom claims (role) from the ID token
        const tokenResult = await user.getIdTokenResult();
        const userRole = tokenResult.claims.role as UserRole;
        setRole(userRole);

        localStorage.setItem('userRole', userRole);
        const expires = new Date(Date.now() + 7 * 864e5).toUTCString();
        document.cookie = `userRole=${encodeURIComponent(userRole)}; expires=${expires}; path=/; SameSite=Lax`;
      } else {
        setFirebaseUser(null);
        setRole(null);
        localStorage.removeItem('userRole');
        document.cookie = 'userRole=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // ─── LOGIN ───
  const login = async (email: string, password: string) => {
    const auth = getFirebaseAuth();
    const userCredential = await signInWithEmailAndPassword(auth, email, password);

    // Firebase automatically persists the session
    // onAuthStateChanged above will fire and set the role
  };

  // ─── LOGOUT ───
  const logout = async () => {
    const auth = getFirebaseAuth();
    await signOut(auth);
    // onAuthStateChanged will clear state
    router.push('/login');
  };

  return (
    <AuthContext.Provider value={{ role, isAuthenticated: !!firebaseUser, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
```

### 2.4 Making Authenticated API Calls

If your CMS needs to call any API (e.g., Firestore, Cloud Functions), attach the Firebase ID token:

```typescript
import { getFirebaseAuth } from '@/lib/firebase';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const auth = getFirebaseAuth();
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');

  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

// Example usage:
const headers = await getAuthHeaders();
const res = await fetch('/api/some-endpoint', { headers });
```

### 2.5 SSR Route Protection (Middleware)

Your current `middleware.ts` checks the `userRole` cookie. This can stay as-is for basic SSR guards. The `userRole` cookie is set client-side in `onAuthStateChanged`.

> [!TIP]
> For **stronger SSR protection**, you can use Firebase's `session cookies` via a Next.js API route:
> 
> 1. After login, call `POST /api/session` with the Firebase ID token
> 2. That API route uses `firebase-admin` to create a session cookie
> 3. Middleware validates the session cookie server-side
> 
> This is optional — the current `userRole` cookie approach works for your use case.

---

## 3. Mobile App (React Native / Expo) — Login & Register

### 3.1 Install Firebase Auth

Since you're using Expo, use the Firebase JS SDK (already partially installed):

```bash
cd mobile-app
npx expo install firebase
```

> [!WARNING]
> **Expo Go** does not support native Firebase modules (`@react-native-firebase/*`). Use the **Firebase JS SDK** (`firebase/auth`) which works in Expo Go. If you eject to a dev build later, you can switch to native modules.

### 3.2 Update `mobile-app/src/lib/firebase.ts`

Add Auth initialization:

```typescript
import { getAuth, Auth, initializeAuth, getReactNativePersistence } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';

let auth: Auth;

export function getFirebaseAuth(): Auth {
  if (!auth) {
    const app = getFirebaseApp();
    // Use AsyncStorage for persistent auth state in React Native
    auth = initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  }
  return auth;
}
```

> [!IMPORTANT]
> In React Native, you **must** use `initializeAuth` with `getReactNativePersistence(AsyncStorage)` instead of `getAuth()`. Otherwise, auth state won't persist across app restarts.

### 3.3 Registration Flow

```typescript
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { getFirebaseAuth } from '../lib/firebase';

async function register(data: {
  name: string;
  email: string;
  password: string;
  phone: string;
  role: string;
  gender: string;
  profileImageUrl?: string;
}) {
  const auth = getFirebaseAuth();

  // ═══ Step 1: Create Firebase account ═══
  const userCredential = await createUserWithEmailAndPassword(
    auth,
    data.email,
    data.password,
  );

  // ═══ Step 2: Set display name ═══
  await updateProfile(userCredential.user, {
    displayName: data.name,
    photoURL: data.profileImageUrl,
  });

  // ═══ Step 3: Store extra user data in Firestore ═══
  // Firebase Auth only stores email, name, photo.
  // Store role, phone, gender, etc. in a Firestore "users" collection.
  await setDoc(doc(db, 'users', userCredential.user.uid), {
    name: data.name,
    email: data.email,
    phone: data.phone,
    role: data.role,
    gender: data.gender,
    profile_image_url: data.profileImageUrl || null,
    is_active: false,  // Requires admin approval
    created_at: serverTimestamp(),
  });

  return userCredential.user;
}
```

### 3.4 Login Flow

```typescript
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { getFirebaseAuth } from '../lib/firebase';

async function login(email: string, password: string) {
  const auth = getFirebaseAuth();

  // ═══ Step 1: Firebase authenticates ═══
  const userCredential = await signInWithEmailAndPassword(auth, email, password);

  // ═══ Step 2: Fetch user profile from Firestore ═══
  const userDoc = await getDoc(doc(db, 'users', userCredential.user.uid));
  if (!userDoc.exists()) {
    throw new Error('User profile not found. Please contact admin.');
  }

  const userData = userDoc.data();

  // ═══ Step 3: Check if account is active ═══
  if (!userData.is_active) {
    // Sign them out — they can't use the app yet
    await signOut(auth);
    throw new Error('Your account is pending admin approval.');
  }

  // ═══ Step 4: Block admin roles from mobile ═══
  if (userData.role === 'SUPER_ADMIN' || userData.role === 'ADMIN') {
    await signOut(auth);
    throw new Error('Admin users must use the admin portal.');
  }

  return {
    firebaseUser: userCredential.user,
    profile: userData,
  };
}
```

### 3.5 Update AuthContext

Replace the current login/logout in `mobile-app/src/contexts/AuthContext.tsx`:

```typescript
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { getFirebaseAuth } from '../lib/firebase';

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [deviceId, setDeviceId] = useState<string | null>(null);

  useEffect(() => {
    const initDevice = async () => {
      const id = await getDeviceId();
      setDeviceId(id);
    };
    initDevice();

    // ═══ Firebase auth state listener ═══
    const auth = getFirebaseAuth();
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        // Fetch profile from Firestore
        const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (userDoc.exists()) {
          const data = userDoc.data();
          setUser({
            id: firebaseUser.uid,
            name: data.name,
            email: data.email,
            phone: data.phone,
            role: data.role,
            // ... other fields
          });
        }
      } else {
        setUser(null);
      }
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const logout = useCallback(async () => {
    const auth = getFirebaseAuth();
    await signOut(auth);
    await clearAuthData();
    setUser(null);
  }, []);

  // ... rest of provider
}
```

---

## 4. Storing User Data (Firestore)

Since there's no backend, user profile data lives in Firestore:

```
Firestore Collection: "users"

Document ID: {firebase_uid}
├── name: "John Doe"
├── email: "john@example.com"
├── phone: "+91 9876543210"
├── role: "TEACHER"              ← SEBA_OFFICER | HEADMASTER | TEACHER
├── gender: "MALE"
├── profile_image_url: "https://..."
├── is_active: false             ← Admin toggles this
├── device_id: "abc123"          ← Bound on first mobile login
├── is_center_superintendent: false
├── created_at: Timestamp
└── updated_at: Timestamp
```

### Firestore Security Rules

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // Users can read their own profile
    match /users/{userId} {
      allow read: if request.auth != null && request.auth.uid == userId;
      allow create: if request.auth != null && request.auth.uid == userId;
      allow update: if request.auth != null && request.auth.uid == userId
                    && !request.resource.data.diff(resource.data).affectedKeys()
                        .hasAny(['role', 'is_active']);
      // Only admins can change role or is_active
    }

    // Admin access — use custom claims
    match /users/{userId} {
      allow read, write: if request.auth.token.role == 'ADMIN'
                         || request.auth.token.role == 'SUPER_ADMIN';
    }
  }
}
```

---

## 5. Role Management with Custom Claims

Firebase custom claims let you embed the `role` directly in the ID token (so you don't need to fetch Firestore on every request).

### Setting Claims (Admin CMS or Cloud Function)

```typescript
// Run this from a Firebase Cloud Function or Admin SDK script
import * as admin from 'firebase-admin';

// Set role for a user
await admin.auth().setCustomUserClaims(uid, {
  role: 'TEACHER',  // or 'ADMIN', 'SEBA_OFFICER', etc.
});
```

### Reading Claims (Client Side)

```typescript
const user = getFirebaseAuth().currentUser;
const tokenResult = await user.getIdTokenResult(true); // force refresh
const role = tokenResult.claims.role; // 'TEACHER', 'ADMIN', etc.
```

> [!NOTE]
> Custom claims require the **Firebase Admin SDK** to set (can't be done from client). You'll need either:
> - A **Cloud Function** that admins trigger to set roles
> - A minimal **Next.js API route** that uses `firebase-admin` to set claims
> 
> Alternatively, just read the role from Firestore (simpler but slightly slower).

---

## 6. Firebase Error Handling

Map Firebase error codes to user-friendly messages:

```typescript
function getFirebaseErrorMessage(error: any): string {
  switch (error.code) {
    case 'auth/user-not-found':
      return 'No account found with this email.';
    case 'auth/wrong-password':
      return 'Incorrect password.';
    case 'auth/email-already-in-use':
      return 'This email is already registered.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please try again later.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your connection.';
    case 'auth/user-disabled':
      return 'This account has been disabled by an admin.';
    default:
      return error.message || 'An unexpected error occurred.';
  }
}
```

---

## 7. Bonus Features (Free with Firebase Auth)

| Feature | Code |
|---|---|
| **Password reset** | `sendPasswordResetEmail(auth, email)` |
| **Email verification** | `sendEmailVerification(user)` |
| **Google sign-in** | Enable in Console + `signInWithPopup(auth, googleProvider)` |
| **Phone OTP** | `signInWithPhoneNumber(auth, phoneNumber, recaptchaVerifier)` |
| **Account linking** | `linkWithCredential(user, credential)` |

---

## 8. File Change Summary

| File | Action | What changes |
|---|---|---|
| `admin-cms/lib/firebase.ts` | MODIFY | Add `getFirebaseAuth()` export |
| `admin-cms/contexts/AuthContext.tsx` | MODIFY | Replace API login with Firebase `signInWithEmailAndPassword` |
| `admin-cms/services/api.ts` | MODIFY | Remove `authApi.login()` / `authApi.logout()` |
| `mobile-app/src/lib/firebase.ts` | MODIFY | Add `getFirebaseAuth()` with AsyncStorage persistence |
| `mobile-app/src/contexts/AuthContext.tsx` | MODIFY | Replace API login with Firebase Auth + Firestore profile |
| `mobile-app/src/services/auth.service.ts` | DELETE | No longer needed — Firebase handles auth directly |
| Firestore | NEW | Create `users` collection with security rules |
