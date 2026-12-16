import {
  buildByokAddFieldLabelDictionary,
  buildProviderModelErrorMessages,
  listByokAddProviderIds,
  resolveBuiltinProviderDisplayName,
  resolveByokAddProviderDisplayName,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';
import {
  BUILTIN_AI_PROVIDER_IDS,
  listProviderIdsByDomain,
} from 'shared/providers';

export const providerSectionText = {
  heading: 'Provider Settings',
  description: 'Validate providers and choose which one is active.',
  available: {
    heading: 'Available Providers',
    description: 'Select a verified provider for each service.',
    sections: {
      text: {
        title: 'Text Models',
        empty: 'No text providers yet. Use Add BYOK to validate and add one.',
        typeLabel: 'Text Model',
      },
      embedding: {
        title: 'Embedding Providers',
        empty:
          'No embedding providers yet. ' +
          'Use Add BYOK to validate and add one.',
        typeLabel: 'Embedding',
      },
      stt: {
        title: 'Speech-to-Text',
        empty: 'No STT providers yet. Use Add BYOK to validate and add one.',
        typeLabel: 'STT',
      },
      tts: {
        title: 'Text-to-Speech',
        empty: 'No speech synthesis services are available.',
        typeLabel: 'TTS',
      },
      ocr: {
        title: 'OCR',
        empty: 'No OCR providers yet. Use Add BYOK to validate and add one.',
        typeLabel: 'OCR',
      },
    },
    tts: {
      voice: 'Voice',
      refresh: 'Check availability',
      refreshModels: 'Refresh models',
      usageHint:
        'Start Review or Start Exam on the Review page. Questions are read automatically before revealing the answer. Use the switch there to turn automatic reading on or off. Audio is saved with each card.',
      preview: 'Preview voice',
      officialPreview: 'Official voice sample',
      previewStop: 'Stop preview',
      previewBusy: 'Preparing preview…',
      previewError: 'Preview failed. Please try again.',
      previewPlaybackError:
        'Audio was generated but playback failed. Check the audio output and try again.',
      previewPlaying: 'Playing voice preview',
      previewHint: 'Preview the selected voice before choosing this service.',
      localDescription: 'Local · Free · Offline',
      localVoices: {
        '3': 'Chinese voice 1',
        '46': 'Chinese voice 2',
        '0': 'English voice',
      },
      status: {
        ready: 'Ready',
        loading: 'Checking availability…',
        local_missing: 'Local speech resources are not ready.',
        models_missing:
          'No supported speech models. Choose a saved key or load the model list.',
        unavailable: 'This speech service is unavailable.',
      },
    },
    status: 'Available',
    local: 'Local',
    selected: 'Selected',
    select: 'Select',
    revalidate: 'Revalidate',
    delete: 'Delete',
    modelLabel: 'Model',
    modelPlaceholder: 'Select a model (required)',
    modelSearchPlaceholder: 'Search models',
    modelSearchNoResults: 'No matching models.',
    modelRequiredHint:
      'Model is required. Please select one to enable AI requests.',
    sttSwitchLockedHint:
      'STT is active. Stop recording before switching provider.',
    remove: 'Remove',
    removePending: 'Removing…',
    removeFailed: 'Failed to remove BYOK credentials. Please retry.',
    removeByokHint:
      'Remove only clears BYOK config. Server capability is synced from backend and cannot be deleted on client.',
    removeByokConfirm:
      'This removes all local BYOK keys for this provider. Server capability remains and cannot be deleted on client. Continue?',
    byokKeyLabel: 'Key',
    byokKeyEmpty: 'No saved keys',
    byokKeyCopy: 'Copy API key',
    byokKeyDelete: 'Delete',
    profileLabel: 'BYOK Profile',
    profilePlaceholder: 'Select profile',
    profileCreate: 'Add',
    profileRename: 'Rename',
    profileDelete: 'Delete',
    profileSave: 'Save',
    profileCancel: 'Cancel',
    profileNameInput: 'Profile Name',
    profileDeleteConfirm:
      'Delete this BYOK profile and all keys under it? This action cannot be undone.',
    profileErrorMessages: {
      invalid_args: 'Invalid profile name.',
      not_found: 'Profile not found.',
      io_error: 'Failed to update profile. Please retry.',
      credential_storage_unavailable:
        "System credential storage is unavailable. Saved credentials could not be read, so credential actions are disabled. Unlock the current user's credential store and try again; on macOS, check that the login Keychain is unlocked.",
      credential_read_failed:
        'Saved credentials could not be loaded. Reopen Settings and try again.',
    },
    addByokHeading: 'Add BYOK',
    addByokExpand: 'Expand',
    addByokCollapse: 'Collapse',
    addByokDescription:
      'Validate first, then save encrypted credentials for this profile.',
    addByokProviderLabel: 'Provider',
    addByokProviderPlaceholder: 'Select provider',
    addByokProviderOptions: Object.fromEntries(
      listByokAddProviderIds().map(id => [
        id,
        resolveByokAddProviderDisplayName(id),
      ])
    ) as Record<string, string>,
    addByokLabelInput: 'Alias (optional)',
    addByokLabels: buildByokAddFieldLabelDictionary(),
    addByokSubmit: 'Validate & Save BYOK',
    addByokUpdateSubmit: 'Verify & Update Credentials',
    addByokEditCancel: 'Cancel',
    editCredential: 'Edit BYOK credentials',
    editCredentialLoading: 'Loading saved credentials…',
    editCredentialLoadFailed:
      'Could not load this credential. Close the dialog and try again.',
    showSecret: 'Show',
    hideSecret: 'Hide',
    addByokStatusIdle: 'Not validated',
    addByokStatusValidating: 'Validating',
    addByokStatusSuccess: 'Saved',
    addByokStatusError: 'Validation failed',
    addByokErrorMessages: {
      provider_not_configured: 'Missing or invalid credential fields.',
      retryable: 'Network/service unavailable, retry later.',
      fatal: 'Unexpected error during validation.',
      permission_denied: 'Permission denied.',
      openai_key_invalid: 'OpenAI key is invalid.',
      openai_org_mismatch: 'OpenAI organization/project access mismatch.',
      tencent_secret_id_not_found: 'Tencent SecretId does not exist.',
      tencent_secret_key_invalid: 'Tencent SecretKey is invalid.',
      tencent_clock_skew: 'Local system time is incorrect.',
      tencent_auth_failed: 'Tencent authentication failed.',
      saved_credential_unavailable:
        'The saved credential is unavailable in the active profile. Select its profile and try again.',
      credential_storage_unavailable:
        'The provider was validated, but system credential storage is unavailable and the credential was not saved. Launch the app from the logged-in desktop session, unlock the system credential store, and try again.',
      credential_save_failed:
        'The provider was validated, but saving the credential failed. Retry; if it continues, check the application log.',
    },
    lastValidated: 'Last verified',
    authStatusLabel: 'macOS authorization status',
    authStatusRefresh: 'Refresh status',
    authStatusRequestAccess: 'Request access',
    authStatusOpenSettings: 'Open System Settings',
    authStatusCheck: 'Check permission',
    authStatusNeedsAccess: 'Speech recognition permission is required.',
    authStatusStateMessages: {
      denied: 'Speech recognition permission was denied. Open System Settings.',
      restricted: 'Speech recognition permission is restricted by the system.',
      unknown: 'Speech recognition permission status could not be read.',
    },
    authStatusErrorMessages: {
      speech_request_failed: 'Unable to request Speech recognition permission.',
      speech_helper_unavailable: 'Speech helper is unavailable.',
      speech_settings_open_failed: 'Unable to open Speech settings.',
    },
    authStatusValues: {
      unknown: 'Unknown',
      authorized: 'Authorized',
      denied: 'Denied',
      restricted: 'Restricted',
      not_determined: 'Not determined',
    },
    invalidReasons: {
      service_unreachable:
        'Cannot connect to this service. Check that it is running and its address is correct, then revalidate.',
      catalog_refresh_failed:
        "Cannot refresh this service's model list. Check its connection or address, then revalidate.",
      catalog_empty:
        'This service has no available models for this capability. Check its installed models, then revalidate.',
      credentials_missing:
        'This service is missing required credentials. Edit its credentials, then revalidate.',
      model_missing: 'No model is configured for this service. Select a model.',
      model_unavailable:
        "This model is no longer available. Check the service's models, then revalidate.",
      server_capability_removed:
        'This service is no longer available from the server.',
      validation_required: 'This service needs to be revalidated before use.',
      validation_failed:
        'Provider validation failed. Check its credentials or connection and try again.',
    },
    modelErrorMessages: {
      invalid_ai_result: 'Model returned an invalid validation result.',
      provider_not_configured: 'Model not found for this Ollama server.',
      provider_source_not_selected:
        'Provider selection is incomplete. Check its source, credentials, and model.',
      retryable: 'Ollama is unavailable. Please retry.',
      timeout: 'Ollama request timeout. Please retry.',
      fatal: 'Unexpected error while validating model.',
      permission_denied: 'Ollama rejected the request.',
      credential_storage_unavailable:
        'System credential storage is unavailable. Check the current user session and retry.',
      credential_save_failed:
        'The provider was validated, but the credential could not be saved.',
    },
    taskModelOverrides: {
      heading: 'Advanced',
      description:
        'Override models for selected AI tasks while staying on the active provider.',
      expand: 'Expand',
      collapse: 'Collapse',
      inherit: 'Follow current capability model',
      custom: 'Custom model',
      modelSettings: 'Model',
      resourceSettings: 'Maximum generation Tokens',
      automaticBudget: 'Follow default',
      customBudget: 'Custom',
      contextWindow: 'Advanced: context window (blank for automatic)',
      maxGeneration: 'Generation limit',
      defaultBudget: 'Default maximum generation Tokens',
      effectiveBudget: 'Effective limit',
      unsupportedBudget:
        'This model has no verified total generation limit. Choose a supported model.',
      clampedBudget:
        'Effective limits were adjusted to the model capabilities.',
      budgetHelp:
        'Reasoning and answer combined; completeness is not guaranteed.',
      modelCapabilityUnknown:
        'Model window limit is unknown; runtime window follows estimated request needs.',
      modelUnavailable:
        'This task model is unavailable for the selected provider source. Choose another model or follow the default.',
      runtimeContextApplied:
        'Context window is sent to this provider at runtime.',
      clientBudgetOnly:
        'Context window only validates client-side input for this provider.',
      rows: {
        'interview-answer': 'Realtime Answer',
        'interview-context-resume': 'Resume Extraction',
        'interview-context-job': 'Job Extraction',
        'replay-card-review': 'Replay Card Review',
        'replay-session-review': 'Replay Session Review',
        'review-plan-generation': 'Review Plan Generation',
        'review-plan-diagnosis': 'Review Plan Diagnosis',
        'review-plan-adjustment': 'Review Plan Adjustment',
        'interviewer-candidate-assessment': 'Interviewer Card Assessment',
        'interviewer-next-question-suggestion': 'Interviewer Next Question',
        'interviewer-first-question': 'Interviewer First Question',
        'mock-interview-question': 'Mock Interview Question',
        'interviewer-session-review': 'Interviewer Session Review',
      },
    },
    providerModelErrorMessages: buildProviderModelErrorMessages() as Record<
      string,
      Record<string, string>
    >,
    providers: Object.fromEntries(
      BUILTIN_AI_PROVIDER_IDS.map(id => [
        id,
        resolveBuiltinProviderDisplayName(id),
      ])
    ) as Record<string, string>,
    embeddingProviders: Object.fromEntries(
      listProviderIdsByDomain('embedding').map(id => [
        id,
        resolveBuiltinProviderDisplayName(id),
      ])
    ) as Record<string, string>,
    sttProviders: {
      macos: 'macOS Speech',
      openai: 'OpenAI Whisper',
      'tencent-asr': 'Tencent ASR',
    },
  },
  validate: {
    heading: 'Validate BYOK Providers',
    description:
      'Only validates your own long-term credentials. Server providers are synced after sign-in.',
    sections: {
      text: {
        title: 'Text Models',
        selectLabel: 'Provider Type',
        selectPlaceholder: 'Select a provider',
        options: {
          openaiKey: 'OpenAI (Key)',
          openaiUrl: 'OpenAI (API / URL)',
          ollama: 'Ollama (URL)',
        },
        openai: {
          keyLabel: 'OpenAI API Key',
          baseUrl: 'OpenAI Base URL (optional)',
          model: 'OpenAI Model (optional)',
          validate: 'Validate',
        },
        ollama: {
          baseUrl: 'Ollama Base URL',
          apiKey: 'Ollama API Key (optional)',
          validate: 'Validate',
        },
      },
      stt: {
        title: 'Speech-to-Text',
        selectLabel: 'Provider Type',
        selectPlaceholder: 'Select a provider',
        options: {
          openai: 'OpenAI Whisper',
          'tencent-asr': 'Tencent ASR',
        },
        note: 'Enter your own long-term credentials and validate before enabling this provider.',
        serverManagedHint:
          'Server-managed providers are synced automatically after sign-in. No validation needed here.',
        tencentSecretIdLabel: 'Tencent SecretId',
        tencentSecretKeyLabel: 'Tencent SecretKey',
        validate: 'Validate',
      },
      ocr: {
        title: 'OCR',
        selectLabel: 'Provider Type',
        empty: 'No OCR validators are available yet.',
      },
    },
    status: {
      unset: 'Not validated',
      set: 'Verified',
      error: 'Error',
      validating: 'Validating',
    },
    validationMessage: {
      invalid_ai_result: 'Service returned an invalid result.',
      provider_not_configured: 'Missing key or URL.',
      provider_source_not_selected:
        'Provider selection is incomplete. Check its source, credentials, and model.',
      retryable: 'Service unavailable.',
      fatal: 'Unexpected error.',
      permission_denied: 'Permission denied.',
    },
  },
} as const;
