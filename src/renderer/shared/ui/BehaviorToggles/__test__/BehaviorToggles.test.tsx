// Unit tests for BehaviorToggles rendering.
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';

import { BehaviorToggles } from '../BehaviorToggles';

describe('BehaviorToggles', () => {
  it('shows the behavior labels', () => {
    const html = renderToString(
      <BehaviorToggles
        longTermMemoryEnabled={false}
        autoSendEnabled={true}
        onToggleLongTermMemory={() => undefined}
        onToggleAutoSend={() => undefined}
      />
    );

    expect(/Behavior Settings|行为设置/.test(html)).toBe(true);
    expect(/Enable long-term memory|启用长期记忆/.test(html)).toBe(true);
    expect(/Auto-send finalized questions|自动发送已定稿问题/.test(html)).toBe(true);
  });
});
