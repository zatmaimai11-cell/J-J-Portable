import React from 'react';
import { CalendarClock, CheckCircle2, Moon, Smartphone, Sun } from 'lucide-react';
import type { ThemeMode } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  onSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
}

export const LandingAuthView: React.FC<Props> = ({
  onSignIn,
  signingIn,
  authError,
  theme,
  onChangeTheme,
}) => {
  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  return (
    <div className="min-h-dvh bg-[#F6F7F8] dark:bg-[#0B0F14] flex flex-col">
      {/* Minimal 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 w-full border-b border-[#E4E7EC] dark:border-[#242E3A] bg-white/95 dark:bg-[#131920]/95 backdrop-blur-md pt-safe">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-6">
          <div className="inline-flex items-center gap-2 sm:gap-2.5 whitespace-nowrap min-w-0 flex-1">
            <img
              src="/icon.svg"
              alt="Lendlog logo"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg object-contain shrink-0"
            />
            <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#111827] dark:text-[#F3F4F6] truncate">
              Lendlog
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onChangeTheme(isDark ? 'light' : 'dark')}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-xl border border-[#E4E7EC] dark:border-[#242E3A] bg-white dark:bg-[#1A222D] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <div className="hidden sm:flex">
              <PWAInstallButton compact />
            </div>
            <button
              onClick={onSignIn}
              disabled={signingIn}
              className="min-h-[38px] sm:min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {signingIn ? 'Signing in...' : 'Sign in'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Hero */}
      <main className="flex-1 flex items-center">
        <div className="max-w-6xl mx-auto w-full px-5 sm:px-8 py-10 sm:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            {/* Left copy column */}
            <div className="lg:col-span-5 flex flex-col justify-center">
              <p className="text-sm font-medium text-[#134E4A] dark:text-[#2DD4BF]">
                Shared inventory and return tracking
              </p>
              <h1
                className="mt-3 font-display font-bold tracking-tight text-[#111827] dark:text-[#F3F4F6] leading-[1.08]"
                style={{ fontSize: 'clamp(2.2rem, 4vw, 3.35rem)', textWrap: 'balance' }}
              >
                Know what is out, who has it, and when it returns.
              </h1>
              <p className="mt-5 text-base text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed max-w-md">
                Log item bookings and loans in seconds, track available stock automatically, and send timely return reminders from any phone or desktop.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center justify-center gap-3 min-h-[48px] px-6 py-3 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.8 12.23c0-.71-.06-1.4-.18-2.05H12v3.88h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.47Z"
                    />
                    <path
                      fill="currentColor"
                      d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.97-3.46.97-2.66 0-4.91-1.8-5.72-4.22H2.87v2.64A10 10 0 0 0 12 22Z"
                    />
                    <path
                      fill="currentColor"
                      d="M6.28 13.72a6 6 0 0 1 0-3.44V7.64H2.87a10 10 0 0 0 0 8.72l3.41-2.64Z"
                    />
                    <path
                      fill="currentColor"
                      d="M12 6.06c1.5 0 2.85.52 3.91 1.53l2.93-2.93A9.97 9.97 0 0 0 12 2a10 10 0 0 0-9.13 5.64l3.41 2.64c.81-2.42 3.06-4.22 5.72-4.22Z"
                    />
                  </svg>
                  {signingIn ? 'Connecting...' : 'Continue with Google'}
                </button>
                <div className="sm:hidden flex">
                  <PWAInstallButton />
                </div>
              </div>

              {authError && (
                <p className="mt-4 text-sm text-[#B91C1C] dark:text-[#F87171]" role="alert">
                  {authError}
                </p>
              )}

              <p className="mt-4 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                Sign in with the same account on multiple phones or share an 8-character invite code with your team.
              </p>
            </div>

            {/* Right visual column */}
            <div className="lg:col-span-7 flex">
              <div className="w-full rounded-2xl overflow-hidden border border-[#E4E7EC] dark:border-[#242E3A] bg-[#E8ECEB] dark:bg-[#131920] min-h-[260px] sm:min-h-[380px] lg:min-h-[440px]">
                <img
                  src="/src/assets/images/hero_gear_studio_1798527671385.jpg"
                  alt="Neatly organized camera kit, cordless drill, camping lantern, and projector on studio shelves"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Full-width 3-column calm feature strip */}
          <div className="mt-12 pt-8 border-t border-[#E4E7EC] dark:border-[#242E3A] grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              <CheckCircle2 className="w-5 h-5 text-[#134E4A] dark:text-[#2DD4BF]" />
              <h2 className="mt-3 text-base font-semibold text-[#111827] dark:text-[#F3F4F6]">Live stock counts</h2>
              <p className="mt-1.5 text-sm text-[#525866] dark:text-[#9CA3AF] leading-relaxed">
                Available quantities update automatically whenever an item is booked, lent out, or returned.
              </p>
            </div>
            <div>
              <CalendarClock className="w-5 h-5 text-[#134E4A] dark:text-[#2DD4BF]" />
              <h2 className="mt-3 text-base font-semibold text-[#111827] dark:text-[#F3F4F6]">Return reminders</h2>
              <p className="mt-1.5 text-sm text-[#525866] dark:text-[#9CA3AF] leading-relaxed">
                Spot overdue and due-today loans immediately, export calendar alerts, or send a quick SMS or email nudge.
              </p>
            </div>
            <div>
              <Smartphone className="w-5 h-5 text-[#134E4A] dark:text-[#2DD4BF]" />
              <h2 className="mt-3 text-base font-semibold text-[#111827] dark:text-[#F3F4F6]">Synced across phones</h2>
              <p className="mt-1.5 text-sm text-[#525866] dark:text-[#9CA3AF] leading-relaxed">
                Install Lendlog to your home screen on iOS and Android. Every update syncs in real time across devices.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#E4E7EC] dark:border-[#242E3A] py-5 px-5 text-center">
        <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
          Created and designed by{' '}
          <span className="font-medium text-[#374151] dark:text-[#E2E8F0]">Taso Tawmbing</span>
        </p>
      </footer>
    </div>
  );
};
