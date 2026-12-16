import { createI18nTextProxy } from 'i18n/proxyText';

const INTERVIEW_REPLAY_DETAIL_TEXT_FALLBACK = {
  placeholder: {
    title: 'Select an interview to review.',
    detail: 'Choose a session from the left list.',
  },
  header: {
    titleLabel: 'Interview title',
    export: 'Export',
    end: 'End Interview',
    reviewSession: 'Review Session',
    reviewingSession: 'Reviewing',
    cancelReview: 'Cancel Review',
  },
  form: {
    description: 'Description',
    interviewer: 'Interviewer',
    tags: 'Tags',
    tagsHint: 'Comma-separated',
    toggleLabel: 'Details',
    expand: 'Show details',
    collapse: 'Hide details',
  },
  search: {
    label: 'Search cards',
    placeholder: 'Search cards',
  },
  viewport: {
    previous: 'Previous card',
    next: 'Next card',
    previousShort: 'Prev',
    nextShort: 'Next',
    label: 'Card viewport',
  },
  coverage: {
    intervieweeTitle: 'Complete missing card reviews before session review',
    interviewerTitle:
      'Complete missing question assessments before session review',
    summary:
      'Current session has {total} cards. {ready} are ready and {missing} are missing. Generating directly will ignore missing cards and reduce accuracy.',
    completeMissing: 'Complete Missing First',
    generateDirectly: 'Generate With Ready Cards',
    cancel: 'Cancel',
  },
  firstQuestion: {
    title: 'Create the first question',
    contextHint:
      'Resume, role, and enabled knowledge bases are used automatically. Add a direction when no context is available.',
    directionLabel: 'What should this question focus on?',
    directionPlaceholder:
      'Optional, for example: C++20 coroutines, system design, or project trade-offs',
    generate: 'Generate First Question',
    generating: 'Generating',
    errorPrefix: 'Generation failed',
  },
} as const;

export const TEXT = createI18nTextProxy(
  'interview',
  'replayDetail',
  INTERVIEW_REPLAY_DETAIL_TEXT_FALLBACK
);
