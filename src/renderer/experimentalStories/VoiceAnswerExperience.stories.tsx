// 中文：复习语音作答体验实验；状态和转写均为模拟，不调用麦克风。
import type { Meta, StoryObj } from '@storybook/react-vite';
import i18n from 'i18n';
import { useEffect, useState } from 'react';
import { LoaderCircle, Mic, MicOff, Settings2, Volume2 } from 'lucide-react';
import { QuestionArea } from 'renderer/features/interview/ui/QuestionArea/QuestionArea';
import { CardViewport } from 'renderer/features/interview/ui/interviewOverlay/CardViewport';
import { PracticeRevealControls } from 'renderer/features/reviewPlan/ui/practice/PracticeRevealControls';
import { ReviewPracticePageShell } from 'renderer/features/reviewPlan/ui/practicePage/ReviewPracticePageShell';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import './reviewPracticeBeforeReveal.css';
import './inlineDictationInAnswer.css';
import './voiceAnswerExperience.css';

type Phase = 'reading' | 'ready' | 'listening' | 'paused' | 'unavailable';
const question = 'Kafka 消费者重复消费和消息积压同时发生时，你会如何定位并治理？';
const drafts = ['我会先确认消费组', '我会先确认消费组和分区分配', '我会先确认消费组和分区分配，再检查积压增长趋势'];

function VoiceAnswerPreview() {
  const [phase, setPhase] = useState<Phase>('reading');
  const [autoRead, setAutoRead] = useState(true);
  const [autoAnswer, setAutoAnswer] = useState(true);
  const [settings, setSettings] = useState(false);
  const [device, setDevice] = useState('内置麦克风');
  const [text, setText] = useState('');
  const [partial, setPartial] = useState('');
  const [revealing, setRevealing] = useState(false);
  const [stopping, setStopping] = useState(false);

  useEffect(() => {
    if (phase !== 'reading') return;
    const timer = window.setTimeout(() => setPhase(autoAnswer ? 'listening' : 'ready'), 7000);
    return () => window.clearTimeout(timer);
  }, [phase, autoAnswer]);
  useEffect(() => {
    if (phase !== 'listening') return;
    let index = 0;
    const timer = window.setInterval(() => {
      if (index < drafts.length) setPartial(drafts[index++] ?? '');
      else {
        setText(current => current || `${drafts[drafts.length - 1]}。`);
        setPartial('');
        window.clearInterval(timer);
      }
    }, 1300);
    return () => window.clearInterval(timer);
  }, [phase]);
  const start = () => { setPhase('listening'); setPartial(''); };
  const stop = () => { setStopping(true); window.setTimeout(() => { if (partial) setText(current => `${current}${partial}。`); setPartial(''); setPhase('paused'); setStopping(false); }, 2500); };
  const status = stopping ? '正在停止…' : phase === 'reading' ? '正在朗读，随时可以开始作答' : phase === 'listening' ? '正在聆听，可以开始回答' : phase === 'unavailable' ? '无法使用麦克风' : phase === 'paused' ? '已停止作答' : '准备好后开始作答';
  return (
    <div className="review-practice-before-reveal inline-dictation-page voice-answer-demo" data-review-practice-before-reveal data-reveal-emphasis={phase === 'listening' || Boolean(text || partial) ? 'true' : 'false'}>
      <div className="inline-dictation-page__window-controls" aria-hidden="true"><span /><span /><span /></div>
      <ReviewPracticePageShell currentCardNumber={1} isReturning={false} onReturnToOverview={() => undefined} planTitle="强化证据表达" practiceLayout="question-first" practiceModeLabel="正式复习" remainingMinutes={12} totalCardCount={4}>
        <CardViewport activeCardIndex={0} cardCount={1} contentScrollMode="page" isSingleCard onSelectCardIndex={() => undefined} showTimeline={false} timelineItems={[]} timelineLabel="回答历史" timelinePositionLabel="当前回答" timelinePreviewLabel="回答记录" totalCount={1} viewportLabel="复习练习题目" surfaceVariant="qa-card">
          <section className="inline-dictation-card" data-practice-card="voice-answer-demo">
            <div className="voice-answer-question">
              <QuestionArea finalizedQuestion={question} interactionMode="readonly" onGenerateAnswer={() => undefined} surfaceVariant="qa-card" />
              <div className="voice-answer-auto-read"><Volume2 size={15} /><span>自动朗读</span><button role="switch" aria-label="自动朗读" aria-checked={autoRead} className="voice-answer-switch" onClick={() => setAutoRead(!autoRead)}><span /></button></div>
            </div>
            <section className="inline-dictation-answer" aria-label="你的回答" data-candidate-answer-editor>
              <div className="inline-dictation-answer__surface">
                <span className="voice-answer-save">编辑后自动保存</span>
                <div aria-label="回答正文" role="textbox" aria-multiline="true" className="inline-dictation-answer__text voice-answer-body" contentEditable suppressContentEditableWarning spellCheck={false} onInput={event => { setText(event.currentTarget.textContent ?? ''); setPartial(''); }} data-empty={!text && !partial} data-placeholder="输入回答，或开始语音作答">{text}{partial && <span className="inline-dictation-answer__provisional">{partial}</span>}{partial && <span className="inline-dictation-answer__caret" />}</div>
              <div className="voice-answer-toolbar">
                <div className="voice-answer-state" aria-live="polite"><span>{status}</span>{phase === 'listening' && !stopping && <span className="voice-answer-level" aria-label="模拟输入电平"><i /><i /><i /><i /><i /></span>}</div>
                <div className="voice-answer-actions"><label className="voice-answer-auto"><span>自动开始作答</span><button role="switch" aria-label="自动开始作答" aria-checked={autoAnswer} className="voice-answer-switch" onClick={() => setAutoAnswer(!autoAnswer)}><span /></button></label><div className="voice-answer-settings-wrap"><button className="voice-answer-settings" aria-label="麦克风设置" aria-expanded={settings} onClick={() => setSettings(!settings)}><Settings2 size={17} /></button>{settings && <div className="voice-answer-popover"><strong>麦克风</strong><select aria-label="选择麦克风" value={device} onChange={event => { setDevice(event.target.value); setPhase(event.target.value === '未连接设备' ? 'unavailable' : 'ready'); }}><option>内置麦克风</option><option>外置麦克风</option><option>未连接设备</option></select><span>说话时，观察作答状态旁的电平变化。</span></div>}</div><button className={`voice-answer-button ${phase === 'listening' ? 'is-stop' : ''}`} onClick={phase === 'listening' ? stop : start} disabled={phase === 'unavailable' || revealing || stopping} aria-busy={stopping}>{stopping ? <LoaderCircle size={16} className="voice-answer-loading-icon" /> : phase === 'listening' ? <MicOff size={16} /> : <Mic size={16} />}{stopping ? '正在停止…' : phase === 'listening' ? '停止作答' : '开始作答'}</button></div>
              </div>
              {phase === 'unavailable' && <div className="voice-answer-error">未检测到可用麦克风，请在麦克风设置中选择设备。</div>}
              </div>
            </section>
            {revealing ? <section className="voice-answer-reveal-loading" aria-live="polite"><p>准备好后，对照参考答案</p><button type="button" disabled aria-busy="true"><LoaderCircle size={14} className="voice-answer-loading-icon" />正在保存…</button><label><input type="checkbox" checked={Boolean(text)} disabled readOnly />{text ? '同时生成本次 AI 复盘' : '填写回答文字后可生成 AI 复盘'}</label></section> : <PracticeRevealControls canGenerateAiReview={Boolean(text)} generateAiReview={Boolean(text)} onReveal={() => { setPhase('paused'); setRevealing(true); window.setTimeout(() => setRevealing(false), 2500); }} onSetGenerateAiReview={() => undefined} />}
          </section>
        </CardViewport>
      </ReviewPracticePageShell>
    </div>
  );
}
const meta = { title: 'Experimental/复习练习/语音作答体验', parameters: { layout: 'fullscreen' }, loaders: [async () => { await i18n.changeLanguage('zh-CN'); return {}; }], decorators: [(Story: () => React.ReactNode) => <ThemeScope preferences={{ mode: 'dark', accent: 'mint' }} className="relative h-screen w-screen overflow-hidden bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]"><Story /></ThemeScope>] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const Interactive: Story = { name: '完整页面 · 自动朗读与作答', render: () => <VoiceAnswerPreview /> };
