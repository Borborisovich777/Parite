import { Component, ReactNode } from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Shown instead of the full-page error, for a part of the app that can fail on its own. */
  fallback?: ReactNode;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: Readonly<ErrorBoundaryProps>;

  state: ErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback !== undefined) return this.props.fallback;

      return (
        <div className="parite-shell min-h-screen bg-[var(--color-app-background)] text-[var(--color-text)] flex items-center justify-center px-5">
          <div className="w-full max-w-sm rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-center">
            <h1 className="text-lg font-bold font-display text-[var(--color-text)]">
              Something went wrong
            </h1>
            <p className="text-xs text-[var(--color-muted)] mt-2 leading-relaxed">
              Parité hit a screen error. Reload the app and try again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 w-full min-h-11 rounded-2xl bg-[var(--color-action)] text-[var(--color-on-action)] text-sm font-bold cursor-pointer"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
