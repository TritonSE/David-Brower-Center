/**
 * Access levels, matching ROLES in backend/src/lib/roles.ts (the backend enforces them).
 * - owner: everything an admin can do, plus managing users and account requests.
 * - admin: manages organizations and tags.
 */
export const ROLES = ["owner", "admin"] as const;

export type Role = (typeof ROLES)[number];

export const DEFAULT_ROLE: Role = "admin";

const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function formatRole(role: string): string {
  return isRole(role) ? ROLE_LABELS[role] : role;
}

/** Can add, edit, and remove users and approve or reject account requests. */
export function canManageUsers(role: string | null | undefined): boolean {
  return role === "owner";
}
