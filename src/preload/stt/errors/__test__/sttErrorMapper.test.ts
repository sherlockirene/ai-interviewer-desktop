// Unit tests for preload STT capture error normalization.
import { describe, expect, it } from 'vitest';
import { mapCaptureError } from '../errorMapper';

describe('mapCaptureError', () => {
  it('maps permission errors to permission_denied with capture reason', () => {
    const error = new Error('Permission denied by system');
    const mapped = mapCaptureError(error);
    expect(mapped).toEqual({
      code: 'permission_denied',
      reason: 'capture_permission_denied',
    });
  });

  it('maps no desktop source errors to capture_no_source', () => {
    const error = new Error('No desktop sources available for audio capture');
    const mapped = mapCaptureError(error);
    expect(mapped).toEqual({
      code: 'retryable',
      reason: 'capture_no_source',
    });
  });

  it('maps unavailable errors to capture_unavailable', () => {
    const error = new Error('System audio capture unavailable');
    const mapped = mapCaptureError(error);
    expect(mapped).toEqual({
      code: 'retryable',
      reason: 'capture_unavailable',
    });
  });

  it('maps unknown errors to capture_unknown', () => {
    const mapped = mapCaptureError({ unknown: true });
    expect(mapped).toEqual({
      code: 'retryable',
      reason: 'capture_unknown',
    });
  });

  it('maps non-Error DOMException-like objects by name', () => {
    const mapped = mapCaptureError({
      name: 'NotReadableError',
      message: 'Could not start audio source',
    });
    expect(mapped).toEqual({
      code: 'retryable',
      reason: 'capture_not_readable',
    });
  });

  it('maps string failures with denied keyword to permission denied', () => {
    const mapped = mapCaptureError('Permission denied');
    expect(mapped).toEqual({
      code: 'permission_denied',
      reason: 'capture_permission_denied',
    });
  });

  it('maps serialized object failures from desktop capture to start_failed', () => {
    const mapped = mapCaptureError({
      operation: 'getDisplayMedia',
      detail: 'unsupported in current context',
    });
    expect(mapped).toEqual({
      code: 'retryable',
      reason: 'capture_start_failed',
    });
  });
});
