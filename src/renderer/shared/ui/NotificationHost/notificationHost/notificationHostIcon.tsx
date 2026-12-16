// Notification level icon resolver.
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  OctagonX,
  CircleAlert,
} from 'lucide-react';
import type { NotificationLevel } from 'renderer/application/domain/notification/types/notificationTypes';

export const pickLevelIcon = (level: NotificationLevel) => {
  if (level === 'success') {
    return <CheckCircle2 size={14} aria-hidden="true" />;
  }
  if (level === 'warning') {
    return <AlertTriangle size={14} aria-hidden="true" />;
  }
  if (level === 'error') {
    return <CircleAlert size={14} aria-hidden="true" />;
  }
  if (level === 'fatal') {
    return <OctagonX size={14} aria-hidden="true" />;
  }
  return <Info size={14} aria-hidden="true" />;
};
