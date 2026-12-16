// State calculation logic tests for interview context.

import { describe, it, expect } from 'vitest';
import {
  calculateExtractionState,
  type ExtractionStateInput,
} from '../interviewContextState';

describe('calculateExtractionState', () => {
  it('returns error state when status is error', () => {
    const input: ExtractionStateInput = {
      status: 'error',
      hasExtractedInfo: false,
      hasContent: false,
    };

    const result = calculateExtractionState(input);

    expect(result).toEqual({ label: 'error', tone: 'error' });
  });

  it('returns error state even when hasExtractedInfo is true', () => {
    const input: ExtractionStateInput = {
      status: 'error',
      hasExtractedInfo: true,
      hasContent: true,
    };

    const result = calculateExtractionState(input);

    expect(result).toEqual({ label: 'error', tone: 'error' });
  });

  it('returns extracted state when hasExtractedInfo is true', () => {
    const input: ExtractionStateInput = {
      status: 'success',
      hasExtractedInfo: true,
      hasContent: true,
    };

    const result = calculateExtractionState(input);

    expect(result).toEqual({ label: 'extracted', tone: 'success' });
  });

  it('returns extracted state even when status is idle but hasExtractedInfo', () => {
    const input: ExtractionStateInput = {
      status: 'idle',
      hasExtractedInfo: true,
      hasContent: false,
    };

    const result = calculateExtractionState(input);

    expect(result).toEqual({ label: 'extracted', tone: 'success' });
  });

  it('returns pending state when has content but not extracted', () => {
    const input: ExtractionStateInput = {
      status: 'idle',
      hasExtractedInfo: false,
      hasContent: true,
    };

    const result = calculateExtractionState(input);

    expect(result).toEqual({ label: 'pending', tone: 'neutral' });
  });

  it('returns pending state when loading but not yet extracted', () => {
    const input: ExtractionStateInput = {
      status: 'loading',
      hasExtractedInfo: false,
      hasContent: true,
    };

    const result = calculateExtractionState(input);

    expect(result).toEqual({ label: 'pending', tone: 'neutral' });
  });

  it('returns notUploaded state when no content and not extracted', () => {
    const input: ExtractionStateInput = {
      status: 'idle',
      hasExtractedInfo: false,
      hasContent: false,
    };

    const result = calculateExtractionState(input);

    expect(result).toEqual({ label: 'notUploaded', tone: 'neutral' });
  });

  it('returns notUploaded state when loading but no content', () => {
    const input: ExtractionStateInput = {
      status: 'loading',
      hasExtractedInfo: false,
      hasContent: false,
    };

    const result = calculateExtractionState(input);

    expect(result).toEqual({ label: 'notUploaded', tone: 'neutral' });
  });
});
