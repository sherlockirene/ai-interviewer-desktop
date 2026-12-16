// State calculation logic for interview context panel.
// Extracted for reuse between InterviewContextPanel and InterviewContextPanelCollapsed.

export type ExtractionStateLabel = 'extracted' | 'pending' | 'notUploaded' | 'error';
export type ExtractionStateTone = 'neutral' | 'success' | 'error';

export interface ExtractionState {
  label: ExtractionStateLabel;
  tone: ExtractionStateTone;
}

export interface ExtractionStateInput {
  status: 'idle' | 'loading' | 'success' | 'error';
  hasExtractedInfo: boolean;
  hasContent: boolean;
}

/**
 * Calculates the extraction state based on current status and data availability.
 * Priority: error > extracted > pending > notUploaded
 */
export function calculateExtractionState(
  input: ExtractionStateInput
): ExtractionState {
  if (input.status === 'error') {
    return { label: 'error', tone: 'error' };
  }

  if (input.hasExtractedInfo) {
    return { label: 'extracted', tone: 'success' };
  }

  if (input.hasContent) {
    return { label: 'pending', tone: 'neutral' };
  }

  return { label: 'notUploaded', tone: 'neutral' };
}

/**
 * Gets the human-readable label for a state.
 * Uses the text configuration for i18n support.
 */
export function getExtractionStateDisplayLabel(
  state: ExtractionStateLabel,
  labels: {
    extracted: string;
    pending: string;
    notUploaded: string;
    error: string;
  }
): string {
  switch (state) {
    case 'extracted':
      return labels.extracted;
    case 'pending':
      return labels.pending;
    case 'error':
      return labels.error;
    default:
      return labels.notUploaded;
  }
}
