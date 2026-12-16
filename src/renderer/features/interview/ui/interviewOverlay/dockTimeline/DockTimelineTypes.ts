// Shared presentation types for the dock timeline UI.
export type DockNodeVariant = 'dot' | 'bar';
export type DockOrientation = 'horizontal' | 'vertical';

export type TimelineStatus =
  | 'idle'
  | 'generating'
  | 'partial'
  | 'done'
  | 'error';

export interface DockTimelineItem {
  cardId: string;
  status: TimelineStatus;
  questionPreview?: string;
  absoluteIndex: number;
}
