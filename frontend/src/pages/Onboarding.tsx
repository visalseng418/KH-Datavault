import { useState, useEffect, useRef } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Database, Check, X, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/auth.store';
import { usersApi } from '@/api/users';

type UsernameStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

const USERNAME_REGEX = /^[a-z0-9_-]+$/;

function generateUsername(displayName: string): string {
  return displayName
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 30);
}

export default function Onboarding() {
  const { user, isInitialized, setUser } = useAuthStore();
  const navigate = useNavigate();

  useEffect(() => { document.title = 'Complete Your Profile | KH DataHub'; }, []);

  const [step, setStep] = useState<1 | 2>(1);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [isEditingUsername, setIsEditingUsername] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>('idle');
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [emailOptIn, setEmailOptIn] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const usernameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user?.name && !displayName) {
      const name = user.name;
      setDisplayName(name);
      setUsername(generateUsername(name));
    }
  }, [user?.name]);

  // Debounced username availability check
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!username) {
      setUsernameStatus('idle');
      setUsernameError(null);
      return;
    }

    if (username.length < 3) {
      setUsernameStatus('invalid');
      setUsernameError('Must be at least 3 characters');
      return;
    }
    if (username.length > 30) {
      setUsernameStatus('invalid');
      setUsernameError('Must be at most 30 characters');
      return;
    }
    if (!USERNAME_REGEX.test(username)) {
      setUsernameStatus('invalid');
      setUsernameError('Only lowercase letters, numbers, hyphens and underscores');
      return;
    }

    setUsernameStatus('checking');
    setUsernameError(null);

    debounceRef.current = setTimeout(async () => {
      try {
        const { available } = await usersApi.checkUsername(username);
        setUsernameStatus(available ? 'available' : 'taken');
        setUsernameError(available ? null : 'This username is already taken');
      } catch {
        setUsernameStatus('idle');
      }
    }, 500);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [username]);

  if (!isInitialized) {
    return <div className="min-h-screen bg-[#f0f2f9]" />;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.username && user.hasAgreedToTerms) return <Navigate to="/" replace />;

  const handleDisplayNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setDisplayName(val);
    if (!isEditingUsername) {
      setUsername(generateUsername(val));
    }
  };

  const handleUsernameEdit = () => {
    setIsEditingUsername(true);
    setTimeout(() => usernameInputRef.current?.focus(), 0);
  };

  const handleStep1Submit = async () => {
    if (!displayName.trim()) {
      toast.error('Please enter your display name');
      return;
    }
    if (usernameStatus === 'checking') {
      toast.error('Please wait while we check username availability');
      return;
    }
    if (usernameStatus !== 'available') {
      toast.error('Please choose a valid, available username');
      return;
    }

    setIsSubmitting(true);
    try {
      const updated = await usersApi.updateMe({ name: displayName.trim(), username });
      setUser(updated);
      setStep(2);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      toast.error(msg ?? 'Failed to save profile');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStep2Submit = async () => {
    setIsSubmitting(true);
    try {
      await usersApi.updateMe({ hasAgreedToTerms: true });
      navigate('/settings');
    } catch {
      toast.error('Failed to save preferences');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f0f2f9] flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-[420px]">
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm">
          {step === 1 ? (
            <div className="px-8 py-8">
              {/* Logo */}
              <div className="flex items-center justify-center gap-2 mb-6">
                <Database className="size-6 text-gray-900" />
                <span className="text-lg font-semibold text-gray-900">KH DataHub</span>
              </div>

              <h1 className="text-xl font-bold text-gray-900 mb-6">Complete registration</h1>

              {/* Display name */}
              <div className="mb-4">
                <label className="block text-xs uppercase tracking-wider text-gray-400 font-medium mb-1.5">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={handleDisplayNameChange}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
                  placeholder="Your name"
                />
              </div>

              {/* Profile URL / username */}
              <div className="mb-6">
                <div className="flex items-center flex-wrap gap-x-1 gap-y-0.5 text-sm">
                  <span className="text-gray-400">Your profile URL</span>
                  <span className="text-gray-300">·</span>
                  <span className="text-gray-400 text-xs">khdatahub.com/profile/</span>
                  {isEditingUsername ? (
                    <input
                      ref={usernameInputRef}
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase())}
                      onBlur={() => setIsEditingUsername(false)}
                      className="inline-block w-28 text-sm font-medium text-gray-900 border-b border-gray-400 focus:outline-none focus:border-gray-900 bg-transparent"
                    />
                  ) : (
                    <span className="font-medium text-gray-900">{username || '—'}</span>
                  )}
                  {!isEditingUsername && (
                    <button
                      onClick={handleUsernameEdit}
                      className="text-gray-400 hover:text-gray-600 text-xs underline"
                    >
                      Edit
                    </button>
                  )}
                  {usernameStatus === 'checking' && (
                    <Loader2 className="size-3 animate-spin text-gray-400" />
                  )}
                  {usernameStatus === 'available' && (
                    <Check className="size-3 text-green-500" />
                  )}
                  {(usernameStatus === 'taken' || usernameStatus === 'invalid') && (
                    <X className="size-3 text-red-500" />
                  )}
                </div>
                {usernameError && (
                  <p className="text-xs text-red-500 mt-1">{usernameError}</p>
                )}
              </div>

              {/* Email opt-in */}
              <label className="flex items-start gap-2.5 mb-8 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailOptIn}
                  onChange={(e) => setEmailOptIn(e.target.checked)}
                  className="mt-0.5 size-4 rounded accent-gray-900 flex-shrink-0"
                />
                <span className="text-xs text-gray-500 leading-relaxed">
                  Email me KH DataHub news and updates. You can opt out at any time.
                </span>
              </label>

              {/* Buttons */}
              <div className="flex items-center justify-between">
                <button
                  onClick={() => navigate('/datasets')}
                  className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleStep1Submit}
                  disabled={isSubmitting || usernameStatus !== 'available'}
                  className="px-6 py-2 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {isSubmitting ? 'Saving…' : 'Next'}
                </button>
              </div>
            </div>
          ) : (
            <div className="px-8 py-8">
              <h1 className="text-xl font-bold text-gray-900 mb-4">Privacy and Terms</h1>

              {/* Scrollable terms */}
              <div className="h-64 overflow-y-auto border border-gray-200 rounded-lg p-4 mb-8 text-xs text-gray-600 space-y-3">
                <p className="font-semibold text-gray-800">Privacy Policy</p>
                <p>
                  KH DataHub (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;) is committed to
                  protecting your privacy. This Privacy Policy explains how we collect, use, and
                  share information about you when you use our services.
                </p>
                <p>
                  <strong>Information We Collect:</strong> We collect information you provide
                  directly to us, such as when you create an account, upload datasets, or contact
                  us. We also collect information about how you use our services, including which
                  datasets you view and download.
                </p>
                <p>
                  <strong>How We Use Your Information:</strong> We use the information we collect
                  to provide, maintain, and improve our services, to communicate with you, and to
                  comply with legal obligations. We do not sell your personal information.
                </p>
                <p>
                  <strong>Information Sharing:</strong> We do not share your personal information
                  with third parties except as described in this policy or as required by law.
                </p>
                <p>
                  <strong>Data Retention:</strong> We retain your information for as long as your
                  account is active or as needed to provide you services.
                </p>
                <p className="font-semibold text-gray-800 pt-2">Terms of Service</p>
                <p>
                  By using KH DataHub, you agree to these Terms of Service. Please read them
                  carefully.
                </p>
                <p>
                  <strong>Acceptable Use:</strong> You may use KH DataHub only for lawful
                  purposes. You agree not to upload datasets that infringe intellectual property
                  rights, contain harmful content, or violate any applicable laws.
                </p>
                <p>
                  <strong>Dataset Ownership:</strong> By uploading a dataset, you confirm that
                  you have the right to share it and grant KH DataHub a license to host and
                  display it. You retain ownership of your content.
                </p>
                <p>
                  <strong>Account Termination:</strong> We reserve the right to suspend or
                  terminate accounts that violate these Terms of Service.
                </p>
                <p>
                  <strong>Disclaimers:</strong> KH DataHub is provided &quot;as is&quot; without
                  warranty of any kind. We are not responsible for the accuracy or completeness
                  of datasets uploaded by users.
                </p>
                <p>
                  These terms are governed by the laws of Cambodia. For questions, please contact
                  our support team.
                </p>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setStep(1)}
                  className="text-sm text-gray-500 hover:text-gray-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleStep2Submit}
                  disabled={isSubmitting}
                  className="px-6 py-2 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {isSubmitting ? 'Saving…' : 'I Agree'}
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-sm text-gray-400">
          Need help?{' '}
          <a href="#" className="hover:text-gray-600 transition-colors">
            Contact Support
          </a>
        </p>
      </div>
    </div>
  );
}
