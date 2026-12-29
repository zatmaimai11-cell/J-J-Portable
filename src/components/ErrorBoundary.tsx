import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = 'Something went wrong while syncing your data.';
    if (error.message.includes('Quota exceeded')) {
      readable = 'Daily database quota exceeded. It resets at midnight Pacific time.';
    } else if (error.message.includes('Missing or insufficient permissions')) {
      readable = 'You do not have permission to access this workspace or item.';
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#F6F7F8] dark:bg-[#0B0F14] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] rounded-2xl p-6 text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">Unable to load Lendlog</h2>
            <p className="mt-2 text-sm text-[#525866] dark:text-[#9CA3AF] leading-relaxed">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#134E4A] dark:bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
