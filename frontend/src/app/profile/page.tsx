"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  type ChangeEvent,
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
  type SyntheticEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import styles from "./AdminProfile.module.css";

import { type Profile, updateProfile, updateProfilePhoto } from "@/api/profile";
import { formatRole } from "@/constants/roles";
import { useAuth } from "@/contexts/AuthContext";
import { signIn, updatePassword, validateNewPassword } from "@/services/auth";

const emptyProfile = {
  name: "",
  email: "",
  phone: "",
  role: "",
};

const emptyPasswordForm = {
  current: "",
  next: "",
  confirm: "",
};

const defaultProfilePhotoSrc = "/adminProfile/defaultAvatar.svg";
const photoCropStage = {
  width: 520,
  height: 230,
  cropSize: 210,
};
const minPhotoZoom = 1;
const maxPhotoZoom = 2.5;

type ProfileForm = typeof emptyProfile;
type PasswordField = keyof typeof emptyPasswordForm;
type PhotoPosition = { x: number; y: number };
type PhotoSize = { width: number; height: number };

function getProfileError(profile: ProfileForm) {
  const trimmedName = profile.name.trim();
  const trimmedEmail = profile.email.trim();
  const trimmedPhone = profile.phone.trim();

  if (!trimmedName) {
    return "Name is required.";
  }
  if (!/^[a-z\s]+$/i.test(trimmedName)) {
    return "Name can only contain letters and spaces.";
  }

  if (!trimmedEmail) {
    return "Email is required.";
  }
  const atIndex = trimmedEmail.indexOf("@");
  const dotIndex = trimmedEmail.lastIndexOf(".");
  const hasValidEmail =
    !trimmedEmail.includes(" ") &&
    atIndex > 0 &&
    dotIndex > atIndex + 1 &&
    dotIndex < trimmedEmail.length - 1;
  if (!hasValidEmail) {
    return "Enter a valid email address.";
  }

  if (trimmedPhone && !/^[0-9-]+$/.test(trimmedPhone)) {
    return "Phone number can only contain numbers and dashes.";
  }

  return null;
}

function normalizeProfile(profile: ProfileForm) {
  return {
    ...profile,
    name: profile.name.trim().replace(/\s+/g, " "),
    email: profile.email.trim(),
    phone: profile.phone.trim(),
  };
}

function profileToForm(profile: Profile): ProfileForm {
  const combinedName = [profile.firstName, profile.lastName]
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(" ");
  return {
    name: combinedName,
    email: profile.email,
    phone: profile.phone,
    role: profile.role,
  };
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const collapsed = fullName.trim().replace(/\s+/g, " ");
  const firstSpace = collapsed.indexOf(" ");
  if (firstSpace === -1) {
    return { firstName: collapsed, lastName: "" };
  }
  return {
    firstName: collapsed.slice(0, firstSpace),
    lastName: collapsed.slice(firstSpace + 1),
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getPhotoBounds(
  naturalWidth: number,
  naturalHeight: number,
  zoom: number,
  stage: PhotoSize,
) {
  const baseScale = Math.max(
    photoCropStage.cropSize / naturalWidth,
    photoCropStage.cropSize / naturalHeight,
  );
  const scale = baseScale * zoom;
  const width = naturalWidth * scale;
  const height = naturalHeight * scale;
  const cropLeft = (stage.width - photoCropStage.cropSize) / 2;
  const cropTop = (stage.height - photoCropStage.cropSize) / 2;

  return {
    width,
    height,
    cropLeft,
    cropTop,
    minX: cropLeft + photoCropStage.cropSize - width,
    maxX: cropLeft,
    minY: cropTop + photoCropStage.cropSize - height,
    maxY: cropTop,
  };
}

function clampPhotoPosition(
  position: PhotoPosition,
  naturalSize: PhotoSize,
  zoom: number,
  stage: PhotoSize,
) {
  const bounds = getPhotoBounds(naturalSize.width, naturalSize.height, zoom, stage);

  return {
    x: clamp(position.x, bounds.minX, bounds.maxX),
    y: clamp(position.y, bounds.minY, bounds.maxY),
  };
}

function getCenteredPhotoPosition(naturalSize: PhotoSize, zoom: number, stage: PhotoSize) {
  const bounds = getPhotoBounds(naturalSize.width, naturalSize.height, zoom, stage);

  return clampPhotoPosition(
    {
      x: (stage.width - bounds.width) / 2,
      y: (stage.height - bounds.height) / 2,
    },
    naturalSize,
    zoom,
    stage,
  );
}

export default function AdminProfile() {
  const {
    signOut,
    user: authUser,
    profile: authProfile,
    isProfileLoading: isLoading,
    profileError: loadError,
    setProfile: setAuthProfile,
    setSignOutGuard,
  } = useAuth();
  const router = useRouter();
  const photoInputRef = useRef<HTMLInputElement>(null);
  const photoStageRef = useRef<HTMLDivElement>(null);
  const photoPreviewRef = useRef<HTMLImageElement>(null);
  const photoDragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const profile = authProfile ? profileToForm(authProfile) : emptyProfile;
  const [draftProfile, setDraftProfile] = useState<ProfileForm>(emptyProfile);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isPasswordSuccessOpen, setIsPasswordSuccessOpen] = useState(false);
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [isPhotoSuccessOpen, setIsPhotoSuccessOpen] = useState(false);
  const [photoDraftSrc, setPhotoDraftSrc] = useState<string | null>(null);
  const [photoNaturalSize, setPhotoNaturalSize] = useState<PhotoSize | null>(null);
  const [photoPosition, setPhotoPosition] = useState<PhotoPosition>({ x: 0, y: 0 });
  const [photoZoom, setPhotoZoom] = useState(minPhotoZoom);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [passwordForm, setPasswordForm] = useState(emptyPasswordForm);
  const [focusedPasswordField, setFocusedPasswordField] = useState<PasswordField | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordToast, setPasswordToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const activeProfile = isEditing ? draftProfile : profile;
  const avatarSrc = authProfile?.profilePicture || defaultProfilePhotoSrc;

  // The crop stage is responsive (CSS width: 100%), so read its real rendered
  // size rather than assuming the design-time dimensions. The crop circle is
  // centered in the stage, so an inaccurate width shifts the saved crop.
  const getPhotoStageSize = useCallback((): PhotoSize => {
    const stage = photoStageRef.current;
    if (!stage) {
      return { width: photoCropStage.width, height: photoCropStage.height };
    }
    return { width: stage.clientWidth, height: stage.clientHeight };
  }, []);

  useEffect(() => {
    if (!isDraggingPhoto || !photoNaturalSize) {
      return;
    }
    const naturalSize = photoNaturalSize;

    function handleMouseMove(event: MouseEvent) {
      if (!photoDragRef.current) {
        return;
      }

      const deltaX = event.clientX - photoDragRef.current.startX;
      const deltaY = event.clientY - photoDragRef.current.startY;

      setPhotoPosition(
        clampPhotoPosition(
          {
            x: photoDragRef.current.originX + deltaX,
            y: photoDragRef.current.originY + deltaY,
          },
          naturalSize,
          photoZoom,
          getPhotoStageSize(),
        ),
      );
    }

    function handleMouseUp() {
      photoDragRef.current = null;
      setIsDraggingPhoto(false);
    }

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDraggingPhoto, photoNaturalSize, photoZoom, getPhotoStageSize]);

  function startEditing() {
    setDraftProfile(profile);
    setProfileError(null);
    setIsEditing(true);
  }

  async function saveProfile() {
    if (isSaving) return;

    const nextError = getProfileError(draftProfile);
    if (nextError) {
      setProfileError(nextError);
      return;
    }

    const normalized = normalizeProfile(draftProfile);
    const { firstName, lastName } = splitName(normalized.name);

    setIsSaving(true);
    setProfileError(null);

    try {
      const updated = await updateProfile({
        firstName,
        lastName,
        email: normalized.email,
        phone: normalized.phone,
      });
      setAuthProfile(updated);
      setDraftProfile(profileToForm(updated));
      setIsEditing(false);
    } catch (error: unknown) {
      setProfileError(error instanceof Error ? error.message : "Failed to save profile.");
    } finally {
      setIsSaving(false);
    }
  }

  function updateProfileField(key: keyof typeof draftProfile, value: string) {
    const nextProfile = { ...draftProfile, [key]: value };
    setDraftProfile(nextProfile);
    setProfileError(getProfileError(nextProfile));
  }

  function resetPhotoEditor() {
    setPhotoDraftSrc(null);
    setPhotoNaturalSize(null);
    setPhotoPosition({ x: 0, y: 0 });
    setPhotoZoom(minPhotoZoom);
    setIsDraggingPhoto(false);
    setPhotoError(null);
    photoDragRef.current = null;
    if (photoInputRef.current) {
      photoInputRef.current.value = "";
    }
  }

  function openPhotoEditor() {
    setIsPhotoSuccessOpen(false);
    resetPhotoEditor();
    setIsPhotoModalOpen(true);
  }

  function closePhotoEditor() {
    resetPhotoEditor();
    setIsPhotoModalOpen(false);
  }

  function handlePhotoFile(file?: File) {
    if (!file || !file.type.startsWith("image/")) {
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setPhotoDraftSrc(typeof reader.result === "string" ? reader.result : null);
      setPhotoNaturalSize(null);
      setPhotoPosition({ x: 0, y: 0 });
      setPhotoZoom(minPhotoZoom);
    };
    reader.readAsDataURL(file);
  }

  function handlePhotoInputChange(event: ChangeEvent<HTMLInputElement>) {
    handlePhotoFile(event.target.files?.[0]);
  }

  function handlePhotoDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    handlePhotoFile(event.dataTransfer.files?.[0]);
  }

  function handlePhotoPreviewLoad(event: SyntheticEvent<HTMLImageElement>) {
    const nextNaturalSize = {
      width: event.currentTarget.naturalWidth,
      height: event.currentTarget.naturalHeight,
    };

    setPhotoNaturalSize(nextNaturalSize);
    setPhotoPosition(getCenteredPhotoPosition(nextNaturalSize, minPhotoZoom, getPhotoStageSize()));
    setPhotoZoom(minPhotoZoom);
  }

  function updatePhotoZoom(nextZoom: number) {
    const clampedZoom = clamp(nextZoom, minPhotoZoom, maxPhotoZoom);

    if (!photoNaturalSize) {
      setPhotoZoom(clampedZoom);
      return;
    }

    const stage = getPhotoStageSize();
    const currentBounds = getPhotoBounds(
      photoNaturalSize.width,
      photoNaturalSize.height,
      photoZoom,
      stage,
    );
    const nextBounds = getPhotoBounds(
      photoNaturalSize.width,
      photoNaturalSize.height,
      clampedZoom,
      stage,
    );
    const centerX = photoPosition.x + currentBounds.width / 2;
    const centerY = photoPosition.y + currentBounds.height / 2;

    setPhotoZoom(clampedZoom);
    setPhotoPosition(
      clampPhotoPosition(
        {
          x: centerX - nextBounds.width / 2,
          y: centerY - nextBounds.height / 2,
        },
        photoNaturalSize,
        clampedZoom,
        stage,
      ),
    );
  }

  function beginPhotoDrag(event: ReactMouseEvent<HTMLDivElement>) {
    if (!photoDraftSrc || !photoNaturalSize) {
      return;
    }

    event.preventDefault();
    photoDragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: photoPosition.x,
      originY: photoPosition.y,
    };
    setIsDraggingPhoto(true);
  }

  async function savePhotoChanges() {
    if (!photoDraftSrc || !photoNaturalSize || !photoPreviewRef.current || isSavingPhoto) {
      return;
    }

    const outputSize = 320;
    const bounds = getPhotoBounds(
      photoNaturalSize.width,
      photoNaturalSize.height,
      photoZoom,
      getPhotoStageSize(),
    );
    const scaleToCanvas = outputSize / photoCropStage.cropSize;
    const canvas = document.createElement("canvas");
    canvas.width = outputSize;
    canvas.height = outputSize;
    const context = canvas.getContext("2d");

    if (!context) {
      return;
    }

    context.beginPath();
    context.arc(outputSize / 2, outputSize / 2, outputSize / 2, 0, Math.PI * 2);
    context.closePath();
    context.clip();
    context.drawImage(
      photoPreviewRef.current,
      (photoPosition.x - bounds.cropLeft) * scaleToCanvas,
      (photoPosition.y - bounds.cropTop) * scaleToCanvas,
      bounds.width * scaleToCanvas,
      bounds.height * scaleToCanvas,
    );

    const dataUrl = canvas.toDataURL("image/png");

    setIsSavingPhoto(true);
    setPhotoError(null);

    try {
      const updated = await updateProfilePhoto(dataUrl);
      setAuthProfile(updated);
      setIsPhotoModalOpen(false);
      resetPhotoEditor();
      setIsPhotoSuccessOpen(true);
    } catch (error: unknown) {
      setPhotoError(error instanceof Error ? error.message : "Failed to save profile photo.");
    } finally {
      setIsSavingPhoto(false);
    }
  }

  function openChangePassword() {
    setPasswordToast(null);
    setPasswordForm(emptyPasswordForm);
    setFocusedPasswordField(null);
    setIsPasswordSuccessOpen(false);
    setIsPasswordModalOpen(true);
  }

  function isProfileDirty() {
    if (!isEditing) {
      return false;
    }

    const normalizedDraft = normalizeProfile(draftProfile);
    const normalizedProfile = normalizeProfile(profile);

    return (
      normalizedDraft.name !== normalizedProfile.name ||
      normalizedDraft.email !== normalizedProfile.email ||
      normalizedDraft.phone !== normalizedProfile.phone
    );
  }

  function closeChangePassword() {
    setPasswordToast(null);
    setFocusedPasswordField(null);
    setPasswordForm(emptyPasswordForm);
    setIsPasswordSuccessOpen(false);
    setIsPasswordModalOpen(false);
  }

  function updatePasswordField(key: keyof typeof passwordForm, value: string) {
    setPasswordForm((prev) => ({ ...prev, [key]: value }));
    if (passwordToast) {
      setPasswordToast(null);
    }
  }

  async function savePassword() {
    if (isChangingPassword) return;
    const { current, next, confirm } = passwordForm;

    if (!current || !next || !confirm) {
      setPasswordToast({ type: "error", message: "Please finish filling out the fields." });
      return;
    }

    const problem = validateNewPassword(next, confirm);
    if (problem) {
      setPasswordToast({ type: "error", message: problem });
      return;
    }

    // Supabase's sign-in email, which can differ from the profile's until a change confirms.
    const email = authUser?.email ?? authProfile?.email;
    if (!email) {
      setPasswordToast({ type: "error", message: "Unable to confirm your account email." });
      return;
    }

    setIsChangingPassword(true);
    setPasswordToast(null);
    try {
      // Supabase lets any signed-in session set a new password, so check the current one first.
      try {
        await signIn({ email, password: current });
      } catch {
        setPasswordToast({ type: "error", message: "Current password is incorrect." });
        return;
      }

      await updatePassword(next);
      setPasswordForm(emptyPasswordForm);
      setFocusedPasswordField(null);
      setIsPasswordModalOpen(false);
      setIsPasswordSuccessOpen(true);
    } catch (error) {
      setPasswordToast({
        type: "error",
        message: error instanceof Error ? error.message : "Unable to change your password.",
      });
    } finally {
      setIsChangingPassword(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    router.push("/signIn");
  }

  // The shared header owns the Sign Out button; ask before it discards unsaved
  // profile edits.
  useEffect(() => {
    setSignOutGuard(() => {
      if (isPasswordModalOpen || isPhotoModalOpen || isPhotoSuccessOpen || !isProfileDirty()) {
        return false;
      }
      setShowSignOutConfirm(true);
      return true;
    });
    return () => setSignOutGuard(null);
  });

  return (
    <div className={styles.page}>
      <section className={styles.profileCard}>
        <div className={styles.profileCardInner}>
          <div className={styles.profileHero}>
            <div className={styles.profileAvatarShell}>
              {isLoading ? (
                <div
                  className={`${styles.skeleton} ${styles.skeletonAvatarLarge}`}
                  aria-hidden="true"
                />
              ) : (
                <Image
                  src={avatarSrc}
                  alt={activeProfile.name}
                  width={100}
                  height={100}
                  className={styles.avatarLarge}
                  unoptimized
                />
              )}
              {isEditing && (
                <button
                  type="button"
                  className={styles.avatarEditBadge}
                  aria-label="Edit profile photo"
                  onClick={openPhotoEditor}
                >
                  <Image src="/adminProfile/vector.png" alt="" width={18} height={18} />
                </button>
              )}
            </div>

            <div className={styles.profileText}>
              {isLoading ? (
                <>
                  <div
                    className={`${styles.skeleton} ${styles.skeletonHeroName}`}
                    aria-hidden="true"
                  />
                  <div
                    className={`${styles.skeleton} ${styles.skeletonHeroRole}`}
                    aria-hidden="true"
                  />
                </>
              ) : (
                <>
                  <h1>{activeProfile.name}</h1>
                  <p className={styles.roleText}>{formatRole(profile.role)}</p>
                </>
              )}
            </div>
          </div>

          <section className={styles.profileSection}>
            <div className={styles.sectionHeading}>
              <h2 className={styles.sectionTitle}>Personal Information</h2>

              {!isEditing && !isLoading && !loadError && (
                <button type="button" className={styles.editInlineBtn} onClick={startEditing}>
                  <span>Edit Profile</span>
                  <Image src="/adminProfile/mdiPencilOutline.svg" alt="" width={20} height={20} />
                </button>
              )}
            </div>

            <div className={styles.detailsGrid}>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Name</span>
                {isLoading ? (
                  <span
                    className={`${styles.skeleton} ${styles.skeletonDetailValue}`}
                    aria-hidden="true"
                  />
                ) : isEditing ? (
                  <input
                    className={styles.input}
                    value={draftProfile.name}
                    onChange={(e) => updateProfileField("name", e.target.value)}
                    autoCapitalize="words"
                  />
                ) : (
                  <span className={styles.detailValue}>{profile.name}</span>
                )}
              </div>

              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Email</span>
                {isLoading ? (
                  <span
                    className={`${styles.skeleton} ${styles.skeletonDetailValue}`}
                    aria-hidden="true"
                  />
                ) : isEditing ? (
                  <input
                    className={styles.input}
                    type="email"
                    value={draftProfile.email}
                    onChange={(e) => updateProfileField("email", e.target.value)}
                    inputMode="email"
                    autoCapitalize="none"
                  />
                ) : (
                  <span className={styles.detailValue}>{profile.email}</span>
                )}
              </div>

              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Phone Number</span>
                {isLoading ? (
                  <span
                    className={`${styles.skeleton} ${styles.skeletonDetailValue}`}
                    aria-hidden="true"
                  />
                ) : isEditing ? (
                  <input
                    className={styles.input}
                    value={draftProfile.phone}
                    onChange={(e) => updateProfileField("phone", e.target.value)}
                    inputMode="numeric"
                  />
                ) : (
                  <span className={styles.detailValue}>{profile.phone}</span>
                )}
              </div>

              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Role</span>
                {isLoading ? (
                  <span
                    className={`${styles.skeleton} ${styles.skeletonDetailValue}`}
                    aria-hidden="true"
                  />
                ) : isEditing ? (
                  <input
                    className={`${styles.input} ${styles.inputReadonly}`}
                    value={formatRole(profile.role)}
                    readOnly
                    tabIndex={-1}
                  />
                ) : (
                  <span className={styles.detailValue}>{formatRole(profile.role)}</span>
                )}
              </div>
            </div>

            <div className={styles.sectionDivider} />

            <div className={styles.passwordRow}>
              <div className={styles.passwordMeta}>
                <span className={styles.detailLabel}>Password</span>
                <button
                  type="button"
                  className={styles.changePasswordLink}
                  onClick={openChangePassword}
                >
                  Change Password?
                </button>
              </div>

              {isEditing ? (
                <div className={styles.passwordInputShell} aria-hidden="true">
                  <span className={styles.passwordDots}>••••••••</span>
                </div>
              ) : (
                <span className={`${styles.detailValue} ${styles.passwordText}`}>••••••••</span>
              )}
            </div>

            {(profileError ?? loadError) && (
              <p className={styles.formError}>{profileError ?? loadError}</p>
            )}

            {isEditing && (
              <div className={styles.profileActions}>
                <button
                  type="button"
                  className={`${styles.saveBtn} ${styles.saveBtnCard}`}
                  onClick={() => void saveProfile()}
                  disabled={isSaving}
                >
                  {isSaving ? "Saving…" : "Save Changes"}
                </button>
              </div>
            )}
          </section>
        </div>
      </section>

      {isPasswordModalOpen && (
        <div
          className={styles.passwordModalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-password-title"
        >
          <div className={styles.passwordModalCard}>
            <div className={styles.passwordModalHeader}>
              <h2 id="change-password-title" className={styles.passwordModalTitle}>
                Change Password
              </h2>
              <button
                type="button"
                className={styles.passwordModalClose}
                onClick={closeChangePassword}
                aria-label="Close change password"
              >
                ×
              </button>
            </div>

            <div className={styles.passwordModalForm}>
              <label className={styles.fieldLabel} htmlFor="current-password">
                Current password
              </label>
              <input
                id="current-password"
                className={`${styles.input} ${styles.passwordInput} ${styles.passwordModalInput}`}
                type={focusedPasswordField === "current" ? "text" : "password"}
                value={passwordForm.current}
                onChange={(e) => updatePasswordField("current", e.target.value)}
                onFocus={() => setFocusedPasswordField("current")}
                onBlur={() =>
                  setFocusedPasswordField((field) => (field === "current" ? null : field))
                }
              />

              <label className={styles.fieldLabel} htmlFor="new-password">
                New password
              </label>
              <input
                id="new-password"
                className={`${styles.input} ${styles.passwordInput} ${styles.passwordModalInput}`}
                type={focusedPasswordField === "next" ? "text" : "password"}
                value={passwordForm.next}
                onChange={(e) => updatePasswordField("next", e.target.value)}
                onFocus={() => setFocusedPasswordField("next")}
                onBlur={() => setFocusedPasswordField((field) => (field === "next" ? null : field))}
              />

              <label className={styles.fieldLabel} htmlFor="confirm-password">
                Confirm new password
              </label>
              <input
                id="confirm-password"
                className={`${styles.input} ${styles.passwordInput} ${styles.passwordModalInput}`}
                type={focusedPasswordField === "confirm" ? "text" : "password"}
                value={passwordForm.confirm}
                onChange={(e) => updatePasswordField("confirm", e.target.value)}
                onFocus={() => setFocusedPasswordField("confirm")}
                onBlur={() =>
                  setFocusedPasswordField((field) => (field === "confirm" ? null : field))
                }
              />

              {passwordToast && (
                <div
                  className={`${styles.toast} ${passwordToast.type === "success" ? styles.toastSuccess : styles.toastError}`}
                  role="status"
                  aria-live="polite"
                >
                  <span className={styles.toastIcon} aria-hidden="true">
                    {passwordToast.type === "success" ? "✓" : "×"}
                  </span>
                  <span className={styles.toastMessage}>{passwordToast.message}</span>
                  <button
                    type="button"
                    className={styles.toastClose}
                    onClick={() => setPasswordToast(null)}
                    aria-label="Close message"
                  >
                    ×
                  </button>
                </div>
              )}

              <div className={styles.passwordModalActions}>
                <button
                  type="button"
                  className={`${styles.saveBtnInline} ${styles.passwordModalSave}`}
                  onClick={() => void savePassword()}
                  disabled={isChangingPassword}
                >
                  {isChangingPassword ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isPasswordSuccessOpen && (
        <div
          className={styles.passwordModalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="password-success-title"
        >
          <div className={`${styles.passwordModalCard} ${styles.passwordSuccessCard}`}>
            <h2 id="password-success-title" className={styles.passwordSuccessTitle}>
              Password Changed
            </h2>
            <p className={styles.passwordSuccessText}>
              You have successfully changed your password!
            </p>
            <div className={styles.passwordSuccessIcon} aria-hidden="true">
              ✓
            </div>
            <div className={styles.passwordSuccessActions}>
              <button
                type="button"
                className={`${styles.saveBtnInline} ${styles.passwordSuccessButton}`}
                onClick={closeChangePassword}
              >
                Back to profile
              </button>
            </div>
          </div>
        </div>
      )}

      {isPhotoModalOpen && (
        <div
          className={styles.passwordModalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-photo-title"
        >
          <div className={`${styles.passwordModalCard} ${styles.photoModalCard}`}>
            <div className={styles.passwordModalHeader}>
              <h2 id="edit-photo-title" className={styles.passwordModalTitle}>
                Edit Photo
              </h2>
              <button
                type="button"
                className={styles.passwordModalClose}
                onClick={closePhotoEditor}
                aria-label="Close edit photo"
              >
                ×
              </button>
            </div>

            <input
              ref={photoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/jpg"
              className={styles.photoHiddenInput}
              onChange={handlePhotoInputChange}
            />

            {!photoDraftSrc ? (
              <>
                <div
                  className={styles.photoUploadDropzone}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={handlePhotoDrop}
                >
                  <p className={styles.photoUploadTitle}>
                    Drop your images here, or{" "}
                    <button
                      type="button"
                      className={styles.photoUploadBrowse}
                      onClick={() => photoInputRef.current?.click()}
                    >
                      browse
                    </button>
                  </p>
                  <p className={styles.photoUploadSubtitle}>Supports JPG, JPEG2000, PNG</p>
                </div>

                <div className={styles.passwordModalActions}>
                  <button
                    type="button"
                    className={`${styles.saveBtnInline} ${styles.passwordModalSave}`}
                    onClick={() => void savePhotoChanges()}
                    disabled
                  >
                    Save Changes
                  </button>
                </div>
              </>
            ) : (
              <>
                <div
                  ref={photoStageRef}
                  className={`${styles.photoEditorStage} ${isDraggingPhoto ? styles.photoEditorStageDragging : ""}`}
                  onMouseDown={beginPhotoDrag}
                >
                  {photoNaturalSize ? (
                    // eslint-disable-next-line next/no-img-element
                    <img
                      ref={photoPreviewRef}
                      src={photoDraftSrc}
                      alt="Profile photo preview"
                      className={styles.photoEditorImage}
                      style={{
                        width: `${getPhotoBounds(photoNaturalSize.width, photoNaturalSize.height, photoZoom, getPhotoStageSize()).width}px`,
                        height: `${getPhotoBounds(photoNaturalSize.width, photoNaturalSize.height, photoZoom, getPhotoStageSize()).height}px`,
                        transform: `translate(${photoPosition.x}px, ${photoPosition.y}px)`,
                      }}
                      draggable={false}
                    />
                  ) : (
                    // eslint-disable-next-line next/no-img-element
                    <img
                      ref={photoPreviewRef}
                      src={photoDraftSrc}
                      alt="Profile photo preview"
                      className={`${styles.photoEditorImage} ${styles.photoEditorImageHidden}`}
                      onLoad={handlePhotoPreviewLoad}
                      draggable={false}
                    />
                  )}
                  <div className={styles.photoEditorOverlay} aria-hidden="true" />
                </div>

                <div className={styles.photoEditorControls}>
                  <div className={styles.photoEditorZoom}>
                    <button
                      type="button"
                      className={styles.photoZoomButton}
                      onClick={() => updatePhotoZoom(photoZoom - 0.1)}
                      aria-label="Zoom out"
                    >
                      −
                    </button>
                    <input
                      type="range"
                      min={minPhotoZoom}
                      max={maxPhotoZoom}
                      step="0.01"
                      value={photoZoom}
                      className={styles.photoZoomSlider}
                      onChange={(event) => updatePhotoZoom(Number(event.target.value))}
                    />
                    <button
                      type="button"
                      className={styles.photoZoomButton}
                      onClick={() => updatePhotoZoom(photoZoom + 0.1)}
                      aria-label="Zoom in"
                    >
                      +
                    </button>
                    <span className={styles.photoZoomValue}>{Math.round(photoZoom * 100)}%</span>
                  </div>

                  <button
                    type="button"
                    className={`${styles.saveBtnInline} ${styles.passwordModalSave}`}
                    onClick={() => void savePhotoChanges()}
                    disabled={isSavingPhoto}
                  >
                    {isSavingPhoto ? "Saving…" : "Save Changes"}
                  </button>
                </div>

                {photoError && <p className={styles.formError}>{photoError}</p>}
              </>
            )}
          </div>
        </div>
      )}

      {isPhotoSuccessOpen && (
        <div
          className={styles.passwordModalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="photo-success-title"
        >
          <div className={`${styles.passwordModalCard} ${styles.passwordSuccessCard}`}>
            <h2 id="photo-success-title" className={styles.passwordSuccessTitle}>
              Profile Photo Changed
            </h2>
            <p className={styles.passwordSuccessText}>
              You have successfully changed your profile photo.
            </p>
            <div className={styles.passwordSuccessIcon} aria-hidden="true">
              ✓
            </div>
            <div className={styles.passwordSuccessActions}>
              <button
                type="button"
                className={`${styles.saveBtnInline} ${styles.passwordSuccessButton}`}
                onClick={() => setIsPhotoSuccessOpen(false)}
              >
                Back to profile
              </button>
            </div>
          </div>
        </div>
      )}

      {showSignOutConfirm && (
        <div
          className={styles.modalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sign-out-title"
        >
          <div className={styles.modalCard}>
            <h2 id="sign-out-title" className={styles.modalTitle}>
              Sign Out?
            </h2>
            <p className={styles.modalText}>
              You have unsaved profile changes. Save changes before signing out, or sign out now and
              lose them.
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.modalSecondary}
                onClick={() => setShowSignOutConfirm(false)}
              >
                Stay Here
              </button>
              <button
                type="button"
                className={styles.modalPrimary}
                onClick={() => {
                  setShowSignOutConfirm(false);
                  void handleSignOut();
                }}
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
