import { translateI18nText } from 'i18n/proxyText';

export type DiagnosticsSectionText = {
  heading: string;
  description: string;
  toggleLabel: string;
  toggleHelper: string;
  exportButtonLabel: string;
};

export const commonSectionText = {
  title: 'Settings',
  description: 'Configure providers and defaults before starting an interview.',
  knowledgeBase: {
    heading: 'Memory',
    description:
      'Configure memory behavior and manage searchable knowledge bases.',
    memorySection: {
      heading: 'Memory Section',
      description: 'Configure memory toggles and interview context controls.',
      interviewContextToggle: {
        title: 'Enable Interview Context',
        description:
          'Include extracted resume and job details in answers. This toggle does not start extraction.',
      },
    },
    listHeading: 'Available knowledge bases',
    listHelper: 'Interview knowledge base is always available.',
    nameLabel: 'Name',
    sourceLabel: 'Source',
    searchLabel: 'Use for search',
    deleteLabel: 'Remove',
    sourceLabels: {
      interview: 'Interview',
      file: 'Imported file',
    },
    importHeading: 'Import knowledge sources',
    importHelper: 'Files are parsed automatically before indexing.',
    importNameLabel: 'Knowledge base name',
    importNamePlaceholder: "Optional; we'll name it for you.",
    importButtonLabel: 'Select file to import',
    startImportLabel: translateI18nText(
      'settings',
      'page.knowledgeBase.startImportLabel',
      'Start import'
    ),
    documentImport: {
      file: {
        dropzone: 'Drop files here, or',
        clickUpload: 'choose files',
        replaceFile: translateI18nText(
          'settings',
          'page.knowledgeBase.documentImport.file.replaceFile',
          'choose another file'
        ),
        supportedFormats:
          'PDF, DOCX, TXT, Markdown, PNG, or JPEG. Convert legacy DOC files first.',
      },
      destination: {
        label: translateI18nText(
          'settings',
          'page.knowledgeBase.documentImport.destination.label',
          'Import destination'
        ),
        newKnowledgeBase: translateI18nText(
          'settings',
          'page.knowledgeBase.documentImport.destination.newKnowledgeBase',
          'Create one knowledge base for this batch'
        ),
        defaultKnowledgeBaseName: translateI18nText(
          'settings',
          'page.knowledgeBase.documentImport.destination.defaultKnowledgeBaseName',
          'Imported documents'
        ),
        targetLabel: translateI18nText(
          'settings',
          'page.knowledgeBase.documentImport.destination.targetLabel',
          'Source name'
        ),
        selectedFilesHeading: translateI18nText(
          'settings',
          'page.knowledgeBase.documentImport.destination.selectedFilesHeading',
          'Selected files'
        ),
        queueHeading: translateI18nText(
          'settings',
          'page.knowledgeBase.documentImport.destination.queueHeading',
          'Import progress'
        ),
      },
      status: {
        phase: {
          idle: 'Ready',
          validating: 'Checking file',
          parsing: 'Parsing document',
          waiting_ocr: 'Waiting for OCR',
          ocr: 'Recognizing pages',
          preview: 'Document ready',
          partial: 'Some pages need attention',
          failed: 'Import failed',
          cancelled: 'Import cancelled',
          paused: 'Paused',
        },
        pages: (completed: number, total: number) =>
          translateI18nText(
            'settings',
            'page.knowledgeBase.documentImport.status.pages',
            '{{completed}} / {{total}} pages',
            { completed, total }
          ),
        failedPages: (pages: number[]) =>
          translateI18nText(
            'settings',
            'page.knowledgeBase.documentImport.status.failedPages',
            'Failed pages: {{pages}}',
            { pages: pages.join(', ') }
          ),
        layoutWarning: (pages: number[]) =>
          translateI18nText(
            'settings',
            'page.knowledgeBase.documentImport.status.layoutWarning',
            'Review the completeness and reading order of the recognized content on pages {{pages}}.',
            { pages: pages.join(', ') }
          ),
        layoutWarningMany: (count: number) =>
          translateI18nText(
            'settings',
            'page.knowledgeBase.documentImport.status.layoutWarningMany',
            'Recognized content on {{count}} pages needs review.',
            { count }
          ),
        ocrRoute: (provider: string, source: string) =>
          translateI18nText(
            'settings',
            'page.knowledgeBase.documentImport.status.ocrRoute',
            '{{provider}} · {{source}}',
            { provider, source }
          ),
        ocrConfigure: 'Select and configure OCR before continuing.',
        pausedDescription: {
          parsing: 'Continuing restarts parsing from the beginning.',
          ocr: 'Continuing recognizes only the remaining pages.',
        },
        source: { local: 'Local', byok: 'BYOK', server: 'Server' },
        pageDetails: {
          heading: translateI18nText(
            'settings',
            'page.knowledgeBase.documentImport.status.pageDetails.heading',
            'Page analysis'
          ),
          kind: {
            text: translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.kind.text',
              'Text page'
            ),
            scan: translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.kind.scan',
              'Scanned page'
            ),
            mixed: translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.kind.mixed',
              'Text and images'
            ),
            blank: translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.kind.blank',
              'Blank page'
            ),
          },
          status: {
            complete: translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.status.complete',
              'Text extracted'
            ),
            pending: translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.status.pending',
              'Needs OCR'
            ),
            processing: translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.status.processing',
              'Recognizing'
            ),
            failed: translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.status.failed',
              'Failed'
            ),
            skipped: translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.status.skipped',
              'Skipped'
            ),
          },
          pageNumber: (page: number) => String(page).padStart(2, '0'),
          target: (pages: number[]) =>
            translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.target',
              'OCR target · page {{pages}}',
              { pages: pages.join(', ') }
            ),
          targetMany: (count: number) =>
            translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.targetMany',
              '{{count}} pages need OCR',
              { count }
            ),
          modelLabel: translateI18nText(
            'settings',
            'page.knowledgeBase.documentImport.status.pageDetails.modelLabel',
            'Model'
          ),
          modelUnavailable: translateI18nText(
            'settings',
            'page.knowledgeBase.documentImport.status.pageDetails.modelUnavailable',
            'Not selected'
          ),
          confirmOcr: (pages: number[]) =>
            translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.confirmOcr',
              'Confirm and recognize {{pages}}',
              { pages: pages.map(page => `page ${page}`).join(', ') }
            ),
          confirmOcrMany: (count: number) =>
            translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.confirmOcrMany',
              'Confirm and recognize {{count}} pages',
              { count }
            ),
          startOcr: (pages: number[]) =>
            translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.startOcr',
              'Recognize {{pages}}',
              { pages: pages.map(page => `page ${page}`).join(', ') }
            ),
          startOcrMany: (count: number) =>
            translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.startOcrMany',
              'Recognize {{count}} pages',
              { count }
            ),
          consent: {
            local: translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.consent.local',
              'Runs offline on this device.'
            ),
            byok: translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.consent.byok',
              'Confirmation sends each full page to the selected provider; provider charges may apply.'
            ),
            server: translateI18nText(
              'settings',
              'page.knowledgeBase.documentImport.status.pageDetails.consent.server',
              'Confirmation sends each full page to the platform OCR service and charges your account.'
            ),
          },
          processingSummary: translateI18nText(
            'settings',
            'page.knowledgeBase.documentImport.status.pageDetails.processingSummary',
            'Recognizing only the pages that still need OCR.'
          ),
        },
        cancel: 'Cancel parsing',
        pausing: 'Pausing after this page…',
        pause: 'Pause import',
        resume: 'Resume import',
        remove: 'Remove file',
        retry: 'Retry parsing',
        acceptPartial: 'Accept partial document',
        continueOcr: 'Continue OCR',
        encoding: 'Text encoding',
        utf8: 'UTF-8',
        gb18030: 'GB18030',
        pageOcr: {
          pageRangeLabel: translateI18nText(
            'settings',
            'page.knowledgeBase.documentImport.status.pageOcr.pageRangeLabel',
            'Pages to re-recognize'
          ),
          pageRangePlaceholder: translateI18nText(
            'settings',
            'page.knowledgeBase.documentImport.status.pageOcr.pageRangePlaceholder',
            'e.g. 1, 3-5'
          ),
          action: translateI18nText(
            'settings',
            'page.knowledgeBase.documentImport.status.pageOcr.action',
            'Recognize selected pages'
          ),
        },
      },
      preview: {
        heading: 'Document preview',
        expand: 'Show full text',
        collapse: 'Hide full text',
        confirm: 'Index ready files',
        billingNotice: translateI18nText(
          'settings',
          'page.knowledgeBase.documentImport.preview.billingNotice',
          'Indexing sends text to the selected service and may incur charges.'
        ),
        batchOcr: translateI18nText(
          'settings',
          'page.knowledgeBase.documentImport.preview.batchOcr',
          'Confirm OCR for waiting files'
        ),
        modelUnavailable: translateI18nText(
          'settings',
          'page.knowledgeBase.documentImport.preview.modelUnavailable',
          'Embedding model unavailable'
        ),
        recheckModel: translateI18nText(
          'settings',
          'page.knowledgeBase.documentImport.preview.recheckModel',
          'Check model again'
        ),
        characters: (count: number) =>
          translateI18nText(
            'settings',
            'page.knowledgeBase.documentImport.preview.characters',
            '{{count}} characters',
            { count }
          ),
      },
      job: {
        status: {
          awaiting_confirmation: 'Awaiting confirmation',
          indexing: 'Indexing',
          paused: 'Paused',
          ready: 'Ready',
          failed: 'Indexing failed',
          cancelled: 'Indexing cancelled',
          interrupted: 'Interrupted',
        },
        progress: (acknowledged: number, total: number) =>
          translateI18nText(
            'settings',
            'page.knowledgeBase.documentImport.job.progress',
            '{{acknowledged}} / {{total}} chunks confirmed',
            { acknowledged, total }
          ),
        retry: 'Retry failed chunks',
        pause: 'Pause indexing',
        resume: 'Resume indexing',
        preview: translateI18nText(
          'settings',
          'page.knowledgeBase.documentImport.job.preview',
          'View text'
        ),
        cancel: 'Cancel indexing',
      },
    },
    documentsSummary: (count: number, characters: number, chunks: number) =>
      translateI18nText(
        'settings',
        'page.knowledgeBase.documentsSummary',
        '{{count}} documents · {{characters}} characters · {{chunks}} chunks',
        { count, characters, chunks }
      ),
    expandDocuments: translateI18nText(
      'settings',
      'page.knowledgeBase.expandDocuments',
      'Show imported files'
    ),
    collapseDocuments: translateI18nText(
      'settings',
      'page.knowledgeBase.collapseDocuments',
      'Hide imported files'
    ),
    documentStats: {
      processingHeading: translateI18nText(
        'settings',
        'page.knowledgeBase.documentStats.processingHeading',
        'Processing time'
      ),
      pages: (count: number) =>
        translateI18nText(
          'settings',
          'page.knowledgeBase.documentStats.pages',
          '{{count}} pages',
          { count }
        ),
      fileSize: (size: string) =>
        translateI18nText(
          'settings',
          'page.knowledgeBase.documentStats.fileSize',
          '{{size}}',
          { size }
        ),
      ocrPages: (count: number) =>
        translateI18nText(
          'settings',
          'page.knowledgeBase.documentStats.ocrPages',
          '{{count}} OCR pages',
          { count }
        ),
      parse: (durationMs: number) =>
        translateI18nText(
          'settings',
          'page.knowledgeBase.documentStats.parse',
          'Parse {{duration}} ms',
          { duration: durationMs }
        ),
      ocr: (durationMs: number) =>
        translateI18nText(
          'settings',
          'page.knowledgeBase.documentStats.ocr',
          'OCR {{duration}} ms',
          { duration: durationMs }
        ),
      chunking: (durationMs: number) =>
        translateI18nText(
          'settings',
          'page.knowledgeBase.documentStats.chunking',
          'Chunking {{duration}} ms',
          { duration: durationMs }
        ),
      embedding: (durationMs: number) =>
        translateI18nText(
          'settings',
          'page.knowledgeBase.documentStats.embedding',
          'Embedding {{duration}} ms',
          { duration: durationMs }
        ),
      collectionInitialization: (durationMs: number) =>
        translateI18nText(
          'settings',
          'page.knowledgeBase.documentStats.collectionInitialization',
          'Collection initialization {{duration}} ms',
          { duration: durationMs }
        ),
      qdrant: (durationMs: number) =>
        translateI18nText(
          'settings',
          'page.knowledgeBase.documentStats.qdrant',
          'Qdrant {{duration}} ms',
          { duration: durationMs }
        ),
      indexing: (durationMs: number) =>
        translateI18nText(
          'settings',
          'page.knowledgeBase.documentStats.indexing',
          'Indexing {{duration}} ms',
          { duration: durationMs }
        ),
      embeddingUsage: (summary: string) =>
        translateI18nText(
          'settings',
          'page.knowledgeBase.documentStats.embeddingUsage',
          'Embedding usage: {{summary}}',
          { summary }
        ),
      embeddingUsageUnavailable: translateI18nText(
        'settings',
        'page.knowledgeBase.documentStats.embeddingUsageUnavailable',
        'Embedding usage not reported by provider'
      ),
      historyUnavailable: translateI18nText(
        'settings',
        'page.knowledgeBase.documentStats.historyUnavailable',
        'Historical timing unavailable'
      ),
    },
    embeddingColumn: 'Embedding Model',
    legacyLabel: '(Legacy)',
    mismatchTooltip:
      'This knowledge base was created with {{provider}}. Switch back to the corresponding model.',
    compatibility: {
      heading: 'Knowledge Base Compatibility',
      description:
        'These knowledge bases were created with a different embedding model and may not be searchable with the current selection.',
      switchBack:
        'To use these knowledge bases, switch to the corresponding embedding model, or regenerate them with the current model.',
    },
  },
  uiControlPanel: {
    heading: 'UI Controls',
    description:
      'Adjust overlay behavior without affecting the interview view.',
  },
  shortcuts: {
    heading: 'Shortcuts',
    description: 'Configure keyboard shortcuts for quick access.',
  },
  memory: {
    heading: 'Knowledge Base',
  },
  prompt: {
    heading: 'System Prompt',
    description: 'Control the base instructions that wrap every AI response.',
    placeholder:
      'Describe answer tone, behavior expectations, or format. ' +
      'The app passes the question and enabled context separately.',
    fullscreen: 'Open full editor',
    editorTitle: 'Edit system prompt',
    close: 'Close',
    helper:
      'The AI receives this text before each question. Save a concise ' +
      'directive or leave it blank for the default.',
  },
  diagnostics: {
    heading: 'Diagnostics',
    description: 'Configure diagnostic logging and troubleshooting tools.',
    toggleLabel: 'Diagnostic Logging',
    toggleHelper:
      'When enabled, detailed diagnostic logs are written to the console ' +
      '(and local log files where available). Use this to collect information ' +
      'for issue reports.',
    exportButtonLabel: 'Export Diagnostic Logs',
  } satisfies DiagnosticsSectionText,
  nav: {
    interview: 'Interview',
    settings: 'Settings',
    about: 'About',
  },
  sectionNav: {
    heading: 'Sections',
    all: 'All sections',
  },
  workspace: {
    back: 'Back',
    credentialManager: {
      title: 'Credential Manager',
      hint: 'Manage saved BYOK credentials. Server services are supplied by your account.',
      empty: 'No saved BYOK credentials in this profile.',
      edit: 'Edit',
      remove: 'Remove',
      close: 'Close',
      removeConfirm:
        'Remove this credential and its associated BYOK services? Other credentials and Server services will not be removed.',
      removeFailed: 'Unable to remove this credential. Please retry.',
    },
    general: 'General & Appearance',
    provider: 'AI Services',
    behavior: 'Voice & Capture',
    memory: 'Interview & Memory',
    shortcut: 'Shortcuts',
    diagnostics: 'Advanced & Diagnostics',
    account: 'Account & Billing',
    search: 'Find a category',
    emptySearch: 'No matching categories',
    resizeNavigation: 'Resize settings categories sidebar',
  },
} as const;
