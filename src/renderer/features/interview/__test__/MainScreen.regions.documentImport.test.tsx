// @vitest-environment jsdom
// 中文：正式主屏区域必须把两个资料槽位的文件入口与导入状态透传到生产面板。
import { act, createElement } from 'react';
import type { ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import type { InterviewContextPanelProps } from '../ui/interviewContext/InterviewContextPanel';
import { MainScreenContextRegion } from '../MainScreen.regions';

const capture = vi.hoisted(() => ({ props: undefined as InterviewContextPanelProps | undefined }));
vi.mock('../ui/interviewContext/InterviewContextPanel', () => ({
  InterviewContextPanel: (props: InterviewContextPanelProps) => { capture.props = props; return null; },
}));
vi.mock('../container', () => ({ MainScreenPanels: () => null }));
vi.mock('../ui', () => ({ InterviewReplayDetail: () => null }));

it('forwards both file callbacks and both import controls', () => {
  const onResumeFilesSelected = vi.fn();
  const onJobFilesSelected = vi.fn();
  const resumeDocumentImport = { state: { phase: 'parsing' as const, fileName: 'resume.pdf' } };
  const jobDocumentImport = { state: { phase: 'waiting_ocr' as const, fileName: 'job.png' } };
  const props = {
    sessionId: 'session-a', hasSelectedSession: true, interviewContextEnabled: true,
    collapsed: false, onToggleCollapse: vi.fn(),
    activeResumeRequestId: null, lastResumeRequestId: null,
    activeJobRequestId: null, lastJobRequestId: null,
    onResumeFilesSelected, onJobFilesSelected, resumeDocumentImport, jobDocumentImport,
  } as unknown as ComponentProps<typeof MainScreenContextRegion>;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    act(() => root.render(createElement(MainScreenContextRegion, props)));
    expect(capture.props?.onResumeFilesSelected).toBe(onResumeFilesSelected);
    expect(capture.props?.onJobFilesSelected).toBe(onJobFilesSelected);
    expect(capture.props?.resumeDocumentImport).toBe(resumeDocumentImport);
    expect(capture.props?.jobDocumentImport).toBe(jobDocumentImport);
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});
