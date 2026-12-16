// Interview input orchestration for multimodal question drafts.

import {
  type ExecutionMode,
  inferInterviewInputFileKind,
  type InputEvidence,
  type InterviewInputDraft,
  type InterviewInputAnchors,
  type InterviewInputFileAttachment,
  type InterviewInputOrchestrator,
  type InterviewInputOrchestratorOptions,
  type InterviewInputSubmission,
} from './interviewInputTypes';

const createEmptyDraft = (): InterviewInputDraft => ({
  questionText: '',
  files: [],
});

export type NormalizeInterviewInputOptions = {
  questionText?: string;
  files?: File[];
  preferredMode?: ExecutionMode;
  providerSupportsMultimodal?: boolean;
  idFactory?: () => string;
};

export type NormalizedInterviewInput = {
  questionText: string;
  files: readonly InterviewInputFileAttachment[];
  anchors: InterviewInputAnchors;
  executionMode: ExecutionMode;
};

export const decideExecutionMode = (input: {
  preferredMode?: ExecutionMode;
  providerSupportsMultimodal: boolean;
}): ExecutionMode => {
  if (
    input.preferredMode === 'multimodal_direct' &&
    !input.providerSupportsMultimodal
  ) {
    return 'ocr_then_text';
  }
  if (input.preferredMode === 'ocr_then_text') {
    return 'ocr_then_text';
  }
  return input.providerSupportsMultimodal ? 'multimodal_direct' : 'ocr_then_text';
};

export const normalizeInterviewInput = (
  input: NormalizeInterviewInputOptions = {}
): NormalizedInterviewInput => {
  const idFactory = input.idFactory ?? createDefaultIdFactory();
  const questionText = (input.questionText ?? '').trim();
  const files = normalizeFiles(input.files ?? [], idFactory);
  return buildNormalizedInterviewInput({
    questionText,
    files,
    preferredMode: input.preferredMode,
    providerSupportsMultimodal: input.providerSupportsMultimodal ?? false,
  });
};

export const createInterviewInputOrchestrator = (
  options: InterviewInputOrchestratorOptions = {}
): InterviewInputOrchestrator => {
  const idFactory = options.idFactory ?? createDefaultIdFactory();
  const executionMode = decideExecutionMode({
    preferredMode: options.preferredMode,
    providerSupportsMultimodal: options.providerSupportsMultimodal ?? false,
  });
  let state = createEmptyDraft();

  const getState = (): InterviewInputDraft => ({
    questionText: state.questionText,
    files: [...state.files],
  });

  const setQuestionText = (text: string): void => {
    state = {
      ...state,
      questionText: text,
    };
  };

  const addFiles = (files: File[]): void => {
    state = {
      ...state,
      files: [...state.files, ...normalizeFiles(files, idFactory)],
    };
  };

  const removeFile = (fileId: string): void => {
    state = {
      ...state,
      files: state.files.filter(file => file.id !== fileId),
    };
  };

  const clear = (): void => {
    state = createEmptyDraft();
  };

  const buildSubmission = (): InterviewInputSubmission | null => {
    return buildSubmissionFromDraft(state, executionMode);
  };

  return {
    getState,
    setQuestionText,
    addFiles,
    removeFile,
    clear,
    buildSubmission,
  };
};

const createDefaultIdFactory = () => {
  let index = 0;
  return () => {
    index += 1;
    return `input-file-${index}`;
  };
};

const normalizeFiles = (
  files: File[],
  idFactory: () => string
): InterviewInputFileAttachment[] => {
  const attachments: InterviewInputFileAttachment[] = [];
  for (const file of files) {
    attachments.push({
      id: idFactory(),
      name: file.name,
      mimeType: file.type,
      kind: inferInterviewInputFileKind(file.type),
      sizeBytes: file.size,
    });
  }
  return attachments;
};

const createInterviewInputAnchors = (input: {
  questionText: string;
  files: readonly InterviewInputFileAttachment[];
  executionMode: ExecutionMode;
}): InterviewInputAnchors => {
  const questionText = input.questionText.trim();
  const fileKinds = input.files.map(file => file.kind);
  const evidence: InputEvidence = {
    has_question_text: questionText.length > 0,
    question_text_length: questionText.length,
    file_count: input.files.length,
    file_kinds: fileKinds,
  };
  return {
    question_intent:
      questionText.length > 0
        ? 'explicit_question'
        : input.files.length > 0
          ? 'attachment_driven'
          : 'empty',
    execution_mode: input.executionMode,
    input_evidence: evidence,
  };
};

const buildSubmissionFromDraft = (
  draft: InterviewInputDraft,
  executionMode: ExecutionMode
): InterviewInputSubmission | null => {
  const question = draft.questionText.trim();
  const files = [...draft.files];
  if (!question && files.length === 0) {
    return null;
  }
  const source =
    question.length > 0 && files.length > 0
      ? 'mixed'
      : question.length > 0
        ? 'text'
        : 'files';
  return {
    question,
    files,
    source,
    anchors: createInterviewInputAnchors({
      questionText: draft.questionText,
      files,
      executionMode,
    }),
  };
};

const buildNormalizedInterviewInput = (input: {
  questionText: string;
  files: readonly InterviewInputFileAttachment[];
  preferredMode?: ExecutionMode;
  providerSupportsMultimodal: boolean;
}): NormalizedInterviewInput => {
  const executionMode = decideExecutionMode({
    preferredMode: input.preferredMode,
    providerSupportsMultimodal: input.providerSupportsMultimodal,
  });
  return {
    questionText: input.questionText,
    files: input.files,
    executionMode,
    anchors: createInterviewInputAnchors({
      questionText: input.questionText,
      files: input.files,
      executionMode,
    }),
  };
};
