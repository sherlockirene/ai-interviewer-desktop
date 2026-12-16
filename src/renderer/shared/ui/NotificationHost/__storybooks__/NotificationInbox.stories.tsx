// 中文：复用候选正式组件和实际会话页面，演示操作仅修改 Story 内存数据。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { AuthenticatedPro } from 'renderer/features/auth/ui/AuthSessionPanel/__storybooks__/AuthSessionSettingsSection.stories';
import { InterviewReplayDetail } from 'renderer/features/interview/ui';
import detail from 'renderer/features/replay/ui/InterviewReplay/__storybooks__/InterviewReplayDetail.stories';
import replay from 'renderer/features/replay/ui/InterviewReplay/__storybooks__/InterviewReplayList.stories';
import { InterviewReplayList } from 'renderer/features/replay/ui/InterviewReplay/core/InterviewReplayList';
import { SettingsAccountEntry } from 'renderer/features/settings/ui/SettingsPage/SettingsAccountEntry';
import { NotificationInbox } from '../NotificationInbox';
import type { NotificationInboxItem } from '../notificationInboxTypes';
import { inboxItems, inboxText } from './notificationInboxFixtures';
import './notificationInboxPreview.css';

/** 中文：视觉故事参数，不订阅正式通知中心。 */
interface InboxPreviewProps {
  /** 中文：虚构初始通知，由 Story 的内存回调更新。 */
  items: NotificationInboxItem[];
  /** 中文：初始是否打开面板，便于单独审查各态。 */
  initialOpen: boolean;
}

function InboxPreview({ items, initialOpen }: InboxPreviewProps) {
  const [records, setRecords] = useState(items);
  const [selectedAction, setSelectedAction] = useState('');
  return (
    <div className="notification-inbox-preview">
      <aside>
        <InterviewReplayList
          {...replay.args}
          navItems={[]}
          footer={
            <SettingsAccountEntry
              summary="plan"
              auth={{
                state: AuthenticatedPro.args.state,
                onLoginPassword: async () => {},
                onLogout: async () => {},
                onRefresh: async () => {},
              }}
            />
          }
        />
      </aside>
      <main>
        <header className="notification-inbox-preview-header">
          <span>面试工作区</span>
          <NotificationInbox
            items={records}
            text={inboxText}
            initialOpen={initialOpen}
            onMarkRead={id =>
              setRecords(current =>
                current.map(item =>
                  item.id === id ? { ...item, read: true } : item
                )
              )
            }
            onMarkAllRead={() =>
              setRecords(current =>
                current.map(item => ({ ...item, read: true }))
              )
            }
            onClear={() => setRecords([])}
            onAction={(id, action) =>
              setSelectedAction(
                `${records.find(item => item.id === id)?.contextLabel}：${action.label}（预览，不修改真实设置）`
              )
            }
          />
        </header>
        {selectedAction ? (
          <output className="notification-inbox-preview-feedback">
            {selectedAction}
          </output>
        ) : null}
        <div className="notification-inbox-preview-detail custom-scrollbar minimal">
          <InterviewReplayDetail {...detail.args} />
        </div>
      </main>
    </div>
  );
}

const meta = {
  title: 'Components/Notifications/Inbox',
  component: InboxPreview,
  decorators: [
    Story => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  parameters: { layout: 'fullscreen' },
  args: { items: inboxItems, initialOpen: true },
} satisfies Meta<typeof InboxPreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const History: Story = {};
export const Closed: Story = { args: { initialOpen: false } };
export const Empty: Story = { args: { items: [] } };
export const AllRead: Story = {
  args: { items: inboxItems.map(item => ({ ...item, read: true })) },
};
export const LongMessage: Story = {
  args: { items: [inboxItems[3], inboxItems[0]] },
};
