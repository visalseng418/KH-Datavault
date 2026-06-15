import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Camera, Lock } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { usersApi } from "@/api/users";
import { useAuthStore } from "@/store/auth.store";
import defaultAvatar from "@/assets/user/default_avatar.webp";

export default function EditProfile() {
  const { user, setUser } = useAuthStore();
  const navigate = useNavigate();

  useEffect(() => {
    document.title = "Edit Profile | KH DataHub";
  }, []);

  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setBio(user.bio ?? "");
    }
  }, [user]);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    e.target.value = "";
  };

  const handleRemoveAvatar = () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(null);
    setAvatarPreview(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setIsSaving(true);
    setError(null);
    try {
      if (avatarFile) {
        const avatarResult = await usersApi.uploadAvatar(avatarFile);
        setUser(avatarResult);
        if (avatarPreview) URL.revokeObjectURL(avatarPreview);
        setAvatarFile(null);
        setAvatarPreview(null);
      }
      const textResult = await usersApi.updateMe({
        name: name.trim() || undefined,
        bio: bio.trim() || null,
      });
      setUser(textResult);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch {
      setError("Failed to save changes. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await usersApi.deleteMe();
      setUser(null);
      setShowDeleteModal(false);
      navigate("/");
      toast.success("Your account has been deleted.");
    } catch {
      setDeleteError("Something went wrong. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  const displayAvatar = avatarPreview ?? user?.avatarUrl ?? defaultAvatar;
  const hasCustomAvatar = Boolean(avatarPreview);

  if (!user) return null;

  const usernameSlug = user.username ?? user.id;

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {/* Page header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Edit Profile</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Manage your public profile and account settings
          </p>
        </div>

        <div className="space-y-8">
          {/* Section 1 — Profile photo */}
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-6">
            <div className="flex items-start gap-5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="group relative size-20 shrink-0 overflow-hidden rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <img
                  src={displayAvatar}
                  alt={user.name}
                  className="size-full object-cover"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition-opacity group-hover:opacity-100">
                  <Camera className="size-5 text-gray-200" />
                </div>
              </button>
              <div>
                <p className="font-semibold text-foreground">Profile photo</p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Click to upload a new profile image
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  JPG, PNG, WEBP or GIF · Max 5MB
                </p>
                {hasCustomAvatar && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    className="mt-2 text-sm text-red-500 hover:text-red-600"
                  >
                    Remove
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>
          </div>

          {/* Section 2 — Profile details */}
          <form onSubmit={handleSave}>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-6">
              {/* Display Name */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">
                  Display Name
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  maxLength={255}
                  className="w-full"
                />
                <p className="mt-1.5 text-xs text-muted-foreground">
                  This is how your name appears across KH DataHub
                </p>
              </div>

              <div className="my-6 border-t border-[#e2e8f0]" />

              {/* Username */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">
                  Username
                </label>
                <div className="flex items-center gap-2">
                  <div className="flex flex-1 items-center overflow-hidden rounded-md border border-input bg-background text-sm">
                    <span className="shrink-0 select-none border-r border-input px-3 py-2 text-muted-foreground">
                      khdatahub.com/profile/
                    </span>
                    <input
                      value={usernameSlug}
                      readOnly
                      disabled
                      className="min-w-0 flex-1 bg-transparent py-2 pl-3 pr-3 text-foreground focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </div>
                  <button
                    type="button"
                    disabled
                    title="Changing your username also changes your profile URL"
                    className="flex size-9 shrink-0 items-center justify-center rounded-md border border-input bg-background text-muted-foreground disabled:cursor-not-allowed"
                  >
                    <Lock className="size-4" />
                  </button>
                </div>
              </div>

              <div className="my-6 border-t border-[#e2e8f0]" />

              {/* Bio */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-foreground">
                  Bio
                </label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell people about yourself..."
                  maxLength={500}
                  className="flex w-full resize-none overflow-hidden rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  style={{ minHeight: "100px" }}
                  onInput={(e) => {
                    const t = e.currentTarget;
                    t.style.height = "auto";
                    t.style.height = `${t.scrollHeight}px`;
                  }}
                />
                <div className="mt-1.5 flex justify-end">
                  <span className="text-xs text-muted-foreground">
                    {bio.length} / 500
                  </span>
                </div>
              </div>

              {/* Error + Save button row */}
              <div className="mt-6 flex items-center justify-end gap-4">
                {error && <p className="text-sm text-destructive">{error}</p>}
                {saveSuccess && (
                  <span className="text-sm text-green-600">Changes saved!</span>
                )}
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex items-center gap-2 rounded-full bg-foreground px-6 py-2 text-sm font-semibold text-background transition-colors hover:bg-foreground/85 disabled:opacity-70"
                >
                  {isSaving ? (
                    <>
                      <svg
                        className="size-4 animate-spin"
                        viewBox="0 0 24 24"
                        fill="none"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                        />
                      </svg>
                      Saving...
                    </>
                  ) : (
                    "Save changes"
                  )}
                </button>
              </div>
            </div>
          </form>

          {/* Section 3 — Account info */}
          <div className="rounded-xl border border-[#e2e8f0] bg-white p-6">
            <h2 className="mb-4 text-lg font-semibold text-foreground">
              Account
            </h2>
            <div className="flex items-center justify-between py-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                EMAIL
              </span>
              <span className="text-sm text-foreground">{user.email}</span>
            </div>
            <div className="border-t border-[#e2e8f0]" />
            <div className="flex items-center justify-between py-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                JOINED
              </span>
              <span className="text-sm text-foreground">
                {new Date(user.createdAt).toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "long",
                })}
              </span>
            </div>
          </div>

          {/* Section 4 — Danger zone */}
          <div className="rounded-xl border border-[#fee2e2] bg-[#fef2f2] p-6">
            <h2 className="mb-2 text-lg font-bold text-red-600">Danger zone</h2>
            <p className="mb-6 text-sm text-red-500/80">
              Permanently delete your account and all associated data. This
              action cannot be undone.
            </p>
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteConfirmText("");
                setShowDeleteModal(true);
              }}
              className="rounded-full border border-red-400 px-5 py-2 text-sm font-semibold text-red-600 transition-colors hover:bg-red-600 hover:text-white"
            >
              Delete Account
            </button>
          </div>
        </div>
      </div>

      {/* Delete confirmation modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg border border-border bg-background p-6 shadow-xl">
            <h2 className="text-base font-semibold text-foreground">
              Delete your account?
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              This will permanently delete your profile, all your uploaded
              datasets, and all associated files. This action cannot be undone.
            </p>
            <div className="mt-4">
              <label className="mb-1.5 block text-sm text-foreground">
                Type <span className="font-mono font-semibold">CONFIRM</span> to
                continue
              </label>
              <Input
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="CONFIRM"
                disabled={isDeleting}
                autoComplete="off"
              />
            </div>
            {deleteError && (
              <p className="mt-3 text-sm text-destructive">{deleteError}</p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={isDeleting}
                className="rounded-full border border-input px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={isDeleting || deleteConfirmText !== "CONFIRM"}
                className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
              >
                {isDeleting ? "Deleting…" : "Delete my account"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
