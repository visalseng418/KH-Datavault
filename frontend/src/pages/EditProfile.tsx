import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { UserAvatar } from '@/components/UserAvatar';
import { usersApi } from '@/api/users';
import { useAuthStore } from '@/store/auth.store';
import defaultAvatar from '@/assets/user/default_avatar.webp';

export default function EditProfile() {
  const { user, setUser } = useAuthStore();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setBio(user.bio ?? '');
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
    e.target.value = '';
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
      setError('Failed to save changes. Please try again.');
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
      navigate('/');
      toast.success('Your account has been deleted.');
    } catch {
      setDeleteError('Something went wrong. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const displayAvatar = avatarPreview ?? user?.avatarUrl ?? defaultAvatar;

  if (!user) return null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="mb-8 text-xl font-semibold text-foreground">Edit Profile</h1>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Avatar */}
        <div>
          <p className="mb-3 text-sm font-medium text-foreground">Avatar</p>
          <div className="flex items-center gap-5">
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
              <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                <Camera className="size-5 text-white" />
              </div>
            </button>

            <div className="text-sm text-muted-foreground">
              <p>Click the avatar to upload a new image.</p>
              <p className="mt-0.5 text-xs">JPG, PNG, WEBP or GIF · Max 5 MB</p>
              {avatarFile && (
                <p className="mt-1.5 text-xs font-medium text-foreground">
                  {avatarFile.name} ready to save
                </p>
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

        <Separator />

        {/* Name */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Name
          </label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            maxLength={255}
            className="max-w-sm"
          />
        </div>

        {/* Bio */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Bio
          </label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Tell us about yourself"
            maxLength={500}
            rows={4}
            className="flex w-full max-w-sm resize-none rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
          <p className="mt-1 text-xs text-muted-foreground">{bio.length} / 500</p>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={isSaving}>
            {isSaving ? 'Saving…' : 'Save changes'}
          </Button>
          {saveSuccess && (
            <span className="text-sm text-green-600">Changes saved!</span>
          )}
        </div>
      </form>

      <Separator className="my-8" />

      {/* Account info — read-only */}
      <div>
        <p className="mb-3 text-sm font-medium text-foreground">Account</p>
        <div className="space-y-2 text-sm text-muted-foreground">
          <div className="flex gap-2">
            <span className="w-16 shrink-0 text-xs font-medium uppercase tracking-wide">Email</span>
            <span>{user.email}</span>
          </div>
          <div className="flex gap-2">
            <span className="w-16 shrink-0 text-xs font-medium uppercase tracking-wide">Joined</span>
            <span>
              {new Date(user.createdAt).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </span>
          </div>
        </div>
      </div>

      <Separator className="my-8" />

      {/* Danger zone */}
      <div className="rounded-lg border border-destructive/30 p-5">
        <p className="mb-1 text-sm font-medium text-destructive">Danger zone</p>
        <p className="mb-4 text-sm text-muted-foreground">
          Permanently delete your account and all associated data.
        </p>
        <Button
          variant="destructive"
          size="sm"
          onClick={() => {
            setDeleteError(null);
            setDeleteConfirmText('');
            setShowDeleteModal(true);
          }}
        >
          Delete account
        </Button>
      </div>

      {/* Delete confirmation modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg border border-border bg-background p-6 shadow-xl">
            <h2 className="text-base font-semibold text-foreground">Delete your account?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              This will permanently delete your profile, all your uploaded datasets, and all
              associated files. This action cannot be undone.
            </p>
            <div className="mt-4">
              <label className="mb-1.5 block text-sm text-foreground">
                Type <span className="font-mono font-semibold">CONFIRM</span> to continue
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
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowDeleteModal(false)}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleDeleteAccount}
                disabled={isDeleting || deleteConfirmText !== 'CONFIRM'}
              >
                {isDeleting ? 'Deleting…' : 'Delete my account'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
