import React from 'react';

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
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#050B14] text-slate-100 flex items-center justify-center p-4">
          <div className="ctrl-glass max-w-md w-full rounded-2xl p-6 space-y-4">
            <h1 className="text-lg font-semibold text-white">
              CTRL Workspace Error
            </h1>
            <p className="text-xs text-slate-300 break-words font-mono">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] cursor-pointer"
            >
              Reload CTRL
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
