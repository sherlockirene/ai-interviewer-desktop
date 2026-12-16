// 中文：独立视觉实验；窗口按钮及快捷控件仅作为演示。
import { Bell, Blend, Minus, Pin, Square, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ProductStageApplication } from './productStage/ProductStageApplication';
import './windowToolbarPreview.css';

interface WindowToolbarPreviewProps {
  /** 中文：展示各平台的窗口控制布局。 */
  platform: 'mac' | 'windows';
  /** 中文：展示首页或已打开的示例会话。 */
  scene: 'home' | 'session';
}

export function WindowToolbarPreview({
  platform,
  scene,
}: WindowToolbarPreviewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [opacity, setOpacity] = useState(100);

  useEffect(() => {
    if (scene !== 'session') return;
    const root = rootRef.current;
    if (!root) return;
    let selected = false;
    const selectSession = () => {
      if (selected) return;
      const target = [
        ...root.querySelectorAll<HTMLButtonElement>('button'),
      ].find(button =>
        button.textContent?.includes('[完整示例] 某B - 后端工程师')
      );
      if (target) {
        selected = true;
        target.click();
      }
    };
    const observer = new MutationObserver(selectSession);
    observer.observe(root, { childList: true, subtree: true });
    selectSession();
    return () => observer.disconnect();
  }, [scene]);

  return (
    <div
      className="window-toolbar-preview"
      ref={rootRef}
      data-platform={platform}
    >
      <header className="window-toolbar-preview__bar">
        {platform === 'mac' ? (
          <div
            className="window-toolbar-preview__traffic"
            aria-label="macOS 窗口控制示意"
          >
            <i />
            <i />
            <i />
          </div>
        ) : (
          <div className="window-toolbar-preview__brand">
            <span>面</span>面试舱
          </div>
        )}
        <div className="window-toolbar-preview__title">
          {scene === 'home' ? '面试工作台' : '[完整示例] 某B - 后端工程师'}
        </div>
        <div className="window-toolbar-preview__actions">
          <button type="button" aria-label="通知" title="通知">
            <Bell size={16} />
            <span className="window-toolbar-preview__badge">1</span>
          </button>
          <button
            type="button"
            aria-label="窗口置顶"
            title="窗口置顶"
            aria-pressed={pinned}
            onClick={() => setPinned(!pinned)}
          >
            <Pin size={16} />
          </button>
          <div className="window-toolbar-preview__appearance">
            <button
              type="button"
              aria-label="外观"
              title="窗口透明度"
              aria-expanded={appearanceOpen}
              onClick={() => setAppearanceOpen(!appearanceOpen)}
            >
              <Blend size={16} />
            </button>
            {appearanceOpen && (
              <div className="window-toolbar-preview__popover">
                <div>
                  <span>窗口透明度</span>
                  <span>{opacity}%</span>
                </div>
                <input
                  aria-label="窗口透明度"
                  type="range"
                  min="60"
                  max="100"
                  value={opacity}
                  onChange={event => setOpacity(Number(event.target.value))}
                />
              </div>
            )}
          </div>
        </div>
        {platform === 'windows' && (
          <div
            className="window-toolbar-preview__windows"
            aria-label="Windows 窗口控制示意"
          >
            <button type="button" title="最小化">
              <Minus size={15} />
            </button>
            <button type="button" title="最大化">
              <Square size={12} />
            </button>
            <button type="button" title="关闭">
              <X size={15} />
            </button>
          </div>
        )}
      </header>
      <div className="window-toolbar-preview__content">
        <ProductStageApplication />
      </div>
    </div>
  );
}
