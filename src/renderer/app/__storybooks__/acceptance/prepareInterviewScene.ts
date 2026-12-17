// 中文：用正式界面操作准备工作台目标态，不生成替代视觉。
import {
  ACCEPTANCE_DOCUMENT_OCR_TEXT,
  createAcceptanceDocumentImage,
} from 'renderer/dev/storybook/fixtures/acceptanceDocumentImage';
import { ENGLISH_REPLAY_SESSION } from 'renderer/dev/storybook/fixtures/englishReplayFixture';
import type { FullApplicationAcceptanceScenario } from 'renderer/dev/storybook/fullApplicationAcceptanceScenarios';
import { DEMO_SESSIONS } from 'renderer/features/demoData/sessions';
import { expect, userEvent, waitFor, within } from 'storybook/test';

/** 中文：进入既有七种工作台场景并检查生产反馈，正常态最终保持空闲。 */
export async function prepareInterviewScene(
  /** 中文：当前 iframe 的应用根。 */ canvasElement: HTMLElement,
  /** 中文：内存桥接运行态。 */ scenario: FullApplicationAcceptanceScenario,
  /** 中文：由正式设置控制的明暗模式。 */ mode: string,
  /** 当前 Full Application 的演示资料语言。 */ language:
    | 'zh-CN'
    | 'en' = 'zh-CN'
) {
  const canvas = within(canvasElement);
  await canvas.findByTestId('replay-sidebar');
  await expect(document.documentElement.dataset.themeMode).toBe(
    mode === 'light' ? 'light' : 'dark'
  );
  if (scenario === 'replay-empty') {
    /** 中文：空列表夹具从空会话结果开始，直接验证目标状态。 */
    await expect(
      await canvas.findByText(/暂无面试记录|No interviews yet\./)
    ).toBeInTheDocument();
    await expect(
      await canvas.findByTestId('interview-empty-guide')
    ).toBeInTheDocument();
    return;
  }

  if (scenario === 'replay-load-failed') {
    await expect(
      await canvas.findByTestId('session-load-error')
    ).toBeInTheDocument();
    await expect(
      await canvas.findByTestId('session-load-retry')
    ).toBeInTheDocument();
    await expect(
      canvas.queryByText(/暂无面试记录|No interviews yet\./)
    ).not.toBeInTheDocument();
    return;
  }

  if (scenario === 'mock-interview') {
    await userEvent.click(
      await canvas.findByRole('button', { name: /模拟面试 · 后端开发/ })
    );
    await expect(
      await canvas.findByTestId('mock-interview-preparation')
    ).toBeInTheDocument();
    return;
  }

  const selectedDemoTitle =
    language === 'en'
      ? ENGLISH_REPLAY_SESSION.session.title
      : DEMO_SESSIONS.at(-1)?.session.title;
  if (!selectedDemoTitle) throw new Error('完整应用验收需要至少一个示例会话');
  await expect(await canvas.findByText(selectedDemoTitle)).toBeInTheDocument();
  /** 中文：用正式侧栏交互选中完整演示会话，初次打开即覆盖单题与整轮复盘。 */
  await userEvent.click(
    await canvas.findByRole('button', {
      name:
        language === 'en'
          ? /\[Full Demo\] Platform B · Backend Engineer/
          : /\[完整示例\] 某B - 后端工程师/,
    })
  );

  if (scenario === 'memory-search-degraded') {
    await userEvent.type(
      await canvas.findByTestId('pending-question-textarea'),
      '长期记忆检索失败时，当前问题还能否正常回答？'
    );
    await userEvent.click(await canvas.findByTestId('send-button'));
    await expect(
      await canvas.findByText('长期记忆检索失败时，仍可使用当前问题生成回答。')
    ).toBeInTheDocument();
    await expect(
      await canvas.findByTestId('answer-area-memory-search-degraded')
    ).toBeInTheDocument();
    const degradedStatus = await canvas.findByTestId(
      'answer-area-memory-search-degraded'
    );
    await expect(
      degradedStatus.closest('[data-testid="token-usage-display"]')
    ).not.toBeNull();
    await expect(
      canvasElement.querySelectorAll(
        '[data-testid="answer-area-memory-search-degraded"]'
      )
    ).toHaveLength(1);
    await expect(
      canvasElement.querySelector(
        '[data-testid="notification-banner-item"], [data-testid="notification-toast-item"]'
      )
    ).toBeNull();
    await userEvent.click(
      await canvas.findByRole('button', { name: /打开通知/ })
    );
    const notificationDialog = await canvas.findByRole('dialog', {
      name: '通知',
    });
    await expect(notificationDialog).toHaveTextContent(
      /本次请求未能检索长期记忆。|Long-term memory could not be retrieved for this request\./
    );
    await userEvent.click(
      await within(notificationDialog).findByRole('button', {
        name: '关闭通知',
      })
    );
    return;
  }

  if (scenario === 'context-document-import') {
    const collapsedContext = canvasElement.querySelector<HTMLButtonElement>(
      '[data-testid="interview-context-panel"][data-collapsed="true"]'
    );
    if (collapsedContext) await userEvent.click(collapsedContext);
    await userEvent.click(await canvas.findByTestId('reupload-resume-raw'));
    await userEvent.click(await canvas.findByTestId('reupload-job-raw'));
    await waitFor(() =>
      expect(
        canvasElement.querySelector('[data-resume-uploader] input[type="file"]')
      ).not.toBeNull()
    );
    const resumeInput = canvasElement.querySelector<HTMLInputElement>(
      '[data-resume-uploader] input[type="file"]'
    );
    const jobInput = canvasElement.querySelector<HTMLInputElement>(
      '[data-job-uploader] input[type="file"]'
    );
    if (!resumeInput || !jobInput) {
      throw new Error('简历和岗位文件入口未显示');
    }
    /** 中文：有效图片经过正式 Worker 渲染；识别正文由隔离内存 OCR 桥提供。 */
    const pngBytes = createAcceptanceDocumentImage();
    await userEvent.upload(
      resumeInput,
      new File([pngBytes], 'acceptance-resume.png', { type: 'image/png' })
    );
    await userEvent.upload(
      jobInput,
      new File([pngBytes], 'acceptance-job.png', { type: 'image/png' })
    );
    await waitFor(() => {
      const previewCount = canvasElement.querySelectorAll(
        '[data-document-import-phase="preview"]'
      ).length;
      const resumeImported = canvasElement.querySelector(
        '[data-resume-uploader] textarea'
      );
      const jobImported = canvasElement.querySelector(
        '[data-job-uploader] textarea'
      );
      const resumeText = (resumeImported as HTMLTextAreaElement | null)?.value;
      const jobText = (jobImported as HTMLTextAreaElement | null)?.value;
      if (
        previewCount !== 2 ||
        !resumeText?.includes(ACCEPTANCE_DOCUMENT_OCR_TEXT) ||
        !jobText?.includes(ACCEPTANCE_DOCUMENT_OCR_TEXT)
      ) {
        const taskSummary = Array.from(
          canvasElement.querySelectorAll<HTMLElement>(
            '[data-document-import-phase]'
          )
        )
          .map(
            card =>
              `${card.dataset.documentImportPhase}:${card.textContent?.trim()}`
          )
          .join(' | ');
        throw new Error(
          `预期简历与岗位各完成本地 OCR 并写入草稿，实际预览数：${previewCount}；任务：${taskSummary || '无'}；草稿：resume=${Boolean(resumeText?.includes(ACCEPTANCE_DOCUMENT_OCR_TEXT))}, job=${Boolean(jobText?.includes(ACCEPTANCE_DOCUMENT_OCR_TEXT))}。`
        );
      }
    });
    await expect(
      canvasElement.querySelector('[data-document-import-phase="waiting_ocr"]')
    ).toBeNull();
    return;
  }

  if (scenario === 'stt-long-running' || scenario === 'stt-sentence-capture') {
    await userEvent.click(await canvas.findByTestId('stt-button'));
    if (scenario === 'stt-long-running') {
      const partial = await canvas.findByTestId('pending-stt-inline-partial');
      await waitFor(() => expect(partial.textContent).toContain('RTO 与 RPO'));
    } else {
      const transcript = await canvas.findByTestId(
        'pending-stt-inline-partial'
      );
      await waitFor(() => expect(transcript.textContent).toContain('突发超时'));
      const capturePanel = await canvas.findByTestId(
        'pending-stt-capture-panel'
      );
      await expect(capturePanel).toBeInTheDocument();
      await expect(
        canvas.queryByTestId('pending-stt-panel')
      ).not.toBeInTheDocument();
      await expect(capturePanel).toBeInTheDocument();
    }
    return;
  }

  if (scenario === 'ai-unavailable') {
    await userEvent.type(
      await canvas.findByTestId('pending-question-textarea'),
      '验证 AI Provider 不可用时的反馈'
    );
    await userEvent.click(await canvas.findByTestId('send-button'));
    await waitFor(() => {
      const feedback = canvasElement.querySelector(
        '[data-testid="notification-banner-item"], [data-testid="notification-toast-item"]'
      );
      if (!feedback) throw new Error('AI 异常通知尚未显示');
      expect(feedback.textContent).toMatch(/AI|Provider|服务|配置/);
    });
    return;
  }

  if (scenario === 'stt-permission-denied') {
    await userEvent.click(await canvas.findByTestId('audio-devices-toggle'));
    // 中文：设备浮层通过主题容器 Portal 渲染在应用根之外。
    const portal = within(canvasElement.ownerDocument.body);
    const permission = await portal.findByTestId(
      'audio-devices-remote-permission'
    );
    await expect(permission).toHaveAttribute(
      'data-permission-status',
      'needs_user_action'
    );
    await expect(
      await portal.findByTestId('audio-devices-remote-permission-action')
    ).toBeInTheDocument();
    const sttButton = await canvas.findByTestId('stt-button');
    await userEvent.click(sttButton);
    await waitFor(() => {
      const feedback = canvasElement.querySelector(
        '[data-testid="notification-banner-item"], [data-testid="notification-toast-item"]'
      );
      if (!feedback) throw new Error('STT 权限异常通知尚未显示');
      expect(feedback.textContent).toMatch(
        /系统音频采集需要屏幕录制权限|System audio capture requires screen recording permission/i
      );
    });
    return;
  }

  if (scenario === 'ocr-failure' || scenario === 'ocr-empty-result') {
    await userEvent.click(await canvas.findByTestId('screenshot-mode-ocr'));
    await userEvent.click(await canvas.findByTestId('screenshot-button'));
    if (scenario === 'ocr-empty-result') {
      const feedback = await canvas.findByTestId('pending-screenshot-feedback');
      await expect(feedback).toHaveTextContent(
        /未识别到文字|no text was recognized/
      );
    } else {
      await waitFor(() => {
        const notification = canvasElement.querySelector(
          '[data-testid="notification-banner-item"], [data-testid="notification-toast-item"]'
        );
        if (!notification) throw new Error('OCR 识别失败通知尚未显示');
        expect(notification.textContent).toMatch(/OCR|识别|recognition/i);
      });
    }
    return;
  }

  const singleCardReview = canvasElement.querySelector<HTMLElement>(
    '[data-card-review-card]'
  );
  if (!singleCardReview) throw new Error('完整应用验收需要单题复盘区');
  const profileTitle =
    language === 'en' ? 'Five-dimensional profile' : '五维能力轮廓';
  const sessionReviewTitle =
    language === 'en' ? 'Session review report' : '整轮复盘报告';
  const questionTrendTitle =
    language === 'en' ? 'Question-by-question trend' : '逐题趋势';
  await expect(
    await within(singleCardReview).findByText(profileTitle)
  ).toBeInTheDocument();
  await expect(await canvas.findByText(sessionReviewTitle)).toBeInTheDocument();
  await expect(await canvas.findByText(questionTrendTitle)).toBeInTheDocument();
  if (language === 'en' && scenario === 'normal') {
    const chineseCopy = (canvasElement.textContent ?? '').match(
      /[^\s]{0,24}[\u3400-\u9fff][^\s]{0,24}/g
    );
    await expect(chineseCopy?.slice(0, 8) ?? []).toEqual([]);
  }

  /** 中文：正常验收需真实点击正式 STT 控件并验证内存桥接进入监听。 */
  const sttButton = await canvas.findByTestId('stt-button');
  const idleLabel = sttButton.getAttribute('aria-label');
  await userEvent.click(sttButton);
  await waitFor(() => {
    expect(sttButton.getAttribute('aria-label')).not.toBe(idleLabel);
  });
  await userEvent.click(sttButton);
  await waitFor(() => {
    expect(sttButton.getAttribute('aria-label')).toBe(idleLabel);
  });
}
