import { ArrowLeft, ArrowRight, ChevronRight, Sparkles } from 'lucide-react';
// 完整应用外壳内的模拟面试视觉实验；所有面试状态均为本地模拟。
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { MockInterviewAnswer } from './MockInterviewAnswer';
import { MockInterviewPreparation } from './MockInterviewPreparation';
import { MockQuestionControls } from './MockQuestionControls';
import { ProductStageApplication } from './productStage/ProductStageApplication';
import './mockInterviewJourney.css';

type Phase = 'home' | 'prepare' | 'interview' | 'review';
type Difficulty = '轻松' | '标准' | '挑战';

/** 实验内容始终挂载在真实应用的内容区域内。 */
export function MockInterviewJourney() {
  const [phase, setPhase] = useState<Phase>('home');
  const [host, setHost] = useState<Element | null>(null);
  const [list, setList] = useState<Element | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('标准');
  const [listening, setListening] = useState(false);
  const [answer, setAnswer] = useState('');
  const [index, setIndex] = useState(0);
  const [auto, setAuto] = useState(true);
  const [reading, setReading] = useState(false);
  const [autoRead, setAutoRead] = useState(true);
  const [draft, setDraft] = useState('');
  const readingTimer = useRef<number | null>(null);
  useEffect(() => {
    let active = true;
    const connect = () => {
      if (!active) return;
      const content = document.querySelector(
        '[data-testid="main-shell-content-scroll"]'
      );
      if (content) setHost(content);
      const item = document.querySelector('[data-testid="session-item"]');
      if (item?.parentElement) setList(item.parentElement);
      if (
        document.querySelector('[aria-label="许可协议"]') ||
        document.body.textContent?.includes('首次启动 · 协议版本')
      ) {
        useSettingsStore.setState({ acceptedEulaVersion: '1.0' });
      }
    };
    const observer = new MutationObserver(connect);
    observer.observe(document.body, { childList: true, subtree: true });
    connect();
    return () => {
      active = false;
      observer.disconnect();
    };
  }, []);
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element;
      if (
        target.closest(
          '[data-testid="replay-list"] button[aria-label="新建面试"]'
        )
      ) {
        event.preventDefault();
        event.stopPropagation();
        setPhase('home');
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  useEffect(() => {
    if (phase !== 'interview') return;
    if (!autoRead) {
      setReading(false);
      if (auto) setListening(true);
      return;
    }
    setReading(true);
    readingTimer.current = window.setTimeout(() => {
      setReading(false);
      if (auto) setListening(true);
    }, 4000);
    return () => {
      if (readingTimer.current !== null)
        window.clearTimeout(readingTimer.current);
    };
  }, [phase, index]);
  useEffect(() => {
    if (!listening) {
      setDraft('');
      return;
    }
    const steps = [
      '我会先确认',
      '我会先确认数据库与缓存的状态',
      '我会先确认数据库与缓存的状态，再检查失败重试',
    ];
    let position = 0;
    const timer = window.setInterval(() => {
      if (position < steps.length) setDraft(steps[position++] ?? '');
      else {
        setAnswer(
          current => current || '我会先确认数据库与缓存的状态，再检查失败重试。'
        );
        setDraft('');
        window.clearInterval(timer);
      }
    }, 1100);
    return () => window.clearInterval(timer);
  }, [listening, index]);
  const finish = () => {
    setPhase('review');
    const sample = [
      ...document.querySelectorAll<HTMLButtonElement>('button'),
    ].find(button =>
      button.textContent?.includes('[完整示例] 某B - 后端工程师')
    );
    sample?.click();
  };
  const questions = [
    '数据库更新成功但缓存删除失败时，如何保证最终一致性？',
    '如果重试队列持续积压，你会如何定位和处理？',
  ];
  return (
    <div className="mock-journey" data-phase={phase}>
      <ProductStageApplication />
      {list &&
        createPortal(
          <div className="mock-list-group">
            <span>模拟面试</span>
            <button onClick={() => setPhase('interview')}>
              后端开发工程师 <small>进行中</small>
            </button>
          </div>,
          list
        )}
      {host &&
        phase !== 'review' &&
        createPortal(
          <div className="mock-stage">
            {phase === 'home' && (
              <div className="mock-home">
                <div className="mock-orb" />
                <div className="mock-home-copy">
                  <span className="mock-eyebrow">YOUR INTERVIEW SPACE</span>
                  <h1>开启一次高质量面试。</h1>
                  <p>从一场真实面试，或一次从容的模拟练习开始。</p>
                  <div className="mock-home-actions">
                    <button
                      className="mock-primary"
                      onClick={() => {
                        const target =
                          document.querySelector<HTMLButtonElement>(
                            '[data-testid="empty-guide-new-interview"]'
                          );
                        target?.click();
                        setPhase('review');
                      }}
                    >
                      实时面试 <ArrowRight size={16} />
                    </button>
                    <button
                      className="mock-secondary"
                      onClick={() => setPhase('prepare')}
                    >
                      <Sparkles size={16} /> 模拟面试 <ArrowRight size={15} />
                    </button>
                  </div>
                  <div className="mock-home-hints">
                    <span>实时转写 · 回答辅助</span>
                    <span>简历驱动 · AI 面试官</span>
                  </div>
                </div>
              </div>
            )}
            {phase === 'prepare' && (
              <MockInterviewPreparation
                difficulty={difficulty}
                onDifficulty={setDifficulty}
                onBack={() => setPhase('home')}
                onStart={() => setPhase('interview')}
              />
            )}
            {phase === 'interview' && (
              <div className="mock-interview">
                <div className="mock-interview-top">
                  <button
                    className="mock-back"
                    onClick={() => setPhase('prepare')}
                  >
                    <ArrowLeft size={16} /> 面试准备
                  </button>
                  <div>
                    <span className="mock-round">模拟面试 · {difficulty}</span>
                    <button className="mock-end" onClick={finish}>
                      结束面试
                    </button>
                  </div>
                </div>
                <div className="mock-question">
                  <div className="mock-question-meta">
                    <span>问题 {String(index + 1).padStart(2, '0')}</span>
                    <MockQuestionControls
                      reading={reading}
                      listening={listening}
                      autoRead={autoRead}
                      onAutoRead={setAutoRead}
                      onRead={() => setReading(!reading)}
                    />
                  </div>
                  <h1>{questions[index % questions.length]}</h1>
                </div>
                <MockInterviewAnswer
                  answer={answer}
                  draft={draft}
                  reading={reading}
                  listening={listening}
                  auto={auto}
                  onAuto={setAuto}
                  onAnswer={setAnswer}
                  onToggle={() => {
                    if (readingTimer.current !== null)
                      window.clearTimeout(readingTimer.current);
                    setReading(false);
                    setListening(!listening);
                  }}
                />
                <div className="mock-next">
                  <span>回答完成后，面试官将根据内容继续提问</span>
                  <button
                    className={
                      listening || answer ? 'mock-primary' : 'mock-secondary'
                    }
                    onClick={() => {
                      setIndex(index + 1);
                      setAnswer('');
                      setListening(false);
                    }}
                  >
                    提交回答 <ChevronRight size={17} />
                  </button>
                </div>
              </div>
            )}
          </div>,
          host
        )}
    </div>
  );
}
