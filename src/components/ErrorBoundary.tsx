import React, { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let friendly = 'An unexpected error occurred while loading Campus Striker.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed && parsed.error) {
        if (parsed.error.toLowerCase().includes('permission')) {
          friendly =
            'Your account does not have permission for this action. Please verify your sign-in portal and try again.';
        } else {
          friendly = parsed.error;
        }
      }
    } catch {
      if (error.message) {
        friendly = error.message;
      }
    }
    return { hasError: true, message: friendly };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Campus Striker ErrorBoundary caught:', error, errorInfo);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F8F6] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E3E7E4] rounded-2xl p-8 text-center">
            <h1 className="font-display text-3xl font-bold text-[#111C18] tracking-tight">
              Something went off pitch
            </h1>
            <p className="mt-3 text-sm text-[#52605A] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#0E5A3B] rounded-lg hover:bg-[#0A462D] transition-colors whitespace-nowrap"
            >
              Reload Campus Striker
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
