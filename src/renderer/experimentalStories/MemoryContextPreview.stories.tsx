// 中文：面试回答上下文浮层的独立视觉实验，内容均为示例数据。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { BookOpen, MessageSquareText } from 'lucide-react';
import { useRef, useState } from 'react';
import './memoryContextPreview.css';

type Panel = 'history' | 'knowledge';
const history = [
  [
    '缓存和数据库如何保证一致？',
    '我会采用先更新数据库，再删除缓存的方式，并结合重试机制处理删除失败。',
  ],
  [
    '删除缓存失败时怎么处理？',
    '将失败任务写入可靠队列，通过异步重试与告警保障最终一致性。',
  ],
  [
    '高并发下还有哪些风险？',
    '需要考虑旧数据回填和热点缓存击穿，配合版本控制与互斥重建。',
  ],
];
const knowledge = [
  [
    '缓存一致性设计.md',
    '知识库 · 后端架构',
    '92%',
    '更新数据库后删除缓存；删除失败时，通过消息队列进行可靠重试，并对连续失败的任务告警。',
  ],
  [
    '高并发系统实践.pdf',
    '知识库 · 系统设计',
    '87%',
    '针对并发读写造成的旧值回填，可结合延迟双删、版本号校验或订阅数据库变更进行补偿。',
  ],
  [
    'Redis 运维手册.md',
    '知识库 · 中间件',
    '83%',
    '对热点数据设置合理的过期策略，使用互斥锁或逻辑过期减少缓存击穿带来的数据库压力。',
  ],
  [
    '消息队列可靠性.md',
    '知识库 · 后端架构',
    '79%',
    '重试任务需要保证幂等，并设置退避策略、死信队列和可观测性。',
  ],
  [
    '数据一致性笔记.md',
    '知识库 · 系统设计',
    '76%',
    '通过补偿机制收敛短暂的不一致，并根据业务场景明确可接受的延迟。',
  ],
];
function MemoryContextPreview() {
  const [open, setOpen] = useState<Panel | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = (panel: Panel) => {
    clearTimeout(timer.current);
    setOpen(panel);
  };
  const hide = () => {
    timer.current = setTimeout(() => setOpen(null), 140);
  };
  return (
    <main
      className="memory-preview"
      onKeyDown={event => {
        if (event.key === 'Escape') setOpen(null);
      }}
    >
      <header className="memory-preview__bar">
        <span className="memory-preview__lights">● ● ●</span>
        <strong>AI Interviewer</strong>
        <span>面试进行中</span>
      </header>
      <div className="memory-preview__layout">
        <aside className="memory-preview__side">
          <div className="memory-preview__side-title">面试工作台</div>
          <div className="memory-preview__side-active">问答</div>
          <div>知识库</div>
          <div>面试复盘</div>
          <div className="memory-preview__session">
            当前面试
            <br />
            <strong>后端开发工程师</strong>
          </div>
        </aside>
        <section className="memory-preview__main">
          <div className="memory-preview__heading">
            <div>
              <span>面试问答</span>
              <h1>后端开发工程师</h1>
            </div>
            <span className="memory-preview__live">● 正在面试</span>
          </div>
          <article className="memory-preview__card">
            <div className="memory-preview__meta">
              <span>问题 04</span>
              <span>编辑　 ···</span>
            </div>
            <h2>数据库更新成功但缓存删除失败时，如何保证最终一致性？</h2>
            <div className="memory-preview__rule" />
            <div className="memory-preview__answer-label">回答</div>
            <h3>核心思路</h3>
            <p>
              通过可靠的异步补偿机制，确保缓存删除操作最终成功，同时控制重试过程中的重复执行和异常风险。
            </p>
            <h3>关键步骤</h3>
            <p>
              1. 将删除失败的记录写入可靠的消息队列，避免失败任务丢失。
              <br />
              2. 消费者异步重试删除操作，结合退避策略和死信队列处理异常。
              <br />
              3. 对重复消息进行幂等处理，并监控重试次数与积压情况。
            </p>
            <p>
              对于一致性要求更高的场景，还可以通过订阅数据库变更日志，主动同步缓存失效事件。
            </p>
            <div className="memory-preview__usage">
              <span>DeepSeek</span>
              <span>deepseek-chat</span>
              <span>输入 2,314</span>
              <span>输出 658</span>
              <span className="memory-preview__divider" />
              <span>面试上下文</span>
              <div
                className="memory-preview__anchors"
                onMouseLeave={hide}
                onMouseEnter={() => clearTimeout(timer.current)}
              >
                {(['history', 'knowledge'] as const).map(panel => (
                  <button
                    key={panel}
                    type="button"
                    className={open === panel ? 'is-active' : ''}
                    onMouseEnter={() => show(panel)}
                    onFocus={() => show(panel)}
                    onClick={() => show(panel)}
                    aria-expanded={open === panel}
                  >
                    {panel === 'history' ? '短期 3 轮' : '知识 5 段'}
                  </button>
                ))}
                {open && (
                  <div className="memory-preview__bridge">
                    <section
                      className="memory-preview__popover"
                      aria-label={
                        open === 'history' ? '短期记忆详情' : '知识片段详情'
                      }
                    >
                      <header>
                        <div className="memory-preview__popover-icon">
                          {open === 'history' ? (
                            <MessageSquareText size={17} />
                          ) : (
                            <BookOpen size={17} />
                          )}
                        </div>
                        <div>
                          <strong>
                            {open === 'history' ? '短期记忆' : '知识上下文'}
                          </strong>
                          <small>
                            {open === 'history'
                              ? '本次回答引用的近期对话'
                              : '本次回答引用的知识片段'}
                          </small>
                        </div>
                        <span className="memory-preview__count">
                          {open === 'history' ? '3 轮' : '5 段'}
                        </span>
                      </header>
                      <div className="memory-preview__scroll">
                        {open === 'history'
                          ? history.map(([question, answer], index) => (
                              <section
                                className="memory-preview__item"
                                key={question}
                              >
                                <div className="memory-preview__item-meta">
                                  <span>第 {index + 1} 轮</span>
                                </div>
                                <strong>{question}</strong>
                                <p>{answer}</p>
                              </section>
                            ))
                          : knowledge.map(([name, source, score, content]) => (
                              <section
                                className="memory-preview__item"
                                key={name}
                              >
                                <div className="memory-preview__item-meta">
                                  <span>{source}</span>
                                  <span>相似度 {score}</span>
                                </div>
                                <strong>{name}</strong>
                                <p>{content}</p>
                              </section>
                            ))}
                      </div>
                      <footer>以上为本次发送给 AI 的上下文 · 示例内容</footer>
                    </section>
                  </div>
                )}
              </div>
              <span className="memory-preview__ring" title="上下文占比" />
            </div>
          </article>
          <div className="memory-preview__composer">
            输入问题，或使用语音开始提问 <span>发送 ↑</span>
          </div>
        </section>
      </div>
    </main>
  );
}
const meta = {
  title: 'Experimental/面试/上下文详情',
  component: MemoryContextPreview,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof MemoryContextPreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const ContextPreview: Story = { name: '短期记忆与知识片段' };
