import { describe, expect, it } from 'vitest';
import { SttBillingDisplay } from '../SttBillingDisplay';
import { TeleprompterViewToggle } from '../answerArea/teleprompter/TeleprompterViewToggle';
import { InterviewReplayCardSearch } from 'renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayCardSearch';
import { InterviewReplayMetaEditor } from 'renderer/features/replay/ui/InterviewReplay/detail/InterviewReplayMetaEditor';

const REACT_MEMO_TYPE = Symbol.for('react.memo');

const isMemoComponent = (component: unknown): boolean =>
  typeof component === 'object' &&
  component !== null &&
  '$$typeof' in component &&
  component.$$typeof === REACT_MEMO_TYPE;

describe('InterviewReplayDetail stable regions', () => {
  it.each([
    ['会话元数据编辑器', InterviewReplayMetaEditor],
    ['卡片搜索框', InterviewReplayCardSearch],
    ['STT 统计', SttBillingDisplay],
    ['提词器切换', TeleprompterViewToggle],
  ])('%s 是可跳过无关父级更新的 memo 边界', (_label, component) => {
    expect(isMemoComponent(component)).toBe(true);
  });
});
