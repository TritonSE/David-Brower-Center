/**
 * Access levels for app users. This list is the single source of truth: the API rejects any
 * other value, and a database CHECK constraint (see the add_user_role_check migration) enforces
 * the same set. To add a level, add it here, to that constraint, and to
 * frontend/src/constants/roles.ts, then decide what it may do in the helpers below.
 *
 * - owner: everything an admin can do, plus managing users (add, edit, remove, change roles)
 *   and approving or rejecting account requests.
 * - admin: manages organizations and tags.
 */
export const ROLES = ["owner", "admin"] as const;

export type Role = (typeof ROLES)[number];

/** Role given to accounts created without an explicit one (e.g. approved account requests). */
export const DEFAULT_ROLE: Role = "admin";

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Can manage organizations and tags, and see private data. */
export function canManageContent(role: string): boolean {
  return role === "owner" || role === "admin";
}

/** Can add, edit, and remove users and approve or reject account requests. */
export function canManageUsers(role: string): boolean {
  return role === "owner";
}
