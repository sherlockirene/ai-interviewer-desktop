// 中文：实验性出题助手；使用本地示例演示方向、难度与确认交互。
import {
  Check,
  ChevronDown,
  ChevronRight,
  GripVertical,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
} from 'lucide-react';
import { type MouseEvent as ReactMouseEvent, useEffect, useRef, useState } from 'react';
import type { NextQuestionReferenceAnswer } from 'renderer/application/domain/replay/interviewerReview/types';
import { clampPanelPosition, type PanelPosition } from './nextQuestionDrag';
import './interviewerNextQuestionPanel.css';

type Direction = 'follow' | 'topic';
const TEXT = {
  title: '下一题建议',
  follow: '继续追问',
  topic: '切换话题',
  again: '重新生成',
  confirm: '确认下一题',
  confirmed: '已确认下一题',
  answer: '参考回答详情',
  close: '收起出题助手',
  open: '展开出题助手',
  difficulties: ['轻松', '标准', '挑战'],
};
const QUESTIONS: Record<Direction, string[]> = {
  follow: [
    '如果跨机房复制延迟超出容忍窗口，你会如何切换？',
    '切换后如何验证数据一致性并安全回切？',
  ],
  topic: [
    'Kafka 消息积压时，你会如何定位消费瓶颈？',
    '如何避免消费者重复处理同一条消息？',
  ],
};
/** 示例草稿沿用任务结果中的参考答案及独立考察重点。 */
type ExampleAnswer = {
  /** 出题任务返回的摘要、要点与解释。 */
  referenceAnswer: NextQuestionReferenceAnswer;
  /** 与参考答案分开保存的考察重点。 */
  evaluationFocus: string[];
};
const ANSWERS: Record<Direction, ExampleAnswer[]> = {
  follow: [
    { referenceAnswer: { summary: '先确定切换阈值与数据丢失容忍度，再验证复制延迟、流量切换及回滚方案。', keyPoints: ['数据丢失容忍度', '切换阈值与降级', '切换验证与回滚'], explanation: '先根据业务目标确定允许的数据损失和最大恢复时间；复制延迟超限时按预设阈值降级或暂停写入，验证目标机房状态后切流，并保留回滚方案。' }, evaluationFocus: ['切换条件', '回滚验证'] },
    { referenceAnswer: { summary: '核对复制进度与数据差异，演练回切条件，并准备可回滚方案。', keyPoints: ['复制进度', '数据对账', '回切演练'], explanation: '核实双侧数据与依赖状态达到回切标准，先灰度验证，再逐步恢复流量，同时监控并预留回滚路径。' }, evaluationFocus: ['一致性验证', '回切边界'] },
  ],
  topic: [
    { referenceAnswer: { summary: '先检查消费者组延迟、分区分布和处理耗时，再排查重试与下游瓶颈。', keyPoints: ['分区与消费延迟', '处理耗时', '下游瓶颈'], explanation: '对照生产与消费速率，定位热点分区和慢处理，再根据瓶颈调整并发或修复下游。' }, evaluationFocus: ['积压定位', '消费效率'] },
    { referenceAnswer: { summary: '使用业务幂等键和持久化去重，结合提交时机与失败重试保障正确性。', keyPoints: ['幂等键', '去重记录', '提交时机'], explanation: '用业务唯一键保证副作用幂等，并核对处理成功与位点提交的顺序，覆盖失败重试。' }, evaluationFocus: ['幂等设计', '重试边界'] },
  ],
};
/** 中文：示例数据沿用评分的建议及其依据，以及草稿的生成理由字段。 */
const EXAMPLE_ASSESSMENT = {
  suggestedDecision: 'follow_up',
  decisionRationale: '回答尚未说明复制延迟与回切边界',
} as const;
const DRAFT_RATIONALE: Record<Direction, string> = {
  follow: EXAMPLE_ASSESSMENT.decisionRationale,
  topic: '进一步考察消息系统的故障处理能力',
};

/** 中文：本地示例面板，包含两种状态共享的位置与拖动边界。 */
export function InterviewerNextQuestionPanel({ initialSuggestedDirection = 'follow' }: { /** 中文：示例中 AI 生成题目的方向。 */ initialSuggestedDirection?: Direction } = {}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const cleanupRef = useRef<(() => void) | undefined>(undefined);
  const [position, setPosition] = useState<PanelPosition>();
  useEffect(() => () => cleanupRef.current?.(), []);
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const keepVisible = () => {
      const rect = panel.getBoundingClientRect();
      setPosition(current => {
        if (!current) return current;
        const next = clampPanelPosition(current, rect, { width: window.innerWidth, height: window.innerHeight });
        return next.x === current.x && next.y === current.y ? current : next;
      });
    };
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(keepVisible);
    observer?.observe(panel);
    window.addEventListener('resize', keepVisible);
    return () => { observer?.disconnect(); window.removeEventListener('resize', keepVisible); };
  }, []);
  const startDrag = (event: ReactMouseEvent<HTMLElement>) => {
    if (event.button !== 0 || !panelRef.current) return;
    if ((event.target as HTMLElement).closest('button, label, select, input, textarea, a, [contenteditable="true"]')) return;
    event.preventDefault();
    cleanupRef.current?.();
    const rect = panelRef.current.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const move = (next: MouseEvent) => setPosition(clampPanelPosition(
      { x: rect.left + next.clientX - startX, y: rect.top + next.clientY - startY },
      rect,
      { width: window.innerWidth, height: window.innerHeight }
    ));
    const cleanup = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', cleanup); cleanupRef.current = undefined; };
    cleanupRef.current = cleanup;
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', cleanup);
  };
  return (
    <div ref={panelRef} aria-label="出题助手位置" className="next-assist-stage__float" onMouseDown={startDrag}
      style={position ? { left: position.x, top: position.y, right: 'auto', bottom: 'auto' } : undefined}>
      <NextQuestionPanelContent initialSuggestedDirection={initialSuggestedDirection} />
    </div>
  );
}

/** 中文：题目和结构化参考答案均为视觉实验示例。 */
function NextQuestionPanelContent({ initialSuggestedDirection }: { /** 中文：用于展示 AI 建议的示例方向。 */ initialSuggestedDirection: Direction }) {
  const [open, setOpen] = useState(true);
  const [direction, setDirection] = useState<Direction>(initialSuggestedDirection);
  const [draftDirection, setDraftDirection] = useState<Direction>(initialSuggestedDirection);
  const [aiSuggested, setAiSuggested] = useState(true);
  const [variant, setVariant] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [difficulty, setDifficulty] = useState('标准');
  const currentAnswer = ANSWERS[draftDirection][variant % 2];
  if (!open)
    return (
      <div className="next-assist__collapsed">
      <span className="next-assist__drag" aria-label="拖动出题助手" title="拖动出题助手"><GripVertical size={16} /></span>
      <span>出题助手</span>
      <button
        type="button"
        className="next-assist__collapsed-open"
        aria-label={TEXT.open}
        onClick={() => setOpen(true)}
      >
        <PanelRightOpen size={18} />
      </button>
      </div>
    );
  return (
    <aside className="next-assist" aria-label="出题助手">
      <header className="next-assist__header">
        <div className="next-assist__title-drag" aria-label="拖动出题助手" title="拖动出题助手">
          <GripVertical size={16} /><h2>{TEXT.title}</h2>
        </div>
        <div className="next-assist__header-actions">
          <label className="next-assist__difficulty">
            <span>面试难度</span>
            <select value={difficulty} onChange={event => setDifficulty(event.target.value)}>
              {TEXT.difficulties.map(item => <option key={item}>{item}</option>)}
            </select>
            <ChevronDown size={14} />
          </label>
        <button
          type="button"
          className="next-assist__icon"
          aria-label={TEXT.close}
          onClick={() => setOpen(false)}
        >
          <PanelRightClose size={18} />
        </button>
        </div>
      </header>
      <div className="next-assist__body">
        <div className="next-assist__question">
          <div className="next-assist__direction">
            <div className="next-assist__segments" role="group" aria-label="生成方向" title={direction !== draftDirection ? '切换方向后，点击重新生成生效' : undefined}>
              <button type="button" aria-pressed={direction === 'follow'} className={aiSuggested && draftDirection === 'follow' ? 'is-suggested' : undefined} onClick={() => setDirection('follow')}>{aiSuggested && draftDirection === 'follow' && <span className="next-assist__ai-mark" aria-hidden="true">AI</span>}{aiSuggested && draftDirection === 'follow' ? '建议追问' : TEXT.follow}</button>
              <button type="button" aria-pressed={direction === 'topic'} className={aiSuggested && draftDirection === 'topic' ? 'is-suggested' : undefined} onClick={() => setDirection('topic')}>{aiSuggested && draftDirection === 'topic' && <span className="next-assist__ai-mark" aria-hidden="true">AI</span>}{aiSuggested && draftDirection === 'topic' ? '建议换题' : TEXT.topic}</button>
            </div>
          </div>
          <div className="next-assist__rationale">{DRAFT_RATIONALE[draftDirection]}</div>
          <p>{QUESTIONS[draftDirection][variant % 2]}</p>
          <div className="next-assist__tags" aria-label="考察重点">{currentAnswer.evaluationFocus.map(item => <span key={item}>{item}</span>)}</div>
        </div>
        <div className="next-assist__answer-summary"><span>参考回答</span><p>{currentAnswer.referenceAnswer.summary}</p></div>
        <button
          type="button"
          className="next-assist__disclosure"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          {TEXT.answer}
        </button>
        {expanded && (
          <div className="next-assist__answer">
            <strong>要点</strong><ul>{currentAnswer.referenceAnswer.keyPoints.map(point => <li key={point}>{point}</li>)}</ul>
            <strong>解释</strong><p>{currentAnswer.referenceAnswer.explanation}</p>
          </div>
        )}
        <div className="next-assist__actions">
          <button
            type="button"
            className="next-assist__secondary"
            onClick={() => {
              setVariant(direction === draftDirection ? variant + 1 : 0);
              setDraftDirection(direction);
              setAiSuggested(false);
              setConfirmed(false);
            }}
          >
            <RefreshCw size={15} />
            {TEXT.again}
          </button>
          <button
            type="button"
            className="next-assist__primary"
            onClick={() => setConfirmed(true)}
          >
            <Check size={16} />
            {TEXT.confirm}
          </button>
        </div>
        {confirmed && (
          <p className="next-assist__confirmed" role="status">
            {TEXT.confirmed}
          </p>
        )}
      </div>
    </aside>
  );
}
