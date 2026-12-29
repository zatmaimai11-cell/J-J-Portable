import React, { useState } from 'react';
import { Download, MoreVertical, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface Props {
  compact?: boolean;
  appName?: string;
}

export const PWAInstallButton: React.FC<Props> = ({ compact = false, appName = 'Lendlog' }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState<'ios' | 'android' | null>(null);

  if (isInstalled) return null;

  const btnClass = `inline-flex items-center justify-center gap-2 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
    compact ? 'min-h-[40px] px-3 text-xs font-medium' : 'min-h-[42px] px-4 text-sm font-medium'
  }`;

  if (isInstallable) {
    return (
      <button onClick={() => void install()} className={btnClass}>
        <Download className="w-4 h-4 text-[#134E4A] dark:text-[#2DD4BF]" />
        Install App
      </button>
    );
  }

  if (isIOS || isAndroid) {
    const mode = isIOS ? 'ios' : 'android';
    return (
      <>
        <button onClick={() => setShowGuide(mode)} className={btnClass}>
          {mode === 'ios' ? (
            <Share className="w-4 h-4 text-[#134E4A] dark:text-[#2DD4BF]" />
          ) : (
            <MoreVertical className="w-4 h-4 text-[#134E4A] dark:text-[#2DD4BF]" />
          )}
          {mode === 'ios' ? 'Install on iOS' : 'Install on Android'}
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
            <div className="w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131920] p-6 pb-safe border border-[#E4E7EC] dark:border-[#242E3A]">
              <div className="flex items-start justify-between gap-4">
                <h3 className="text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">
                  {showGuide === 'ios' ? 'Install on iPhone or iPad' : 'Install on Android'}
                </h3>
                <button
                  onClick={() => setShowGuide(null)}
                  aria-label="Close"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#525866] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1E2733] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {showGuide === 'ios' ? (
                <ol className="mt-4 space-y-3 text-sm text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                  <li>1. Open this page in <strong>Safari</strong> and tap the <strong>Share</strong> icon.</li>
                  <li>2. Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  <li>3. Launch <strong>{appName}</strong> from your home screen for full-screen access and offline sync.</li>
                </ol>
              ) : (
                <ol className="mt-4 space-y-3 text-sm text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                  <li>1. Tap the <strong>⋮ Menu</strong> icon in the top-right corner of Chrome.</li>
                  <li>2. Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                  <li>3. Launch <strong>{appName}</strong> from your home screen for full-screen access and offline sync.</li>
                </ol>
              )}
              <button
                onClick={() => setShowGuide(null)}
                className="mt-6 w-full min-h-[44px] rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

