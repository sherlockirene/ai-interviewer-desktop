// @vitest-environment jsdom
// Unit tests for AnswerArea rendering of summary and key points.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';

import { createAiTaskPresentationRegistry } from 'renderer/application/flows/ai/aiTaskPresentationStore';
import { AiTaskAnswerArea, AnswerArea } from 'renderer/features/interview/ui';
import { ANSWER_AREA_TEXT } from 'renderer/features/interview/ui/answerArea/answerAreaText';

describe('AnswerArea', () => {
  it('只在当前答案叶子消费本请求快照，静态无关区域不重新执行', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    const presentationRegistry = createAiTaskPresentationRegistry();
    const scope = {
      sessionId: 'session-answer-isolation',
      taskType: 'interview-answer',
      target: 'card',
      cardId: 'card-answer-isolation',
      requestId: 'answer-request-1',
    } as const;
    const unrelatedRender = vi.fn();

    function UnrelatedRegion() {
      unrelatedRender();
      return <div data-testid="unrelated-region">静态区域</div>;
    }

    act(() => {
      root.render(
        <>
          <AiTaskAnswerArea
            aiStatus="streaming"
            presentationScope={scope}
            presentationRegistry={presentationRegistry}
            streamState={{
              phase: 'streaming',
              partialAnswer: {
                summary: '',
                keyPoints: [],
                explanation: '',
                fieldStatus: {
                  summary: 'pending',
                  keyPoints: 'pending',
                  explanation: 'pending',
                },
              },
              deltaCount: 0,
            }}
          />
          <UnrelatedRegion />
        </>
      );
    });

    const store = presentationRegistry.getOrCreate(scope);
    act(() => {
      store.publish({
        scope,
        phase: 'streaming',
        rawText: '当前请求原始增量',
        result: {
          summary: '当前请求的流式摘要',
          keyPoints: ['当前请求的关键点'],
          explanation: '',
          fieldStatus: {
            summary: 'streaming',
            keyPoints: 'streaming',
            explanation: 'pending',
          },
        },
      });
    });

    expect(container.textContent).toContain('当前请求的流式摘要');
    expect(unrelatedRender).toHaveBeenCalledTimes(1);

    act(() => {
      root.unmount();
    });
  });

  it('没有父级流状态时也能直接展示作用域快照中的有效增量', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    const presentationRegistry = createAiTaskPresentationRegistry();
    const scope = {
      /** 中文：当前回答所属的面试会话。 */
      sessionId: 'session-answer-leaf-only',
      /** 中文：当前叶子展示的任务类型。 */
      taskType: 'interview-answer',
      /** 中文：当前任务针对单张问题卡片。 */
      target: 'card',
      /** 中文：当前回答所属的问题卡片。 */
      cardId: 'card-answer-leaf-only',
      /** 中文：当前流式请求的唯一编号。 */
      requestId: 'answer-request-leaf-only',
    } as const;

    act(() => {
      root.render(
        <AiTaskAnswerArea
          aiStatus="streaming"
          presentationScope={scope}
          presentationRegistry={presentationRegistry}
        />
      );
    });

    const store = presentationRegistry.getOrCreate(scope);
    act(() => {
      store.publish({
        scope,
        phase: 'streaming',
        rawText: '当前请求原始增量',
        result: {
          summary: '没有父级流状态也应显示的摘要',
          keyPoints: ['没有父级流状态也应显示的关键点'],
          explanation: '',
          fieldStatus: {
            summary: 'streaming',
            keyPoints: 'streaming',
            explanation: 'pending',
          },
        },
      });
    });

    expect(container.textContent).toContain(
      '没有父级流状态也应显示的摘要'
    );
    expect(container.textContent).toContain(
      '没有父级流状态也应显示的关键点'
    );

    act(() => {
      root.unmount();
    });
  });

  it('renders summary and key points when AI is generated', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="completed"
        answer={{
          summary: 'Use **caching** to reduce latency.',
          keyPoints: ['Add a `CDN` layer.', 'Cache database queries.'],
          explanation: 'Caching reduces repeated work.',
        }}
      />
    );

    expect(html).toContain(ANSWER_AREA_TEXT.summary);
    expect(html).toContain('<strong>caching</strong>');
    expect(html).toContain(ANSWER_AREA_TEXT.keyPoints);
    expect(html).toContain('Add a');
    expect(html).toContain('CDN');
  });

  it('将长期记忆降级状态收在答案卡片底部 token 用量区域', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="completed"
        surfaceVariant="qa-card"
        answer={{
          summary: '基于当前问题生成的回答',
          keyPoints: ['核心结论'],
          explanation: '',
          memorySearchStatus: 'degraded',
          finalTokenUsage: { input: 128, output: 64 },
        }}
      />
    );

    const rendered = document.createElement('div');
    rendered.innerHTML = html;
    const usageFooter = rendered.querySelector(
      '[data-testid="token-usage-display"]'
    );
    const degradedStatus = rendered.querySelector(
      '[data-testid="answer-area-memory-search-degraded"]'
    );

    expect(usageFooter?.contains(degradedStatus)).toBe(true);
    expect(degradedStatus?.textContent).toContain(
      ANSWER_AREA_TEXT.qa.memorySearchDegraded
    );
    expect(html).toContain('基于当前问题生成的回答');
  });

  it('没有 token 用量时仍在答案底部显示长期记忆降级状态', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="completed"
        surfaceVariant="qa-card"
        answer={{
          summary: '仍保留当前问题生成的回答',
          keyPoints: ['当前问题的结论'],
          explanation: '',
          memorySearchStatus: 'degraded',
        }}
      />
    );

    const rendered = document.createElement('div');
    rendered.innerHTML = html;
    const usageFooter = rendered.querySelector(
      '[data-testid="token-usage-display"]'
    );

    expect(usageFooter).toBeTruthy();
    expect(
      usageFooter?.querySelector(
        '[data-testid="answer-area-memory-search-degraded"]'
      )?.textContent
    ).toContain(ANSWER_AREA_TEXT.qa.memorySearchDegraded);
  });

  it('回答持久化失败时保留正文并显示局部未保存提示', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="completed"
        persistenceFailed={true}
        answer={{
          summary: '已经生成的回答',
          keyPoints: ['有效内容'],
          explanation: '',
        }}
      />
    );

    expect(html).toContain('已经生成的回答');
    expect(html).toContain(ANSWER_AREA_TEXT.notSaved);
  });

  it('QA 部分失败时保留有效正文并显示中断提示', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="failed"
        surfaceVariant="qa-card"
        answer={{
          summary: '中断前已经生成的摘要',
          keyPoints: ['中断前已经生成的要点'],
          explanation: '',
        }}
        errorLabel="请求已中断"
        errorDetail="已保留当前可用内容。"
      />
    );

    expect(html).toContain('中断前已经生成的摘要');
    expect(html).toContain('中断前已经生成的要点');
    expect(html).toContain('data-testid="answer-area-partial-failure"');
    expect(html).not.toContain('请求已中断');
  });

  it('QA 失败时只有流式快照正文也不能被错误态覆盖', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="failed"
        surfaceVariant="qa-card"
        streamState={{
          phase: 'cancelled_partial',
          partialAnswer: {
            summary: '仅存在于流式快照的摘要',
            keyPoints: ['仅存在于流式快照的要点'],
            explanation: '',
            fieldStatus: {
              summary: 'done',
              keyPoints: 'done',
              explanation: 'pending',
            },
          },
          deltaCount: 4,
        }}
      />
    );

    expect(html).toContain('仅存在于流式快照的摘要');
    expect(html).toContain('仅存在于流式快照的要点');
    expect(html).toContain('data-testid="answer-area-partial-failure"');
  });

  it('QA 停止时保留流式正文并明确标记为部分回答', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="stopped"
        surfaceVariant="qa-card"
        streamState={{
          phase: 'cancelled_partial',
          partialAnswer: {
            summary: '停止前已经生成的摘要',
            keyPoints: [],
            explanation: '',
            fieldStatus: {
              summary: 'done',
              keyPoints: 'pending',
              explanation: 'pending',
            },
          },
          deltaCount: 2,
        }}
      />
    );

    expect(html).toContain('停止前已经生成的摘要');
    expect(html).toContain('data-testid="answer-area-partial-failure"');
  });

  it('QA 答案区使用单卡视觉表面', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="completed"
        surfaceVariant="qa-card"
        answer={{
          summary: 'QA 摘要',
          keyPoints: [],
          explanation: '',
        }}
      />
    );

    expect(html).toContain('data-answer-area-surface="qa-card"');
    const qaSurface = html.match(
      /<section[^>]*data-answer-area-surface="qa-card"[^>]*>/
    )?.[0];

    expect(qaSurface).toBeDefined();
    expect(qaSurface).not.toContain('border-t');
    expect(qaSurface).toContain('pt-3');
  });

  it('renders streamed partial content while streaming', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="streaming"
        streamState={{
          phase: 'streaming',
          partialAnswer: {
            summary: 'Streaming summary',
            keyPoints: ['Streaming key point'],
            explanation: 'Streaming explanation',
            fieldStatus: {
              summary: 'streaming',
              keyPoints: 'streaming',
              explanation: 'streaming',
            },
          },
          deltaCount: 1,
        }}
      />
    );

    expect(html).toContain(ANSWER_AREA_TEXT.stream.streaming);
    // Note: previewTitle was removed per user request to reduce UI clutter
    expect(html).toContain('Streaming summary');
    expect(html).toContain('Streaming key point');
    expect(html).toContain(ANSWER_AREA_TEXT.stream.field.streaming);
  });

  it('renders fallback messaging when stream switches to batch mode', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="streaming"
        streamState={{
          phase: 'fallback_batch',
          partialAnswer: {
            summary: 'Fallback summary',
            keyPoints: [],
            explanation: '',
            fieldStatus: {
              summary: 'done',
              keyPoints: 'done',
              explanation: 'pending',
            },
          },
          deltaCount: 1,
          fallbackReason: 'stream_failed',
        }}
      />
    );

    expect(html).toContain(ANSWER_AREA_TEXT.stream.fallbackBatch);
    expect(html).toContain(ANSWER_AREA_TEXT.stream.fallbackHint);
    expect(html).toContain('Fallback summary');
  });

  it('renders connecting state instead of skeleton when requesting has no stream', () => {
    const html = renderToString(<AnswerArea aiStatus="requesting" />);

    expect(html).toContain(ANSWER_AREA_TEXT.stream.starting);
    expect(html).toContain(ANSWER_AREA_TEXT.stream.waiting);
  });

  it('QA 等待区不创建嵌套回答卡表面', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="streaming"
        surfaceVariant="qa-card"
        streamState={{
          phase: 'streaming',
          partialAnswer: {
            summary: '正在生成的摘要',
            keyPoints: [],
            explanation: '',
            fieldStatus: {
              summary: 'streaming',
              keyPoints: 'pending',
              explanation: 'pending',
            },
          },
          deltaCount: 1,
        }}
      />
    );

    expect(html).toContain('data-answer-area-awaiting-surface="qa-card"');
    expect(html).not.toContain('rounded-xl bg-zinc-900/35');
  });

  it('renders explanation live section when explanation stream arrives', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="streaming"
        streamState={{
          phase: 'streaming',
          partialAnswer: {
            summary: 'Done summary',
            keyPoints: ['One point'],
            explanation: 'Partial explanation body',
            fieldStatus: {
              summary: 'done',
              keyPoints: 'done',
              explanation: 'streaming',
            },
          },
          deltaCount: 1,
        }}
      />
    );

    expect(html).toContain(ANSWER_AREA_TEXT.explanation.heading);
    expect(html).toContain('Partial explanation body');
  });

  it('renders explanation section without nested card container in completed state', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="completed"
        defaultExplanationOpen={true}
        answer={{
          summary: 'Summary text',
          keyPoints: ['Point A'],
          explanation: 'Explanation text',
        }}
      />
    );

    expect(html).toContain(ANSWER_AREA_TEXT.explanation.heading);
    expect(html).toContain('Explanation text');
    expect(html.includes('bg-zinc-800/55')).toBe(false);
    expect(html.includes('rounded-xl bg-zinc')).toBe(false);
  });

  it('renders error state when AI failed', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="failed"
        errorLabel="Generation failed"
        errorDetail="Network error occurred"
      />
    );

    expect(html).toContain('Generation failed');
    expect(html).toContain('Network error occurred');
  });

  it('renders result when AI is stopped', () => {
    const html = renderToString(
      <AnswerArea
        aiStatus="stopped"
        answer={{
          summary: 'Partial summary',
          keyPoints: ['Point A'],
          explanation: 'Partial explanation',
        }}
      />
    );

    expect(html).toContain(ANSWER_AREA_TEXT.summary);
    expect(html).toContain('Partial summary');
  });

  it('renders result when AI is idle', () => {
    const html = renderToString(<AnswerArea aiStatus="idle" />);

    // Should render empty result state
    expect(html).toContain(ANSWER_AREA_TEXT.summary);
  });
});
