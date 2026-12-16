// Auth session status badge for settings panel header.
import { Loader2 } from 'lucide-react';

type AuthSessionStatusProps = {
  isBusy: boolean;
  statusLabel: string;
  statusClassName: string;
};

export const AuthSessionStatus = ({
  isBusy,
  statusLabel,
  statusClassName,
}: AuthSessionStatusProps) => {
  return (
    <span
      data-testid="auth-status-badge"
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[length:var(--ui-font-size-10px)] font-medium ${statusClassName}`}
    >
      {isBusy ? (
        <Loader2 className="h-2.5 w-2.5 animate-spin" />
      ) : (
        <span
          data-testid="auth-status-lamp"
          className="h-1.5 w-1.5 rounded-full bg-current/70"
        />
      )}
      {statusLabel}
    </span>
  );
};
