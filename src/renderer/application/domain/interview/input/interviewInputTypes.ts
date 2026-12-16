// Types and normalization helpers for interview input composition.

export type ExecutionMode = 'multimodal_direct' | 'ocr_then_text';

export type InterviewInputFileKind =
  | 'image'
  | 'text'
  | 'document'
  | 'other';

export type InterviewInputFileAttachment = {
  id: string;
  name: string;
  mimeType: string;
  kind: InterviewInputFileKind;
  sizeBytes: number;
};

export type InterviewInputDraft = {
  questionText: string;
  files: readonly InterviewInputFileAttachment[];
};

export type InputEvidence = {
  has_question_text: boolean;
  question_text_length: number;
  file_count: number;
  file_kinds: readonly InterviewInputFileKind[];
};

export type InterviewInputAnchors = {
  question_intent: string;
  execution_mode: ExecutionMode;
  input_evidence: InputEvidence;
};

export type InterviewInputSubmissionSource = 'text' | 'files' | 'mixed';

export type InterviewInputSubmission = {
  question: string;
  files: readonly InterviewInputFileAttachment[];
  source: InterviewInputSubmissionSource;
  anchors: InterviewInputAnchors;
};

export type InterviewInputOrchestratorOptions = {
  idFactory?: () => string;
  preferredMode?: ExecutionMode;
  providerSupportsMultimodal?: boolean;
};

export type InterviewInputOrchestrator = {
  getState: () => InterviewInputDraft;
  setQuestionText: (text: string) => void;
  addFiles: (files: File[]) => void;
  removeFile: (fileId: string) => void;
  clear: () => void;
  buildSubmission: () => InterviewInputSubmission | null;
};

export const inferInterviewInputFileKind = (
  mimeType: string
): InterviewInputFileKind => {
  const normalized = mimeType.trim().toLowerCase();
  if (normalized.startsWith('image/')) {
    return 'image';
  }
  if (normalized.startsWith('text/')) {
    return 'text';
  }
  if (
    normalized === 'application/pdf' ||
    normalized.startsWith('application/')
  ) {
    return 'document';
  }
  return 'other';
};
