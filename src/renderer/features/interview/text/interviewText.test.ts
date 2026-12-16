import { describe, it, expect } from 'vitest';
import { INTERVIEW_CONTEXT_TEXT } from './interviewText';

describe('INTERVIEW_CONTEXT_TEXT', () => {
  describe('disabled', () => {
    it('should have title', () => {
      expect(INTERVIEW_CONTEXT_TEXT.disabled.title).toBeDefined();
      expect(typeof INTERVIEW_CONTEXT_TEXT.disabled.title).toBe('string');
    });

    it('should have description', () => {
      expect(INTERVIEW_CONTEXT_TEXT.disabled.description).toBeDefined();
      expect(typeof INTERVIEW_CONTEXT_TEXT.disabled.description).toBe('string');
    });
  });

  describe('top-level properties', () => {
    it('should have expand text', () => {
      expect(INTERVIEW_CONTEXT_TEXT.expand).toBeDefined();
      expect(typeof INTERVIEW_CONTEXT_TEXT.expand).toBe('string');
    });

    it('should have collapse text', () => {
      expect(INTERVIEW_CONTEXT_TEXT.collapse).toBeDefined();
      expect(typeof INTERVIEW_CONTEXT_TEXT.collapse).toBe('string');
    });

    it('should have title', () => {
      expect(INTERVIEW_CONTEXT_TEXT.title).toBeDefined();
      expect(typeof INTERVIEW_CONTEXT_TEXT.title).toBe('string');
    });
  });

  describe('input', () => {
    it('should have titleLabel', () => {
      expect(INTERVIEW_CONTEXT_TEXT.input.titleLabel).toBeDefined();
      expect(typeof INTERVIEW_CONTEXT_TEXT.input.titleLabel).toBe('string');
    });

    it('should have titlePlaceholder', () => {
      expect(INTERVIEW_CONTEXT_TEXT.input.titlePlaceholder).toBeDefined();
      expect(typeof INTERVIEW_CONTEXT_TEXT.input.titlePlaceholder).toBe('string');
    });
  });

  describe('status', () => {
    it('should have all status keys', () => {
      expect(INTERVIEW_CONTEXT_TEXT.status.resume).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.status.job).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.status.extracted).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.status.notExtracted).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.status.extractFailed).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.status.pending).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.status.notUploaded).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.status.firstTokenLatency).toBeDefined();
    });
  });

  describe('resume', () => {
    it('should have title properties', () => {
      expect(INTERVIEW_CONTEXT_TEXT.resume.title).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.cardTitle).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.uploadLabel).toBeDefined();
    });

    it('should have structured empty state message', () => {
      expect(INTERVIEW_CONTEXT_TEXT.resume.emptyStructured).toBeDefined();
    });

    it('should have all action keys', () => {
      expect(INTERVIEW_CONTEXT_TEXT.resume.actions.stop).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.actions.reupload).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.actions.edit).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.actions.save).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.actions.cancelEdit).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.actions.cancel).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.actions.extract).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.actions.clear).toBeDefined();
    });

    it('should have all status keys', () => {
      expect(INTERVIEW_CONTEXT_TEXT.resume.status.extracting).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.status.waiting).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.status.parsing).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.status.uploaded).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.status.contentProvided).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.status.liveOutput).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.status.liveAnalysis).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.status.waitingEstimate).toBeDefined();
    });

    it('should have all uploader keys', () => {
      expect(INTERVIEW_CONTEXT_TEXT.resume.uploader.title).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.uploader.disabled).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.uploader.disabledHint).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.uploader.dropzone).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.uploader.clickUpload).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.uploader.supportedFormats).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.uploader.pasteLabel).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.resume.uploader.pastePlaceholder).toBeDefined();
    });
  });

  describe('job', () => {
    it('should have title properties', () => {
      expect(INTERVIEW_CONTEXT_TEXT.job.title).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.cardTitle).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.uploadLabel).toBeDefined();
    });

    it('should have structured empty state message', () => {
      expect(INTERVIEW_CONTEXT_TEXT.job.emptyStructured).toBeDefined();
    });

    it('should have all action keys', () => {
      expect(INTERVIEW_CONTEXT_TEXT.job.actions.stop).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.actions.reupload).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.actions.edit).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.actions.save).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.actions.cancelEdit).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.actions.cancel).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.actions.extract).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.actions.clear).toBeDefined();
    });

    it('should have all status keys', () => {
      expect(INTERVIEW_CONTEXT_TEXT.job.status.extracting).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.status.waiting).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.status.parsing).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.status.uploaded).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.status.contentProvided).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.status.liveOutput).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.status.liveAnalysis).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.status.waitingEstimate).toBeDefined();
    });

    it('should have all uploader keys', () => {
      expect(INTERVIEW_CONTEXT_TEXT.job.uploader.title).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.uploader.disabled).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.uploader.disabledHint).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.uploader.dropzone).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.uploader.clickUpload).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.uploader.supportedFormats).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.uploader.pasteLabel).toBeDefined();
      expect(INTERVIEW_CONTEXT_TEXT.job.uploader.pastePlaceholder).toBeDefined();
    });
  });

  describe('proxy behavior', () => {
    it('should return string values for leaf properties', () => {
      expect(typeof INTERVIEW_CONTEXT_TEXT.title).toBe('string');
      expect(typeof INTERVIEW_CONTEXT_TEXT.resume.title).toBe('string');
      expect(typeof INTERVIEW_CONTEXT_TEXT.job.actions.extract).toBe('string');
    });

    it('should return nested objects for intermediate properties', () => {
      expect(typeof INTERVIEW_CONTEXT_TEXT.resume).toBe('object');
      expect(typeof INTERVIEW_CONTEXT_TEXT.resume.actions).toBe('object');
      expect(typeof INTERVIEW_CONTEXT_TEXT.job.status).toBe('object');
    });
  });
});
