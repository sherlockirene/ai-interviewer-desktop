import i18n from 'i18n';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import type { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import { createNotificationFromProductState } from 'renderer/application/domain/notification/mappings/shared/notificationProductStates';

type ErrorBoundaryProps = {
  children: ReactNode;
  notificationCenter?: NotificationCenter;
  fallback?: ReactNode;
};

type ErrorBoundaryState = {
  hasError: boolean;
  error: Error | null;
};

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary] Uncaught error:', error, errorInfo);
    this.props.notificationCenter?.notify({
      ...createNotificationFromProductState({
        state: 'fatal_unknown',
        message: `应用发生未捕获错误：${error.message}`,
        dedupeSuffix: 'error_boundary',
      }),
      level: 'error',
    });
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100vh',
            padding: '2rem',
            textAlign: 'center',
          }}
        >
          <h2 style={{ marginBottom: '0.5rem' }}>
            {i18n.t('errorBoundary.title', { ns: 'common' })}
          </h2>
          <p
            style={{ color: 'var(--ui-text-secondary)', marginBottom: '1rem' }}
          >
            {i18n.t('errorBoundary.description', { ns: 'common' })}
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: '0.5rem 1rem',
              cursor: 'pointer',
            }}
          >
            {i18n.t('errorBoundary.refresh', { ns: 'common' })}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
