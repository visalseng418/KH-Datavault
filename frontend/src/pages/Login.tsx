import { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { Database } from 'lucide-react';
import { useAuthStore } from '@/store/auth.store';

type Tab = 'signin' | 'register';

export default function Login() {
  const [tab, setTab] = useState<Tab>('signin');
  const { user, isInitialized } = useAuthStore();

  useEffect(() => {
    document.title = `${tab === 'signin' ? 'Sign In' : 'Register'} | KH DataHub`;
  }, [tab]);

  if (!isInitialized) {
    return <div className="min-h-screen bg-[#faf8ff]" />;
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleGoogleAuth = () => {
    window.location.href = `/api/auth/google?intent=${tab}`;
  };

  return (
    <div className="min-h-screen bg-[#faf8ff] flex flex-col items-center justify-center p-4 md:p-8 font-[Inter,sans-serif]">
      <div className="w-full max-w-[420px]">
        <div
          className="bg-white rounded-[16px] border border-[#c2c6d6] overflow-hidden relative"
          style={{ boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05), 0 2px 4px -2px rgb(0 0 0 / 0.05)' }}
        >
          {/*
            Gradient blob — three solid circles with blur-2xl + mix-blend-multiply.
            Positioned -bottom-16 -right-16 so it lives OUTSIDE the card boundary.
            The card's overflow-hidden clips it at the card edge.
            z-0 keeps it behind the z-10 content.
          */}
          <div
            className="absolute -bottom-16 -right-16 w-48 h-48 opacity-70 blur-2xl mix-blend-multiply pointer-events-none"
            style={{ zIndex: 0 }}
          >
            <div className="absolute top-0 left-0 w-32 h-32 bg-[#2170e4] rounded-full -translate-x-4 -translate-y-4" />
            <div className="absolute top-0 left-0 w-32 h-32 bg-[#6bff8f] rounded-full translate-x-8 -translate-y-2" />
            <div className="absolute top-0 left-0 w-32 h-32 bg-[#936f00] rounded-full translate-x-4 translate-y-8" />
          </div>

          {/* ── Main content ─────────────────────────────────────── */}
          <div className="p-6 md:p-8 relative z-10 flex flex-col items-center">

            {/* Logo */}
            <div className="flex items-center justify-center gap-2.5 mb-8">
              <Database className="size-[22px] text-[#131b2e]" strokeWidth={1.8} />
              <span className="text-base font-semibold tracking-tight text-[#131b2e]">
                KH DataHub
              </span>
            </div>

            {/* Heading */}
            <h1
              className="text-[32px] font-semibold text-[#131b2e] text-center mb-2 w-full"
              style={{ lineHeight: '40px', letterSpacing: '-0.01em' }}
            >
              {tab === 'signin' ? 'Welcome back' : 'Create your account'}
            </h1>

            {/* Subtitle — max-w-[300px] forces 2-line wrap */}
            <p className="text-base text-[#424754] text-center mb-8 w-full max-w-[300px] leading-snug">
              {tab === 'signin'
                ? "Sign in to access and share Cambodia's open datasets"
                : "Join KH DataHub and share datasets with Cambodia's tech community"}
            </p>

            {/* Tabs */}
            <div className="flex w-full border-b border-[#c2c6d6] mb-8 relative">
              <button
                onClick={() => setTab('signin')}
                className={`flex-1 py-3 text-sm tracking-[0.01em] transition-colors focus:outline-none ${
                  tab === 'signin'
                    ? 'font-bold text-[#131b2e] border-b-2 border-[#131b2e] -mb-px relative z-10'
                    : 'font-medium text-[#424754] hover:text-[#0058be]'
                }`}
              >
                Sign In
              </button>
              <button
                onClick={() => setTab('register')}
                className={`flex-1 py-3 text-sm tracking-[0.01em] transition-colors focus:outline-none ${
                  tab === 'register'
                    ? 'font-bold text-[#131b2e] border-b-2 border-[#131b2e] -mb-px relative z-10'
                    : 'font-medium text-[#424754] hover:text-[#0058be]'
                }`}
              >
                Register
              </button>
            </div>

            {/* Google button */}
            <button
              onClick={handleGoogleAuth}
              className="w-full h-12 bg-white border border-[#c2c6d6] rounded-full flex items-center justify-center gap-3 hover:border-[#727785] hover:bg-[#f2f3ff] transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#0058be] focus:ring-offset-2 mb-6"
            >
              <GoogleIcon />
              <span className="text-sm font-medium tracking-[0.01em] text-[#131b2e]">
                Continue with Google
              </span>
            </button>

            {/* Legal / info text */}
            {tab === 'signin' ? (
              <p className="text-sm text-[#424754] italic text-center leading-relaxed">
                By continuing, you agree to our{' '}
                <a href="#" className="underline text-[#131b2e] hover:text-[#0058be]">
                  Terms of Service
                </a>{' '}
                and{' '}
                <a href="#" className="underline text-[#131b2e] hover:text-[#0058be]">
                  Privacy Policy
                </a>
              </p>
            ) : (
              <p className="text-sm text-[#424754] italic text-center leading-relaxed">
                New to KH DataHub? Signing in with Google will automatically create your account.
              </p>
            )}
          </div>

          {/* ── Footer ───────────────────────────────────────────── */}
          <div className="border-t border-[#c2c6d6] p-4 bg-white text-center relative z-10">
            <p className="text-base text-[#424754]">
              {tab === 'signin' ? (
                <>
                  Don&apos;t have an account?{' '}
                  <button
                    onClick={() => setTab('register')}
                    className="text-[#131b2e] font-bold underline hover:text-[#0058be] transition-colors"
                  >
                    Sign up
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    onClick={() => setTab('signin')}
                    className="text-[#131b2e] font-bold underline hover:text-[#0058be] transition-colors"
                  >
                    Sign in
                  </button>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Below card */}
        <div className="mt-8 text-center">
          <a
            href="#"
            className="text-sm font-medium tracking-[0.01em] text-[#424754] hover:text-[#0058be] transition-colors"
          >
            Need help? Contact Support
          </a>
        </div>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}
