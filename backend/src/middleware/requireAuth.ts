import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import createError from "http-errors";

import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../config";
import { prisma } from "../lib/prisma";
import { canManageContent, canManageUsers } from "../lib/roles";

import type { NextFunction, Request, RequestHandler, Response } from "express";

export type AuthenticatedUser = {
  supabase_user_id: string;
  profile_picture: string | null;
  role: string;
};

type AuthUserResult = {
  data: { user: { id: string; email?: string | null } } | null;
  error: Error | null;
};

const supabaseAuthUnknown: unknown = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const supabaseAuth = supabaseAuthUnknown as SupabaseClient;

async function loadAuthenticatedUser(req: Request): Promise<AuthenticatedUser> {
  const authHeader = req.headers.authorization;

  if (typeof authHeader !== "string") {
    throw createError(401, "Missing Authorization header");
  }

  const [scheme, token] = authHeader.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    throw createError(401, "Missing or invalid Authorization header");
  }

  const authResult = (await supabaseAuth.auth.getUser(token)) as AuthUserResult;
  const { data: authData, error: authError } = authResult;

  if (authError || !authData?.user) {
    throw createError(401, "Invalid or expired token");
  }

  const existing = await prisma.user.findUnique({
    where: { supabase_user_id: authData.user.id },
    select: { supabase_user_id: true, profile_picture: true, role: true },
  });

  // A valid Supabase session is not enough: accounts must be provisioned through an
  // approved account request or the Add Admin flow, both of which create this row.
  // Never auto-create it here, or anyone who signs up directly with Supabase becomes an admin.
  if (!existing) {
    throw createError(403, "This account has not been approved for access");
  }

  return existing;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    req.authUser = await loadAuthenticatedUser(req);
    next();
  } catch (err: unknown) {
    next(err);
  }
}

function ensureRole(allowed: (role: string) => boolean, message: string): RequestHandler {
  return (req, _res, next) => {
    if (!req.authUser) {
      next(createError(500, "Authenticated user missing from request"));
      return;
    }

    if (!allowed(req.authUser.role)) {
      next(createError(403, message));
      return;
    }

    next();
  };
}

/** Owners and admins: managing organizations and tags. */
export const requireAdmin: RequestHandler[] = [
  requireAuth,
  ensureRole(canManageContent, "Admin access required"),
];

/** Owners only: managing users and account requests. */
export const requireOwner: RequestHandler[] = [
  requireAuth,
  ensureRole(canManageUsers, "Owner access required"),
];

/**
 * For public routes that return extra data to admins (e.g. private tags).
 * Never rejects: a missing, invalid, or non-admin token simply resolves to false.
 * Owners count as admins here.
 */
export async function isAdminRequest(req: Request): Promise<boolean> {
  if (typeof req.headers.authorization !== "string") return false;
  try {
    const user = await loadAuthenticatedUser(req);
    return canManageContent(user.role);
  } catch {
    return false;
  }
}

export function getRequestAuthUser(req: Request): AuthenticatedUser {
  if (!req.authUser) {
    throw createError(500, "Authenticated user missing from request");
  }

  return req.authUser;
}
