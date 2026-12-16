// @vitest-environment jsdom
// 验证生产组件树中不同 AI 请求作用域的渲染边界彼此隔离。

import { Profiler, act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { AiTaskPresentationScope } from 'renderer/application/flows/ai/aiTaskPresentationStore';
import { getAiTaskPresentationRegistry } from 'renderer/application/flows/ai/aiTaskPresentationStore';
import { AiTaskAnswerArea } from 'renderer/features/interview/ui/AnswerArea';
import { JobContextCard } from 'renderer/features/interview/ui/interviewContext/JobContextCard';
import { ResumeContextCard } from 'renderer/features/interview/ui/interviewContext/ResumeContextCard';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
});

describe('AI task scoped presentation production tree', () => {
  it('QA 流式快照更新时不重新执行简历和岗位生产卡片', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    const registry = getAiTaskPresentationRegistry();
    const resumeScope: AiTaskPresentationScope = {
      /** 中文：简历卡片所属的面试会话。 */
      sessionId: 'production-tree-session',
      /** 中文：当前卡片对应的任务类型。 */
      taskType: 'interview-context-resume',
      /** 中文：当前任务目标是简历上下文。 */
      target: 'resume',
      /** 中文：当前简历请求的唯一编号。 */
      requestId: 'production-tree-resume-request',
    };
    const jobScope: AiTaskPresentationScope = {
      /** 中文：岗位卡片与简历卡片可以属于同一会话。 */
      sessionId: 'production-tree-session',
      /** 中文：当前卡片对应的任务类型。 */
      taskType: 'interview-context-job',
      /** 中文：当前任务目标是岗位上下文。 */
      target: 'job',
      /** 中文：当前岗位请求的唯一编号。 */
      requestId: 'production-tree-job-request',
    };
    const qaScope: AiTaskPresentationScope = {
      /** 中文：QA 与上下文提取可以并行属于同一会话。 */
      sessionId: 'production-tree-session',
      /** 中文：当前卡片对应的任务类型。 */
      taskType: 'interview-answer',
      /** 中文：当前任务目标是问题卡片。 */
      target: 'card',
      /** 中文：当前 QA 请求关联的问题卡片。 */
      cardId: 'production-tree-card',
      /** 中文：当前 QA 请求的唯一编号。 */
      requestId: 'production-tree-qa-request',
    };

    // 中文：Profiler 只记录各生产子树的提交次数，不改变组件实现或订阅方式。
    const renderCounts = {
      resume: 0,
      job: 0,
      qa: 0,
    };
    const onResumeRender = () => {
      renderCounts.resume += 1;
    };
    const onJobRender = () => {
      renderCounts.job += 1;
    };
    const onQaRender = () => {
      renderCounts.qa += 1;
    };

    const ProductionTree = () => (
      <main>
        <Profiler id="resume-context" onRender={onResumeRender}>
          <ResumeContextCard
            resume={{ rawText: '简历原文', extractedInfo: {} }}
            isRawEditing={true}
            isLoading={true}
            presentationScope={resumeScope}
          />
        </Profiler>
        <Profiler id="job-context" onRender={onJobRender}>
          <JobContextCard
            job={{ rawText: '岗位原文', extractedInfo: {} }}
            isRawEditing={true}
            isLoading={true}
            presentationScope={jobScope}
          />
        </Profiler>
        <Profiler id="qa-answer" onRender={onQaRender}>
          <AiTaskAnswerArea
            aiStatus="streaming"
            presentationScope={qaScope}
            presentationRegistry={registry}
          />
        </Profiler>
      </main>
    );

    act(() => {
      root.render(<ProductionTree />);
    });
    const initialCounts = { ...renderCounts };
    const qaStore = registry.getOrCreate(qaScope);

    act(() => {
      qaStore.publish({
        scope: qaScope,
        phase: 'streaming',
        rawText: 'QA 原始增量',
        result: {
          summary: 'QA 当前流式摘要',
          keyPoints: ['QA 当前关键点'],
          explanation: '',
          fieldStatus: {
            summary: 'streaming',
            keyPoints: 'streaming',
            explanation: 'pending',
          },
        },
      });
    });

    expect(container.textContent).toContain('QA 当前流式摘要');
    expect(renderCounts.resume).toBe(initialCounts.resume);
    expect(renderCounts.job).toBe(initialCounts.job);
    expect(renderCounts.qa).toBeGreaterThan(initialCounts.qa);

    act(() => {
      root.unmount();
    });
    registry.release(resumeScope);
    registry.release(jobScope);
    registry.release(qaScope);
    document.body.removeChild(container);
    mountedRoots.splice(mountedRoots.indexOf(root), 1);
  });
});
