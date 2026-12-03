"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import styles from "@/app/signIn/SignIn.module.css";
import { useAuth } from "@/contexts/AuthContext";
import { MIN_PASSWORD_LENGTH, updatePassword, validateNewPassword } from "@/services/auth";

/**
 * Landing page for invite and password-reset emails. Supabase verifies the emailed link, then
 * redirects here with the session in the URL; the Supabase client reads it on load, so by the
 * time the auth context finishes loading the person is signed in (or the link was bad).
 */
export default function SetPasswordPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  // Supabase reports a bad link (expired, already used) in the URL hash, e.g.
  // #error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid...
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const description = params.get("error_description");
    if (description) setLinkError(description);
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const problem = validateNewPassword(password, confirmation);
    if (problem) {
      setError(problem);
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await updatePassword(password);
      router.replace("/");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to set your password.");
      setIsSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <div className={styles.authPage}>
        <div className={styles.authCard}>
          <p className={styles.authSubheading}>Checking your link...</p>
        </div>
      </div>
    );
  }

  // A link error wins even if someone is already signed in on this browser, so they are not
  // offered a form that would change a different account's password.
  if (!user || linkError) {
    return (
      <div className={styles.authPage}>
        <div className={styles.authCard}>
          <h1 className={styles.authHeading}>Link expired</h1>
          <p className={styles.authSubheading}>
            {linkError
              ? linkError.replace(/\.?$/, ".")
              : "This link is invalid or has already been used."}{" "}
            Request a new one from the sign-in page using &ldquo;Forgot?&rdquo;, or ask an owner to
            invite you again.
          </p>
          <button
            type="button"
            className={styles.authBtnPrimary}
            style={{ marginTop: 16 }}
            onClick={() => router.push("/signIn")}
          >
            Go to sign in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.authPage}>
      <div className={styles.authCard}>
        <h1 className={styles.authHeading}>Choose a password</h1>
        <p className={styles.authSubheading}>
          {user.email ? `Set the password for ${user.email}.` : "Set your password."} You&apos;ll
          use it to sign in from now on.
        </p>

        <form
          className={styles.authForm}
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <div className={styles.authFieldGroup}>
            <label htmlFor="new-password" className={styles.authLabel}>
              New password
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={styles.authInput}
              placeholder={`At least ${MIN_PASSWORD_LENGTH.toString()} characters`}
              disabled={isSubmitting}
            />
          </div>

          <div className={styles.authFieldGroup}>
            <label htmlFor="confirm-password" className={styles.authLabel}>
              Confirm password
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              className={styles.authInput}
              disabled={isSubmitting}
            />
          </div>

          {error && <p className={styles.authError}>{error}</p>}

          <button type="submit" className={styles.authBtnPrimary} disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : "Set password"}
          </button>
        </form>
      </div>
    </div>
  );
}
