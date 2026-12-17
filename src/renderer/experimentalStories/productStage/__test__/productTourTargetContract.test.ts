// 中文：官网导览依赖正式界面的语义锚点，改 UI 时必须保持锚点契约。
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PRODUCT_TOUR_TARGETS } from '../productTourTargets';

const targets = [
  {
    file: 'src/renderer/features/interview/ui/InterviewEmptyGuide.tsx',
    marker: 'data-product-tour="empty-interview"',
  },
  {
    file: 'src/renderer/features/interview/ui/layout/mainReplaySidebar.tsx',
    marker: 'data-product-tour="session-list"',
  },
  {
    file: 'src/renderer/features/replay/ui/InterviewReplay/list/InterviewReplayListItem.tsx',
    marker: 'data-product-tour="session-row"',
  },
  {
    file: 'src/renderer/features/stt/ui/quickControls/QuickControlsView.tsx',
    marker: 'data-product-tour="quick-controls"',
  },
  {
    file: 'src/renderer/features/stt/ui/quickControls/QuickControlsView.tsx',
    marker: 'data-product-tour="quick-controls-toggle"',
  },
  {
    file: 'src/renderer/shared/ui/StatusBar/StatusBar.tsx',
    marker: 'data-product-tour="review-plan-entry"',
  },
  {
    file: 'src/renderer/features/reviewPlan/ui/workspace/ReviewPlanWorkspaceShell.tsx',
    marker: 'data-product-tour="return-to-interview"',
  },
  {
    file: 'src/renderer/features/reviewPlan/ui/overview/ReviewActionReminderDialog.tsx',
    marker: 'data-product-tour="dismiss-review-reminder"',
  },
  {
    file: 'src/renderer/features/interview/ui/InterviewReplayReviewSections.tsx',
    marker: 'data-product-tour="single-card-review"',
  },
  {
    file: 'src/renderer/features/interview/ui/InterviewReplayReviewSections.tsx',
    marker: 'data-product-tour="session-review"',
  },
  {
    file: 'src/renderer/features/reviewPlan/ui/overview/ReviewQueuePanel.tsx',
    marker: 'data-product-tour="today-schedule"',
  },
];

describe('marketing tour target contract', () => {
  it.each(targets)('$marker remains on $file', async ({ file, marker }) => {
    const source = await readFile(resolve(process.cwd(), file), 'utf8');
    expect(source).toContain(marker);
  });

  it('targets the sample session by its stable ID instead of display text', () => {
    expect(PRODUCT_TOUR_TARGETS.sampleSession).toContain(
      '[data-session-id="demo-platform-b-backend-001"]'
    );
    expect(PRODUCT_TOUR_TARGETS.sampleSession).not.toContain('某B');
  });

  it('keeps the quick-control guide anchor on the collapsible audio controls', async () => {
    const audioControls = await readFile(
      resolve(
        process.cwd(),
        'src/renderer/features/stt/ui/quickControls/QuickControlsView.tsx'
      ),
      'utf8'
    );
    const toolbar = await readFile(
      resolve(
        process.cwd(),
        'src/renderer/features/interview/ui/layout/InterviewToolbar.tsx'
      ),
      'utf8'
    );

    expect(audioControls.match(/data-product-tour="quick-controls"/g)).toHaveLength(1);
    expect(toolbar).not.toContain('data-product-tour="quick-controls"');
  });
});
