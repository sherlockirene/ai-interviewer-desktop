// Extension capability that formats an interview answer snapshot as Markdown.
import type { InterviewViewState } from '../../types/InterviewApplicationTypes';
import type {
  ExtensionCapability,
  ExtensionContext,
  ExtensionExecutionInput,
} from '../../types/InterviewExtensionTypes';

const SNAPSHOT_INTENT = 'ANSWER_SNAPSHOT_EXPORT';

/**
 * Creates a snapshot extension that formats the current interview view state.
 */
export const createAnswerSnapshotExtension = (): ExtensionCapability => {
  return {
    id: 'answer_snapshot_markdown',
    displayName: 'Answer Snapshot (Markdown)',
    execute: (input: ExtensionExecutionInput, context: ExtensionContext) => {
      if (input.intent !== SNAPSHOT_INTENT) {
        throw new Error('Unsupported extension intent.');
      }
      return formatSnapshotMarkdown(context.getViewState());
    },
  };
};

// Produces a deterministic Markdown snapshot from the view state.
const formatSnapshotMarkdown = (viewState: InterviewViewState): string => {
  const aiState = viewState.ai;

  // Extract question and answer based on AiAnswerState status
  const question = aiState.status !== 'idle' ? normalizeText(aiState.question) : '(no question)';
  const summary = (aiState.status === 'completed' || aiState.status === 'stopped') && aiState.answer
    ? normalizeText(aiState.answer.summary)
    : '(empty)';
  const explanation = (aiState.status === 'completed' || aiState.status === 'stopped') && aiState.answer
    ? normalizeText(aiState.answer.explanation)
    : '(empty)';
  const keyPoints = (aiState.status === 'completed' || aiState.status === 'stopped') && aiState.answer
    ? normalizeKeyPoints(aiState.answer.keyPoints)
    : ['- (none)'];
  const statusLines = [
    `- product: ${viewState.status}`,
    `- stt: ${viewState.stt.status}`,
    `- ai: ${aiState.status}`,
  ];

  return [
    '# Interview Answer Snapshot',
    '',
    '## Question',
    question,
    '',
    '## Summary',
    summary,
    '',
    '## Key Points',
    ...keyPoints,
    '',
    '## Explanation',
    explanation,
    '',
    '## Status',
    ...statusLines,
    '',
  ].join('\n');
};

const normalizeText = (value?: string): string => {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : '(empty)';
};

const normalizeKeyPoints = (points?: string[]): string[] => {
  if (!points || points.length === 0) {
    return ['- (none)'];
  }
  const normalized = points
    .map(point => point.trim())
    .filter(point => point.length > 0)
    .map(point => `- ${point}`);

  return normalized.length > 0 ? normalized : ['- (none)'];
};
