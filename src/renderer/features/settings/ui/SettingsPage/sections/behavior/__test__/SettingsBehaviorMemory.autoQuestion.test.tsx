import { renderToString } from 'react-dom/server';
import { expect, it } from 'vitest';
import { SettingsBehaviorMemory } from '../ui/SettingsBehaviorMemory';

it('设置页显示独立的自动提问等待时间和实际范围', () => {
  const html = renderToString(<SettingsBehaviorMemory
    text={{ heading: '', description: '', interviewContextToggle: { title: '', description: '' }, shortTermToggle: { title: '', description: '' }, shortTermCountLabel: '', shortTermCountHelper: '', longTermTopKLabel: '', longTermTopKHelper: '' }}
    longTermMemoryEnabled={false} autoSendEnabled={true}
    interviewContextEnabled={false} shortTermMemoryEnabled={false}
    shortTermMemoryCount={3} longTermMemoryTopK={3}
    autoQuestionSilenceMs={1500} onAutoQuestionSilenceMsChange={() => undefined}
    onToggleLongTermMemory={() => undefined} onToggleAutoSend={() => undefined}
    onToggleInterviewContextEnabled={() => undefined} onToggleShortTermMemory={() => undefined}
    onShortTermMemoryCountChange={() => undefined} onLongTermMemoryTopKChange={() => undefined}
  />);
  expect(html.match(/memory-number-row/g)).toHaveLength(2);
  expect(html).toContain('data-auto-question-silence');
  expect(html).toContain('value="1500"');
  expect(html).toContain('min="500"');
  expect(html).toContain('max="30000"');
});
