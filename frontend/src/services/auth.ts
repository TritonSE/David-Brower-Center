import { supabase } from "./supabase";

type AuthParams = {
  email: string;
  password: string;
};

/** Matches the minimum the backend enforces when an owner sets a password in Add Admin. */
export const MIN_PASSWORD_LENGTH = 6;

/** Page that invite, reset, and recovery emails link to (see backend inviteUserByEmail calls). */
export const SET_PASSWORD_PATH = "/set-password";

export async function signIn({ email, password }: AuthParams) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    throw new Error(error.message);
  }
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
}

/** Sets a new password for the signed-in user (including one signed in by an email link). */
export async function updatePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Emails a link to the set-password page. Supabase only sends it if the account exists, and
 * succeeds either way, so callers should not reveal whether an email is registered.
 */
export async function sendPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}${SET_PASSWORD_PATH}`,
  });
  if (error) {
    throw new Error(error.message);
  }
}

/** Returns a message describing why a new password is unacceptable, or null if it is fine. */
export function validateNewPassword(password: string, confirmation: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH.toString()} characters.`;
  }
  if (password !== confirmation) {
    return "Passwords do not match.";
  }
  return null;
}
