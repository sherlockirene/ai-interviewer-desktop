import { describe, expect, it } from 'vitest';
import {
  createInterviewInputOrchestrator,
  decideExecutionMode,
  normalizeInterviewInput,
} from '../interviewInputOrchestrator';

describe('normalizeInterviewInput', () => {
  it('outputs canonical anchors for multimodal input', () => {
    const imageFile = new File(['png'], 'diagram.png', {
      type: 'image/png',
    });
    const textFile = new File(['notes'], 'notes.txt', {
      type: 'text/plain',
    });
    let fileIndex = 0;

    const normalized = normalizeInterviewInput({
      questionText: '  Explain the attached files  ',
      files: [imageFile, textFile],
      preferredMode: 'multimodal_direct',
      providerSupportsMultimodal: false,
      idFactory: () => `file-${++fileIndex}`,
    });

    expect(normalized.questionText).toBe('Explain the attached files');
    expect(normalized.executionMode).toBe('ocr_then_text');
    expect(normalized.files).toHaveLength(2);
    expect(normalized.files[0]).toMatchObject({
      id: 'file-1',
      name: 'diagram.png',
      mimeType: 'image/png',
      kind: 'image',
      sizeBytes: 3,
    });
    expect(normalized.files[1]).toMatchObject({
      id: 'file-2',
      name: 'notes.txt',
      mimeType: 'text/plain',
      kind: 'text',
      sizeBytes: 5,
    });
    expect(normalized.anchors).toMatchObject({
      question_intent: 'explicit_question',
      execution_mode: 'ocr_then_text',
      input_evidence: {
        has_question_text: true,
        file_count: 2,
        file_kinds: ['image', 'text'],
      },
    });
    expect(normalized.anchors.input_evidence.question_text_length).toBe(
      'Explain the attached files'.length
    );
  });
});

describe('decideExecutionMode', () => {
  it('downgrades multimodal direct mode when the provider cannot handle it', () => {
    expect(
      decideExecutionMode({
        preferredMode: 'multimodal_direct',
        providerSupportsMultimodal: false,
      })
    ).toBe('ocr_then_text');
    expect(
      decideExecutionMode({
        preferredMode: 'multimodal_direct',
        providerSupportsMultimodal: true,
      })
    ).toBe('multimodal_direct');
  });
});

describe('createInterviewInputOrchestrator', () => {
  it('returns null when the input is empty', () => {
    const orchestrator = createInterviewInputOrchestrator();

    expect(orchestrator.buildSubmission()).toBeNull();
  });

  it('builds a submission with canonical anchors', () => {
    const orchestrator = createInterviewInputOrchestrator({
      preferredMode: 'multimodal_direct',
      providerSupportsMultimodal: true,
    });

    orchestrator.setQuestionText('  Explain the attached files  ');
    orchestrator.addFiles([
      new File(['png'], 'diagram.png', { type: 'image/png' }),
    ]);

    expect(orchestrator.buildSubmission()).toMatchObject({
      question: 'Explain the attached files',
      source: 'mixed',
      anchors: {
        question_intent: 'explicit_question',
        execution_mode: 'multimodal_direct',
        input_evidence: {
          has_question_text: true,
          file_count: 1,
          file_kinds: ['image'],
        },
      },
    });
  });

  it('downgrades buildSubmission execution mode when multimodal is unsupported', () => {
    const orchestrator = createInterviewInputOrchestrator({
      preferredMode: 'multimodal_direct',
      providerSupportsMultimodal: false,
    });

    orchestrator.setQuestionText('Explain the attached files');
    orchestrator.addFiles([
      new File(['png'], 'diagram.png', { type: 'image/png' }),
    ]);

    expect(orchestrator.buildSubmission()).toMatchObject({
      anchors: {
        execution_mode: 'ocr_then_text',
      },
    });
  });
});
