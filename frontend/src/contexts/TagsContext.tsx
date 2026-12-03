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

import type { ManageTag } from "@/components/manage/types";
import type { Dispatch, ReactNode, SetStateAction } from "react";

import { isAbortError } from "@/api/request";
import { getManageTags } from "@/api/tags";
import { useAuth } from "@/contexts/AuthContext";

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export type TagsContextValue = {
  tags: ManageTag[];
  setTags: Dispatch<SetStateAction<ManageTag[]>>;
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
};

const TagsContext = createContext<TagsContextValue | null>(null);

export function TagsProvider({ children }: { children: ReactNode }) {
  const [tags, setTags] = useState<ManageTag[]>([]);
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
      const records = await getManageTags(abortController.signal);
      if (requestIdRef.current !== requestId) return;
      setTags(
        records.map((tag) => ({
          id: tag.id,
          name: tag.name,
          color: tag.color,
          visibility: tag.visibility,
          assignedOrganizations: tag.assignedOrganizations,
        })),
      );
    } catch (caughtError) {
      if (isAbortError(caughtError) || requestIdRef.current !== requestId) return;
      setTags([]);
      setError(getErrorMessage(caughtError, "Unable to load tags."));
    } finally {
      if (abortRef.current === abortController && requestIdRef.current === requestId) {
        setIsLoading(false);
      }
    }
  }, []);

  // Only the manage page lists tags with their organizations, and only signed-in admins
  // reach it, so load once the session is known and reload when the signed-in user changes.
  const { isLoading: isAuthLoading, isSignedIn, user } = useAuth();
  const userEmail = user?.email ?? null;

  useEffect(() => {
    if (isAuthLoading) return;
    if (!isSignedIn) {
      abortRef.current?.abort();
      requestIdRef.current += 1;
      setTags([]);
      setError(null);
      setIsLoading(false);
      return;
    }
    void load();
    return () => abortRef.current?.abort();
  }, [isAuthLoading, isSignedIn, load, userEmail]);

  const value = useMemo<TagsContextValue>(
    () => ({ tags, setTags, isLoading, error, refetch: load }),
    [tags, isLoading, error, load],
  );

  return <TagsContext.Provider value={value}>{children}</TagsContext.Provider>;
}

export function useTags(): TagsContextValue {
  const ctx = useContext(TagsContext);
  if (!ctx) {
    throw new Error("useTags must be used within a TagsProvider.");
  }
  return ctx;
}
