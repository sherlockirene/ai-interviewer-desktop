// Experimental comparison of selected states using production controls.
import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { ensureStorybookAppMock } from 'renderer/dev/storybook/ensureStorybookAppMock';
import {
  PendingQuestionEditor,
  type PendingQuestionEditorProps,
  type PendingScreenshotMode,
} from 'renderer/features/interview/ui/pendingQuestionPanel/PendingQuestionEditor';
import { InterviewReplayListFilters } from 'renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListFilters';
import './selectedStateComparison.css';

type SelectionTreatment = 'tint-outline' | 'raised-neutral' | 'solid-accent';

type SelectionTreatmentCopy = {
  /** 中文：样式仅属于实验 Story，不代表已选定正式方案。 */
  id: SelectionTreatment;
  /** 中文：实验方案的简短名称。 */
  title: string;
  /** 中文：准确说明当前方案如何表达选中状态。 */
  description: string;
};

const SELECTION_TREATMENTS: SelectionTreatmentCopy[] = [
  {
    id: 'tint-outline',
    title: '轻底色与清晰描边',
    description: '保留轻量底色，用主题色边界强化当前选择。',
  },
  {
    id: 'raised-neutral',
    title: '中性浮起面',
    description: '以浅浮起的中性表面和细微阴影表达选中。',
  },
  {
    id: 'solid-accent',
    title: '主题色实心',
    description: '使用主题强调色实心填充，提供最强辨识度。',
  },
];

const PENDING_EDITOR_TEXT: PendingQuestionEditorProps['text'] = {
  label: '待处理问题',
  placeholder: '编辑或粘贴待处理问题…',
  ariaLabel: '待处理问题输入框',
  sendAiRequestLabel: '发送 AI 请求',
  commitAndSendLabel: '提交并发送',
  screenshotLabel: '截取屏幕',
  directImageLabel: '直接发送图片',
  ocrThenAskLabel: 'OCR 后提问',
  reasoningModeLabel: '思考模式',
  localAudioCaptureLabel: '捕获己方音频',
  localAudioDeviceLabel: '己方音频设备',
  localAudioSelectDeviceLabel: '请选择麦克风',
  localAudioNoDeviceLabel: '暂无可用设备',
  localAudioPermissionChecking: '正在检查麦克风权限',
  localAudioPermissionReady: '麦克风权限已就绪',
  localAudioPermissionRequired: '需要麦克风权限',
  localAudioPermissionUnavailable: '麦克风不可用',
  localAudioPermissionRequest: '请求麦克风权限',
  localAudioPermissionOpenSettings: '打开系统设置',
  localAudioPermissionRetry: '重新检测',
  localAudioPermissionSwitchSource: '更换音频来源',
  localAudioPermissionStatusLabels: {
    checking: '检查中',
    needsVerification: '待验证',
    available: '已就绪',
    needsUserAction: '需要处理',
    unavailable: '不可用',
  },
  localAudioArmedLabel: '己方音频待捕获',
  localAudioCapturingLabel: '己方音频捕获中',
  localAudioInputDetectedLabel: '检测到音频输入',
  sttStartLabel: '开始语音转写',
  sttStopLabel: '停止语音转写',
  clearLabel: '清空',
};

const InterviewModeComparison = () => {
  const [mode, setMode] = React.useState<'interviewee' | 'interviewer'>(
    'interviewer'
  );

  return (
    <InterviewReplayListFilters
      query=""
      searchLabel="搜索面试记录"
      searchPlaceholder="搜索面试记录"
      isBulkMode={false}
      selectedSessionIds={[]}
      selectedCount={0}
      isBulkConfirm={false}
      pendingLabel="确认删除所选记录？"
      selectAllLabel="全选"
      clearLabel="清空选择"
      deleteLabel="删除所选记录"
      cancelLabel="取消删除"
      confirmApproveLabel="确认删除"
      interviewMode={mode}
      interviewModeText={{
        label: '面试身份',
        interviewee: '面试者',
        interviewer: '面试官',
        intervieweeAria: '面试者视角',
        interviewerAria: '面试官视角',
        lockedHint: '语音识别运行中，暂不可切换',
      }}
      onInterviewModeChange={setMode}
      onQueryChange={() => undefined}
      onSelectAllSessions={() => undefined}
      onClearSelection={() => undefined}
      onRequestDelete={() => undefined}
      onConfirmDelete={() => undefined}
      onCancelDelete={() => undefined}
    />
  );
};

const ScreenshotModeComparison = () => {
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const [draftText, setDraftText] = React.useState('');
  const [screenshotMode, setScreenshotMode] =
    React.useState<PendingScreenshotMode>('ocr_then_text');
  const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDraftText(event.target.value);
  };

  return (
    <PendingQuestionEditor
      text={PENDING_EDITOR_TEXT}
      draftText={draftText}
      textareaRef={textareaRef}
      textareaHeight={null}
      isTextareaScrollable={false}
      canSubmit={false}
      sttControlEnabled={false}
      isSttCapturing={false}
      screenshotMode={screenshotMode}
      reasoningSupported={false}
      localAudioDevices={[]}
      onChange={handleChange}
      onKeyDown={() => undefined}
      onClear={() => setDraftText('')}
      onScreenshotModeChange={setScreenshotMode}
      onGetAnswer={() => undefined}
    />
  );
};

const SelectionTreatmentPreview = ({
  treatment,
}: {
  /** 中文：当前实验的选中态表达方式。 */
  treatment: SelectionTreatmentCopy;
}) => (
  <section
    className="selection-option"
    data-treatment={treatment.id}
    aria-label={treatment.title}
  >
    <header className="selection-option__header">
      <h2>{treatment.title}</h2>
      <p>{treatment.description}</p>
    </header>
    <div className="selection-option__control @container">
      <h3>面试身份</h3>
      <InterviewModeComparison />
    </div>
    <div className="selection-option__control selection-option__control--composer">
      <h3>图片提问方式</h3>
      <ScreenshotModeComparison />
    </div>
  </section>
);

const SelectionComparisonPage = () => {
  React.useEffect(() => {
    ensureStorybookAppMock(window);
  }, []);

  return (
    <main className="selected-state-comparison">
      <header className="selected-state-comparison__heading">
        <div>
          <h1>选中状态对比</h1>
          <p>点击按钮试用。右上角可切换浅色与深色主题。</p>
        </div>
      </header>
      <div className="selected-state-comparison__options">
        {SELECTION_TREATMENTS.map(treatment => (
          <SelectionTreatmentPreview key={treatment.id} treatment={treatment} />
        ))}
      </div>
    </main>
  );
};

const meta = {
  title: 'Experimental/Selection States',
  component: SelectionComparisonPage,
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof SelectionComparisonPage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：复用正式面试身份和图片提问控件，比较三种纯视觉选中态。 */
export const Comparison: Story = {};
