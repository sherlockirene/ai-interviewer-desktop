// Maps QA answer content into the shared DisplayModel for renderer presentation.
import i18next from 'i18next';
import type { AiAnswer } from '../../ai/contracts';
import type {
  DisplayModel,
  DisplaySection,
  DisplayTableField,
} from '../DisplayModel';

const isMeaningfulText = (value: string | undefined): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const createSingleRowTable = (
  key: string,
  label: string,
  value: Record<string, unknown>,
  columns: DisplayTableField['columns']
): DisplayTableField => ({
  key,
  label,
  kind: 'table',
  value: [value],
  columns,
});

/**
 * Converts a QA answer payload into the shared DisplayModel.
 */
export const mapAiAnswerToDisplayModel = (answer: AiAnswer): DisplayModel => {
  const sections: DisplaySection[] = [];

  if (isMeaningfulText(answer.summary)) {
    sections.push({
      key: 'summary',
      title: i18next.t('display.answerSummary', {
        ns: 'interview',
        defaultValue: 'Answer Summary',
      }),
      fields: [
        {
          key: 'summary',
          label: i18next.t('display.summaryLabel', {
            ns: 'interview',
            defaultValue: 'Summary',
          }),
          kind: 'text',
          value: answer.summary,
          textVariant: 'subtitle',
        },
      ],
    });
  }

  if (answer.keyPoints.length > 0) {
    sections.push({
      key: 'keyPoints',
      title: i18next.t('display.keyPoints', {
        ns: 'interview',
        defaultValue: 'Key Points',
      }),
      fields: [
        {
          key: 'keyPoints',
          label: i18next.t('display.keyPointsLabel', {
            ns: 'interview',
            defaultValue: 'Points',
          }),
          kind: 'list',
          value: answer.keyPoints,
          collapsibleThreshold: 3,
        },
      ],
    });
  }

  if (isMeaningfulText(answer.explanation)) {
    sections.push({
      key: 'explanation',
      title: i18next.t('display.explanation', {
        ns: 'interview',
        defaultValue: 'Detailed Explanation',
      }),
      fields: [
        {
          key: 'explanation',
          label: i18next.t('display.explanationLabel', {
            ns: 'interview',
            defaultValue: 'Explanation',
          }),
          kind: 'text',
          value: answer.explanation,
          textVariant: 'body',
        },
      ],
    });
  }

  if (isMeaningfulText(answer.reasoning)) {
    sections.push({
      key: 'reasoning',
      title: i18next.t('display.reasoning', {
        ns: 'interview',
        defaultValue: 'Reasoning Process',
      }),
      fields: [
        {
          key: 'reasoning',
          label: i18next.t('display.reasoningLabel', {
            ns: 'interview',
            defaultValue: 'Thinking',
          }),
          kind: 'text',
          value: answer.reasoning,
          textVariant: 'body',
        },
      ],
    });
  }

  const metadataFields: DisplaySection['fields'] = [];

  if (answer.provider?.displayName) {
    metadataFields.push({
      key: 'provider',
      label: i18next.t('display.modelLabel', {
        ns: 'interview',
        defaultValue: 'Model',
      }),
      kind: 'text',
      value: answer.provider.displayName,
      textVariant: 'body',
    });
  }

  if (answer.model) {
    metadataFields.push({
      key: 'modelName',
      label: i18next.t('display.modelNameLabel', {
        ns: 'interview',
        defaultValue: '模型',
      }),
      kind: 'text',
      value: answer.model,
      textVariant: 'body',
    });
  }

  if (answer.usage) {
    metadataFields.push(
      createSingleRowTable(
        'usage',
        i18next.t('display.tokenUsage', {
          ns: 'interview',
          defaultValue: 'Token Usage',
        }),
        {
          input: answer.usage.inputQuantity ?? 0,
          output: answer.usage.outputQuantity ?? 0,
          unit: answer.usage.unit,
        },
        [
          { key: 'input', header: 'Input' },
          { key: 'output', header: 'Output' },
          { key: 'unit', header: 'Unit' },
        ]
      )
    );
  }

  if (answer.performance) {
    metadataFields.push(
      createSingleRowTable(
        'performance',
        i18next.t('display.generationPerformance', {
          ns: 'interview',
          defaultValue: 'Generation Performance',
        }),
        {
          totalDurationMs: answer.performance.totalDurationMs,
          firstTokenLatencyMs: answer.performance.firstTokenLatencyMs ?? '',
          streamDeltaCount: answer.performance.streamDeltaCount,
          streamFallbackOccurred: answer.performance.streamFallbackOccurred,
        },
        [
          { key: 'totalDurationMs', header: 'Total Duration (ms)' },
          { key: 'firstTokenLatencyMs', header: 'First Token (ms)' },
          { key: 'streamDeltaCount', header: 'Delta Count' },
          { key: 'streamFallbackOccurred', header: 'Fallback' },
        ]
      )
    );
  }

  if (metadataFields.length > 0) {
    sections.push({
      key: 'metadata',
      title: i18next.t('display.generationInfo', {
        ns: 'interview',
        defaultValue: 'Generation Info',
      }),
      fields: metadataFields,
    });
  }

  return {
    theme: 'neutral',
    sections,
  };
};
