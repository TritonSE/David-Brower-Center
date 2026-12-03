"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { createAccountCreationRequest } from "../../api/accountCreationRequests";
import { sendPasswordReset, signIn } from "../../services/auth";

import styles from "./SignIn.module.css";

function GoogleIcon() {
  return (
    <Image
      src="/Sign_In/svgs/icons8-google-1.svg"
      alt="Google"
      width={20}
      height={20}
      className={styles.authIconGoogle}
      aria-hidden
    />
  );
}

function EyeIcon({ show }: { show: boolean }) {
  if (show) {
    return (
      <svg
        className={styles.authIconEye}
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
        />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
        />
      </svg>
    );
  }
  return (
    <Image
      src="/Sign_In/svgs/Mask.svg"
      alt=""
      width={24}
      height={24}
      className={styles.authIconEye}
      aria-hidden
    />
  );
}

type AuthMode = "signin" | "signup" | "signup-success" | "forgot" | "forgot-sent";

export default function SignIn() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signin");
  const [showPassword, setShowPassword] = useState(false);
  const [signInEmail, setSignInEmail] = useState("");
  const [signInPassword, setSignInPassword] = useState("");
  const [signUpName, setSignUpName] = useState("");
  const [signUpEmail, setSignUpEmail] = useState("");
  const [signUpTouched, setSignUpTouched] = useState(false);
  const [signUpError, setSignUpError] = useState<string | null>(null);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [isSignUpSubmitting, setIsSignUpSubmitting] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [isResetSubmitting, setIsResetSubmitting] = useState(false);

  const nameError = signUpTouched && !signUpName.trim();
  const emailError = signUpTouched && !signUpEmail.trim();

  async function handleSignUpSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSignUpTouched(true);
    setSignUpError(null);
    if (!signUpName.trim() || !signUpEmail.trim()) return;
    setIsSignUpSubmitting(true);
    try {
      await createAccountCreationRequest({ email: signUpEmail, name: signUpName });
      setSignUpName("");
      setSignUpEmail("");
      setSignUpTouched(false);
      setMode("signup-success");
    } catch (error) {
      console.error(error);
      setSignUpError(
        error instanceof Error ? error.message : "Unable to submit your account request.",
      );
    } finally {
      setIsSignUpSubmitting(false);
    }
  }

  async function handleSignInSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!signInEmail.trim() || !signInPassword.trim()) return;
    setSignInError(null);
    try {
      await signIn({ email: signInEmail, password: signInPassword });
      router.push("/");
    } catch (error) {
      console.error(error);
      setSignInError(error instanceof Error ? error.message : "Unable to sign in.");
    }
  }

  async function handleResetSubmit(e: React.FormEvent) {
    e.preventDefault();
    const email = resetEmail.trim();
    if (!email) {
      setResetError("Enter your email address.");
      return;
    }
    setResetError(null);
    setIsResetSubmitting(true);
    try {
      await sendPasswordReset(email);
      setMode("forgot-sent");
    } catch (error) {
      console.error(error);
      setResetError(error instanceof Error ? error.message : "Unable to send a reset link.");
    } finally {
      setIsResetSubmitting(false);
    }
  }

  function backToSignIn() {
    setResetError(null);
    setMode("signin");
  }

  if (mode === "forgot" || mode === "forgot-sent") {
    return (
      <div className={styles.authPage}>
        <div className={styles.authCard}>
          <h1 className={styles.authHeading}>Reset password</h1>
          {mode === "forgot-sent" ? (
            <p className={styles.authSubheading}>
              If an account exists for {resetEmail.trim()}, we&apos;ve emailed it a link to choose a
              new password. The link expires after a while, so use it soon.
            </p>
          ) : (
            <>
              <p className={styles.authSubheading}>
                Enter your account email and we&apos;ll send you a link to choose a new password.
              </p>
              <form
                className={styles.authForm}
                onSubmit={(e) => {
                  void handleResetSubmit(e);
                }}
              >
                <div className={styles.authFieldGroup}>
                  <label htmlFor="reset-email" className={styles.authLabel}>
                    Email
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    className={styles.authInput}
                    placeholder="email@address.com"
                    disabled={isResetSubmitting}
                  />
                </div>
                {resetError && <p className={styles.authError}>{resetError}</p>}
                <button
                  type="submit"
                  className={styles.authBtnPrimary}
                  disabled={isResetSubmitting}
                >
                  {isResetSubmitting ? "Sending..." : "Send reset link"}
                </button>
              </form>
            </>
          )}
          <p className={styles.authFooterText}>
            <button type="button" onClick={backToSignIn} className={styles.authLink}>
              Back to sign in
            </button>
          </p>
        </div>
      </div>
    );
  }

  if (mode === "signup-success") {
    return (
      <div className={styles.confirmationView}>
        <div className={styles.confirmationCard}>
          <h1 className={styles.confirmationHeading}>
            We&apos;ve received your
            <br />
            account request!
          </h1>
          <p className={styles.confirmationBody}>
            You will be notified by email if your account is approved.
          </p>
          <p className={styles.confirmationFooter}>
            Haven&apos;t received a response yet?{" "}
            <a href="#" className={styles.confirmationLink}>
              Contact us
            </a>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.authPage}>
      <div className={styles.authCard}>
        {mode === "signin" ? (
          <>
            <h1 className={styles.authHeading}>Sign in</h1>
            <p className={styles.authSubheading}>Welcome back to DBC Database!</p>

            <form
              className={styles.authForm}
              onSubmit={(e) => {
                void handleSignInSubmit(e);
              }}
            >
              <div className={styles.authFieldGroup}>
                <label htmlFor="email" className={styles.authLabel}>
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={signInEmail}
                  onChange={(e) => setSignInEmail(e.target.value)}
                  className={styles.authInput}
                  placeholder="email@address.com"
                />
              </div>

              <div className={styles.authFieldGroup}>
                <div className={styles.authLabelRow}>
                  <label htmlFor="password" className={styles.authLabel}>
                    Password
                  </label>
                  <button
                    type="button"
                    className={styles.authLink}
                    onClick={() => {
                      setResetEmail(signInEmail);
                      setResetError(null);
                      setMode("forgot");
                    }}
                  >
                    Forgot?
                  </button>
                </div>
                <div className={styles.authInputWrapper}>
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={signInPassword}
                    onChange={(e) => setSignInPassword(e.target.value)}
                    className={`${styles.authInput} ${styles.authInputPassword}`}
                    placeholder="password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className={styles.authPasswordToggle}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    <EyeIcon show={showPassword} />
                  </button>
                </div>
              </div>

              {signInError && <p className={styles.authError}>{signInError}</p>}

              <button type="submit" className={styles.authBtnPrimary}>
                Sign in
              </button>
            </form>

            <p className={styles.authFooterText}>
              Don&apos;t have an account?{" "}
              <button
                type="button"
                onClick={() => {
                  setSignInEmail("");
                  setSignInPassword("");
                  setMode("signup");
                }}
                className={styles.authLink}
              >
                Sign up
              </button>
            </p>

            <div className={styles.authDivider}>
              <div className={styles.authDividerLine} />
              <div className={styles.authDividerText}>
                <span>or</span>
              </div>
            </div>

            <button type="button" className={styles.authBtnGoogle}>
              <GoogleIcon />
              Sign in with Google
            </button>
          </>
        ) : (
          <>
            <h1 className={styles.authHeading}>Create account</h1>
            <p className={styles.authSubheading}>Request admin access to DBC Database.</p>

            <form
              className={styles.authForm}
              onSubmit={(e) => {
                void handleSignUpSubmit(e);
              }}
            >
              <div className={styles.authFieldGroup}>
                <label htmlFor="signup-name" className={styles.authLabel}>
                  Name
                </label>
                <input
                  id="signup-name"
                  type="text"
                  autoComplete="name"
                  value={signUpName}
                  onChange={(e) => setSignUpName(e.target.value)}
                  className={`${styles.authInput} ${nameError ? styles.authInputError : ""}`}
                  placeholder="Jane Doe"
                />
                {nameError && <p className={styles.authError}>This field is required</p>}
              </div>

              <div className={styles.authFieldGroup}>
                <label htmlFor="signup-email" className={styles.authLabel}>
                  Email
                </label>
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  value={signUpEmail}
                  onChange={(e) => setSignUpEmail(e.target.value)}
                  className={`${styles.authInput} ${emailError ? styles.authInputError : ""}`}
                  placeholder="email@address.com"
                />
                {emailError && <p className={styles.authError}>This field is required</p>}
              </div>

              {signUpError && <p className={styles.authError}>{signUpError}</p>}

              <button type="submit" className={styles.authBtnPrimary} disabled={isSignUpSubmitting}>
                {isSignUpSubmitting ? "Submitting..." : "Request account"}
              </button>
            </form>

            <p className={styles.authFooterText}>
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => {
                  setSignUpName("");
                  setSignUpEmail("");
                  setSignUpTouched(false);
                  setSignUpError(null);
                  setMode("signin");
                }}
                className={styles.authLink}
              >
                Sign in
              </button>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
