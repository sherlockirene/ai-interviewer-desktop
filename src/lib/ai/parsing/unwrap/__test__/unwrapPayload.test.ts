/**
 * Unit tests for the shared resume/job payload unwrap engine.
 */

import { describe, expect, it } from 'vitest';

import {
  type UnwrapPayloadOptions,
  unwrapPayload,
} from '../unwrapPayload';

describe('unwrapPayload', () => {
  it('rejects removed qa and extraction modes at the type boundary', () => {
    // @ts-expect-error 中文注释：旧基础执行模式不应再进入上下文解析器。
    const legacyQaOptions: UnwrapPayloadOptions = { mode: 'qa' };
    const legacyExtractionOptions: UnwrapPayloadOptions = {
      // @ts-expect-error 中文注释：旧基础执行模式不应再进入上下文解析器。
      mode: 'extraction',
    };

    expect([legacyQaOptions.mode, legacyExtractionOptions.mode]).toEqual([
      'qa',
      'extraction',
    ]);
  });

  it('unwraps recursively through extractedInfo wrappers', () => {
    const input = {
      extractedInfo: {
        extractedInfo: {
          position: '工程师',
        },
      },
    };

    const out = unwrapPayload(input, { mode: 'resume' });

    expect(out.data).toEqual({ position: '工程师' });
    expect(out.depth).toBe(2);
    expect(out.path).toEqual(['extractedInfo', 'extractedInfo']);
  });

  it('unwraps prioritized wrapper chain across payload and data', () => {
    const input = {
      payload: {
        data: {
          extractedInfo: {
            company: '极光科技',
          },
        },
      },
    };

    const out = unwrapPayload(input, { mode: 'resume' });

    expect(out.data).toEqual({ company: '极光科技' });
    expect(out.depth).toBe(3);
    expect(out.path).toEqual(['payload', 'data', 'extractedInfo']);
  });

  it('unwraps mode-specific resume and job wrappers', () => {
    const resumeOut = unwrapPayload(
      {
        data: {
          resume: {
            name: '张三',
          },
        },
      },
      { mode: 'resume' }
    );
    const jobOut = unwrapPayload(
      {
        payload: {
          job: {
            position: '工业软件工程师',
          },
        },
      },
      { mode: 'job' }
    );

    expect(resumeOut.data).toEqual({ name: '张三' });
    expect(resumeOut.path).toEqual(['data', 'resume']);
    expect(jobOut.data).toEqual({ position: '工业软件工程师' });
    expect(jobOut.path).toEqual(['payload', 'job']);
  });

  it('falls back to guarded single-child object unwrap', () => {
    const out = unwrapPayload(
      {
        result: {
          extractedInfo: {
            skills: ['TypeScript'],
          },
        },
      },
      { mode: 'resume' }
    );

    expect(out.data).toEqual({ skills: ['TypeScript'] });
    expect(out.path).toEqual(['result', 'extractedInfo']);
  });

  it('keeps mixed payload structures instead of unwrapping the only object child', () => {
    const input = {
      name: '张三',
      details: {
        skills: ['TS'],
      },
    };

    const out = unwrapPayload(input, { mode: 'resume' });

    expect(out.data).toEqual(input);
    expect(out.path).toEqual([]);
  });

  it('stops at max depth to avoid infinite recursion', () => {
    const input: Record<string, unknown> = {
      extractedInfo: {
        extractedInfo: {
          extractedInfo: {
            name: '过深数据',
          },
        },
      },
    };

    const out = unwrapPayload(input, {
      mode: 'resume',
      maxDepth: 2,
    });

    expect(out.data).toEqual((input.extractedInfo as Record<string, unknown>).extractedInfo);
    expect(out.depth).toBe(2);
    expect(out.truncated).toBe(true);
  });

  it('stops when encountering a previously seen object', () => {
    const loop: Record<string, unknown> = {};
    loop.payload = loop;

    const out = unwrapPayload(loop, { mode: 'resume' });

    expect(out.data).toBe(loop);
    expect(out.path).toEqual([]);
    expect(out.truncated).toBe(true);
  });
});
