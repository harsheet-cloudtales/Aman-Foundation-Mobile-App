import { useEffect, useState } from "react";
import { api, setApiToken } from "./api";
import {
  clearStoredSession,
  getStoredSession,
  saveSession,
  type AuthUser,
  type PermissionMap,
} from "./authStorage";
import { normalizeRoleCode } from "./roles";

export interface User extends AuthUser {
  roleDisplayName?: string | null;
  permissions?: string[] | PermissionMap;
  profileIncomplete?: boolean;
  missingProfileFields?: string[];
}

interface AuthState {
  token: string | null;
  user: User | null;
  isLoading: boolean; // Only true during initial session restore
}

let authState: AuthState = {
  token: null,
  user: null,
  isLoading: true,
};

const listeners = new Set<(state: AuthState) => void>();

const notify = () => {
  const snapshot = { ...authState };
  listeners.forEach((listener) => listener(snapshot));
};

/**
 * Centralized state setter that only notifies when something actually changed.
 * This prevents redundant re-renders across every `useAuth()` consumer.
 */
const setAuthState = (next: Partial<AuthState>) => {
  const merged: AuthState = { ...authState, ...next };
  if (
    merged.token === authState.token &&
    merged.user === authState.user &&
    merged.isLoading === authState.isLoading
  ) {
    return;
  }
  authState = merged;
  notify();
};

// ============================================
// BACKEND RESPONSE TYPES (aman_foundation)
// ============================================
interface LoginResponse {
  success: boolean;
  data: {
    token: string;
    user: {
      id: string;
      username: string;
      email: string;
      roleId: string;
      roleName: string;
      roleDisplayName?: string | null;
      name: string;
      fellowId: string | null;
      fellowName: string | null;
      managerId?: string | null;
      profileIncomplete?: boolean;
      missingProfileFields?: string[];
      permissions?: PermissionMap;
    };
  };
}

interface SignupResponse {
  success: boolean;
  data: {
    id: string;
    name: string;
    username: string;
    email: string;
    status: string;
    roleId: string;
    role?: { name?: string; displayName?: string | null } | null;
  };
}

interface ProfileResponse {
  success: boolean;
  data: {
    id: string;
    name: string;
    username: string;
    email: string;
    roleId: string;
    roleName?: string;
    roleDisplayName?: string | null;
    role?: { name?: string; displayName?: string | null } | null;
    status: string;
    mobile?: string | null;
    avatar?: string | null;
    managerId?: string | null;
    fellow?: { id: string; name: string; avatar?: string | null } | null;
    fellowId?: string | null;
    fellowName?: string | null;
    permissions?: PermissionMap;
    profileIncomplete?: boolean;
    missingProfileFields?: string[];
  };
}

const mapProfileToUser = (data: ProfileResponse["data"]): User => ({
  id: data.id,
  name: data.name,
  username: data.username,
  email: data.email,
  roleId: data.roleId,
  roleName: data.role?.name ?? data.roleName ?? "",
  roleDisplayName: data.role?.displayName ?? data.roleDisplayName ?? null,
  status: data.status,
  mobile: data.mobile ?? undefined,
  avatar: data.avatar || data.fellow?.avatar || null,
  fellowId: data.fellow?.id ?? data.fellowId ?? null,
  fellowName: data.fellow?.name ?? data.fellowName ?? null,
  managerId: data.managerId ?? null,
  permissions: data.permissions,
  profileIncomplete: data.profileIncomplete,
  missingProfileFields: data.missingProfileFields,
});

// ============================================
// SESSION RESTORE
// ============================================
/**
 * Singleton promise so the session restore only runs ONCE for the entire app,
 * no matter how many components call `useAuth()`.
 */
let restorePromise: Promise<void> | null = null;

const clearSession = async () => {
  setAuthState({ token: null, user: null, isLoading: false });
  setApiToken(null);
  notify();
  await clearStoredSession();
};

const restoreSession = (): Promise<void> => {
  if (restorePromise) return restorePromise;

  restorePromise = (async () => {
    try {
      setAuthState({ isLoading: true });

      const persistedSession = await getStoredSession();

      if (!persistedSession) {
        setAuthState({ token: null, user: null, isLoading: false });
        return;
      }

      // Sessions from the old local-only auth flow are not backend JWTs.
      // Drop them so the user signs in against the real API.
      if (persistedSession.token.startsWith("local-")) {
        await clearSession();
        return;
      }

      // Optimistically hydrate from storage while we validate the token.
      authState = {
        token: persistedSession.token,
        user: persistedSession.user as User,
        isLoading: true,
      };
      setApiToken(persistedSession.token);
      notify();

      try {
        const profile = await api.get<ProfileResponse>("/api/users/profile");

        if (profile.success && profile.data) {
          setAuthState({
            token: persistedSession.token,
            user: mapProfileToUser(profile.data),
            isLoading: false,
          });
        } else {
          // No profile data returned — treat as unauthenticated.
          await clearSession();
        }
      } catch {
        // Token is invalid/expired, clear session.
        await clearSession();
      }
    } catch (error) {
      console.error("Session restore error:", error);
      authState = { token: null, user: null, isLoading: false };
      notify();
    }
  })();

  return restorePromise;
};

export function useAuth() {
  const [state, setState] = useState<AuthState>(authState);

  useEffect(() => {
    const listener = (nextState: AuthState) => setState(nextState);
    listeners.add(listener);

    void restoreSession();

    return () => {
      listeners.delete(listener);
    };
  }, []);

  const login = async (identifier: string, password: string) => {
    const isEmail = identifier.includes("@");
    const body = isEmail
      ? { email: identifier, password }
      : { username: identifier, password };

    const response = await api.post<LoginResponse>(
      "/api/auth/login",
      body,
      false,
    );

    const { token, user } = response.data;

    setApiToken(token);

    const nextUser: User = {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      roleId: user.roleId,
      roleName: user.roleName,
      roleDisplayName: user.roleDisplayName ?? null,
      status: "ACTIVE",
      fellowId: user.fellowId ?? null,
      fellowName: user.fellowName ?? null,
      managerId: user.managerId ?? null,
      permissions: user.permissions,
      profileIncomplete: user.profileIncomplete,
      missingProfileFields: user.missingProfileFields,
    };

    setAuthState({ token, user: nextUser, isLoading: false });
    await saveSession({ token, user: nextUser });
  };

  const register = async (payload: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    mobile: string;
    roleId: string;
  }) => {
    const response = await api.post<SignupResponse>(
      "/api/auth/signup",
      payload,
      false,
    );

    return response.data;
  };

  const logout = async () => {
    // Reset state first, then clear storage. No global loading toggle.
    setAuthState({ token: null, user: null, isLoading: false });
    setApiToken(null);
    await clearStoredSession();
  };

  /** Updates the signed-in user's cached profile fields and persists the session. */
  const updateUser = async (updates: Partial<User>) => {
    const currentUser = authState.user;
    if (!currentUser) return;
    const nextUser = { ...currentUser, ...updates };
    setAuthState({ ...authState, user: nextUser });
    if (authState.token) {
      try {
        await saveSession({ token: authState.token, user: nextUser });
      } catch (error) {
        console.error("Failed to persist updated user session:", error);
      }
    }
  };

  /** Re-reads effective permissions after the signed-in user's access changes. */
  const refreshPermissions = async () => {
    if (!authState.token) return;
    try {
      const profile = await api.get<ProfileResponse>("/api/users/profile");
      if (!profile.success || !profile.data) return;
      const nextUser = mapProfileToUser(profile.data);
      setAuthState({ ...authState, user: nextUser });
      await saveSession({ token: authState.token, user: nextUser });
    } catch {
      // Keep the current session if the refresh fails; the next validation
      // will reconcile permissions from the server.
    }
  };

  /**
   * Web-app parity: checks the user's effective page permissions.
   * ADMIN is a superadmin and always passes. Missing permission data is
   * treated as "allowed" exactly like the web app.
   */
  const can = (page?: string | null, action: "READ" | "WRITE" = "READ") => {
    if (!page) return true;

    const currentUser = state.user;
    if (!currentUser) return false;

    if (normalizeRoleCode(currentUser.roleName) === "ADMIN") return true;

    const permissions = currentUser.permissions;
    if (!permissions) return true;

    if (Array.isArray(permissions)) {
      return permissions.includes(page);
    }

    const pagePermissions = permissions[page];
    if (!pagePermissions) return false;

    return action === "WRITE"
      ? Boolean(pagePermissions.write)
      : Boolean(pagePermissions.read);
  };

  return {
    token: state.token,
    user: state.user,
    isLoading: state.isLoading,
    // Web-app parity: pages that redirect while auth is restoring use this.
    isInitializing: state.isLoading,
    permissions: state.user?.permissions,
    can,
    updateUser,
    refreshPermissions,
    login,
    register,
    logout,
    isAuthenticated: Boolean(state.token),
  };
}
