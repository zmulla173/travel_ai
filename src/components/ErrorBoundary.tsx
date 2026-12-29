import React from 'react';
import { reportClientError } from '../lib/errorMonitor';
import { getFriendlyFirestoreMessage } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: getFriendlyFirestoreMessage(error),
    };
  }

  override componentDidCatch(error: Error): void {
    console.error('Unhandled application error:', error);
    reportClientError(error, 'ErrorBoundary');
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FCFCFA] dark:bg-[#141416] text-[#18181B] dark:text-[#F4F4F5] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-[#1C1C20] border border-[#18181B]/10 dark:border-white/10 rounded-2xl p-8 space-y-4">
            <h1 className="font-semibold text-2xl tracking-tight">Something went wrong</h1>
            <p className="text-sm text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#141416] font-medium text-sm rounded-lg hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E]"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
