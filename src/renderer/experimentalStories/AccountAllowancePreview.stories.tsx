// 中文：账户额度层级与到期状态的独立视觉探索，不接入正式业务。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import './accountAllowancePreview.css';

type AllowanceState = 'active' | 'soon' | 'expired';

function AccountAllowancePreview() {
  const [state, setState] = useState<AllowanceState>('active');
  const expired = state === 'expired';
  const soon = state === 'soon';
  const amount = expired ? '100' : '1,987';
  const status = expired ? '已到期' : soon ? '即将到期' : '有效';
  const expiry = '2026/11/12 21:07';

  return (
    <div className="account-preview">
      <div className="account-preview-toolbar" aria-label="预览状态">
        <span>预览状态</span>
        {(
          [
            ['active', '有效'],
            ['soon', '即将到期'],
            ['expired', '已到期'],
          ] as const
        ).map(([value, label]) => (
          <button
            type="button"
            key={value}
            className={state === value ? 'selected' : ''}
            onClick={() => setState(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="account-preview-workspace">
        <aside className="account-preview-sidebar">
          <div className="account-preview-sidebar-top">
            ☰　✎　☷<div className="account-preview-search">搜索会话</div>
          </div>
          <div className="account-preview-sessions">
            <p>Interview 2026-11-06 18:38</p>
            <small>11/07, 02:38 AM</small>
            <p>Interview 2026-11-06 18:27</p>
            <small>11/07, 02:27 AM</small>
            <p>Interview 2026-11-06 18:19</p>
            <small>11/07, 02:19 AM</small>
          </div>
          <div className="account-preview-popover">
            <div className="account-preview-heading">
              <span>可用额度</span>
              <button type="button" aria-label="刷新额度">
                ↻
              </button>
            </div>
            <div className="account-preview-amount">
              {amount}
              <span>.00</span>
            </div>
            <div className="account-preview-meta">
              <span>体验额度</span>
              <span>
                {expired ? '0' : '1,987'}{' '}
                <em className={expired ? 'expired' : soon ? 'soon' : ''}>
                  {status}
                </em>
              </span>
            </div>
            <div className="account-preview-meta">
              <span>到期时间</span>
              <time dateTime="2026-11-12T21:07:09" title="2026/11/12 21:07:09">
                {expiry}
              </time>
            </div>
            <div className="account-preview-sync">最近同步 1 秒前</div>
            <div className="account-preview-menu">
              <div>⚙　设置</div>
              <div>♧　切换账号</div>
            </div>
            <div className="account-preview-identity">
              <span className="account-preview-avatar">◉</span>
              <div>
                <strong>demo2026</strong>
                <small>专业</small>
              </div>
            </div>
          </div>
        </aside>
        <main className="account-preview-main">
          <div className="account-preview-windowbar">←　设置</div>
          <div className="account-preview-settings">
            <div className="account-preview-nav">
              <strong>账户与计费</strong>
              <span>通用与外观</span>
              <span>AI 服务</span>
              <span>语音与采集</span>
              <span>面试与记忆</span>
            </div>
            <section className="account-preview-content">
              <h1>账户与计费</h1>
              <div className="account-preview-account">
                <div className="account-preview-title">
                  <div>
                    <strong>账号会话</strong>
                    <em>● 已登录</em>
                    <p>demo2026</p>
                  </div>
                  <span className="account-preview-plan">专业</span>
                </div>
                <div className="account-preview-balance-label">可用额度</div>
                <div className="account-preview-settings-amount">
                  {amount}
                  <span>.00</span>
                </div>
                <div className="account-preview-details">
                  <div>
                    <span>体验额度</span>
                    <strong>{expired ? '0' : '1,987'} 积分</strong>
                    <em className={expired ? 'expired' : soon ? 'soon' : ''}>
                      {status}
                    </em>
                  </div>
                  <div>
                    <span>到期时间</span>
                    <time
                      dateTime="2026-11-12T21:07:09"
                      title="2026/11/12 21:07:09"
                    >
                      {expiry}
                    </time>
                  </div>
                </div>
                <div className="account-preview-actions">
                  <button type="button">刷新</button>
                  <button type="button">退出登录</button>
                  <small>最近同步 22 秒前</small>
                  <button type="button" className="account-preview-switch">
                    切换账号
                  </button>
                </div>
                <div className="account-preview-advanced">▸ 高级会话信息</div>
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}

const meta = {
  title: 'Experimental/账户与计费/额度展示',
  component: AccountAllowancePreview,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof AccountAllowancePreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const 账户额度状态: Story = {};
