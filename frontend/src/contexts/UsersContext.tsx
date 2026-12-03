"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type { Dispatch, ReactNode, SetStateAction } from "react";

import { isAbortError } from "@/api/request";
import { getUsers, type UserAccount } from "@/api/users";
import { useAuth } from "@/contexts/AuthContext";

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export type UsersContextValue = {
  users: UserAccount[];
  setUsers: Dispatch<SetStateAction<UserAccount[]>>;
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
};

const UsersContext = createContext<UsersContextValue | null>(null);

export function UsersProvider({ children }: { children: ReactNode }) {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const abortController = new AbortController();
    abortRef.current = abortController;
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    setIsLoading(true);
    setError(null);

    try {
      const result = await getUsers(abortController.signal);
      if (requestIdRef.current !== requestId) return;
      if (!result.success) {
        setUsers([]);
        setError(result.error || "Unable to load users.");
        return;
      }
      setUsers(result.data);
    } catch (caughtError) {
      if (isAbortError(caughtError) || requestIdRef.current !== requestId) return;
      setUsers([]);
      setError(getErrorMessage(caughtError, "Unable to load users."));
    } finally {
      if (abortRef.current === abortController && requestIdRef.current === requestId) {
        setIsLoading(false);
      }
    }
  }, []);

  // Listing users requires an admin session, so wait for the session check, skip signed-out
  // visitors, and reload when the signed-in user changes.
  const { isLoading: isAuthLoading, isSignedIn, user } = useAuth();
  const userEmail = user?.email ?? null;

  useEffect(() => {
    if (isAuthLoading) return;
    if (!isSignedIn) {
      abortRef.current?.abort();
      requestIdRef.current += 1;
      setUsers([]);
      setError(null);
      setIsLoading(false);
      return;
    }
    void load();
    return () => abortRef.current?.abort();
  }, [isAuthLoading, isSignedIn, load, userEmail]);

  const value = useMemo<UsersContextValue>(
    () => ({ users, setUsers, isLoading, error, refetch: load }),
    [users, isLoading, error, load],
  );

  return <UsersContext.Provider value={value}>{children}</UsersContext.Provider>;
}

export function useUsers(): UsersContextValue {
  const ctx = useContext(UsersContext);
  if (!ctx) {
    throw new Error("useUsers must be used within a UsersProvider.");
  }
  return ctx;
}
