import { describe, expect, it, vi } from 'vitest';

import type { ActiveRequestContext } from '../aiRequestContext';
import { createAiRequestManager } from '../aiRequestManager';

describe('aiRequestManager', () => {
  it('supersedes only the previous request within the same scope', () => {
    const abortA = vi.fn();
    const abortB = vi.fn();
    const previousContext = {
      cancelReason: undefined,
    } as ActiveRequestContext;
    const manager = createAiRequestManager({
      requestsByScope: {
        'answer:session-a': {
          controller: { abort: abortA } as unknown as AbortController,
          requestContext: previousContext,
        },
        'extract:session-a': {
          controller: { abort: abortB } as unknown as AbortController,
          requestContext: null,
        },
      },
    });

    manager.prepareRequest({
      scopeKey: 'answer:session-a',
      cancelPolicy: 'supersede',
    });

    expect(abortA).toHaveBeenCalledOnce();
    expect(abortB).not.toHaveBeenCalled();
    expect(previousContext.cancelReason).toBe('superseded');
  });

  it('cancels only the targeted scoped request', () => {
    const abortA = vi.fn();
    const abortB = vi.fn();
    const manager = createAiRequestManager({
      latestScopeKey: 'answer:session-a',
      requestsByScope: {
        'answer:session-a': {
          controller: { abort: abortA } as unknown as AbortController,
          requestContext: {
            cancelReason: undefined,
          } as ActiveRequestContext,
        },
        'extract:session-a': {
          controller: { abort: abortB } as unknown as AbortController,
          requestContext: {
            cancelReason: undefined,
          } as ActiveRequestContext,
        },
      },
    });

    manager.cancelRequest({
      scopeKey: 'extract:session-a',
      reason: 'user_interrupt',
    });

    expect(abortA).not.toHaveBeenCalled();
    expect(abortB).toHaveBeenCalledOnce();
    expect(
      manager.getMutableState().requestsByScope?.['extract:session-a']
        ?.requestContext?.cancelReason
    ).toBe('user_interrupt');
  });

  it('stores scoped request context without compatibility fields', () => {
    const manager = createAiRequestManager();
    const requestRecord = manager.prepareRequest({
      scopeKey: 'answer:session-a',
    });
    const requestContext = {
      usageIntentId: 'intent-1',
      traceId: 'trace-1',
      provider: 'openai',
      providerType: 'LLM',
      providerId: 'openai',
      operation: 'generate_answer',
      mode: 'direct',
      clientTraceId: 'client-1',
      requestDigest: 'digest-1',
    } satisfies ActiveRequestContext;

    manager.setRequestContext({
      requestRecord,
      requestContext,
    });

    expect(manager.getRequest('answer:session-a')?.requestContext).toBe(
      requestContext
    );
    expect(manager.getLatestScopeKey()).toBe('answer:session-a');
    expect(manager.getMutableState()).not.toHaveProperty(
      'activeController'
    );
    expect(manager.getMutableState()).not.toHaveProperty(
      'activeRequestContext'
    );
    expect(manager.getMutableState()).not.toHaveProperty('activeScopeKey');
  });

  it('keeps an old request context isolated after a newer request takes the same scope', () => {
    const manager = createAiRequestManager();
    const requestA = manager.prepareRequest({
      scopeKey: 'interview-context-resume:session-1',
    });
    const contextA = {
      usageIntentId: 'intent-a',
      traceId: 'trace-a',
    } as ActiveRequestContext;

    manager.setRequestContext({
      requestRecord: requestA,
      requestContext: contextA,
    });

    const requestB = manager.prepareRequest({
      scopeKey: 'interview-context-resume:session-1',
    });
    const contextB = {
      usageIntentId: 'intent-b',
      traceId: 'trace-b',
    } as ActiveRequestContext;
    manager.setRequestContext({
      requestRecord: requestB,
      requestContext: contextB,
    });

    // 旧请求 A 收到晚到的 cleanup 时，不能清理当前请求 B。
    manager.clearRequestContext(requestA);

    expect(manager.getRequest('interview-context-resume:session-1')).toBe(
      requestB
    );
    expect(requestB.requestContext).toBe(contextB);
    expect(requestA.requestContext).toBe(contextA);
  });

  it('aborts the real controller and preserves cancellation before billing context creation', () => {
    const manager = createAiRequestManager();
    const requestRecord = manager.prepareRequest({
      scopeKey: 'interview-context-resume:session-1',
    });

    manager.cancelRequest({
      scopeKey: 'interview-context-resume:session-1',
      reason: 'user_interrupt',
    });

    expect(requestRecord.controller.signal.aborted).toBe(true);

    // Server reserve 可能晚于取消完成，取消原因仍必须传给计费上下文。
    const requestContext = {
      usageIntentId: 'intent-cancelled',
      traceId: 'trace-cancelled',
    } as ActiveRequestContext;
    manager.setRequestContext({
      requestRecord,
      requestContext,
    });

    expect(requestContext.cancelReason).toBe('user_interrupt');
  });

  it('终态清理会释放当前请求记录和最近作用域', () => {
    const manager = createAiRequestManager();
    const requestRecord = manager.prepareRequest({
      scopeKey: 'cleanup:session-a',
    });

    manager.releaseRequest(requestRecord);

    expect(manager.getRequest('cleanup:session-a')).toBeUndefined();
    expect(manager.getLatestScopeKey()).toBeNull();
  });

  it('旧请求释放时不会误删同一作用域的新请求', () => {
    const manager = createAiRequestManager();
    const requestA = manager.prepareRequest({
      scopeKey: 'cleanup:session-a',
    });
    const requestB = manager.prepareRequest({
      scopeKey: 'cleanup:session-a',
    });

    // 中文：旧请求的 finally 可能晚于新请求，清理必须按对象身份判断。
    manager.releaseRequest(requestA);

    expect(manager.getRequest('cleanup:session-a')).toBe(requestB);
    expect(manager.getLatestScopeKey()).toBe('cleanup:session-a');
  });
});
