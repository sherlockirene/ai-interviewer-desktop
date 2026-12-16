import * as React from 'react';
import { ResizableSplitter } from 'renderer/shared/ui/ResizableSplitter';
import type { AnswerPayload } from '../answerArea/AnswerArea.types';
import {
  type TeleprompterHeightMode,
  TeleprompterPanel,
  type TeleprompterScrollDriver,
} from '../answerArea/teleprompter/TeleprompterPanel';
import { TeleprompterSettingsPopup } from '../answerArea/teleprompter/TeleprompterSettingsPopup';
import type {
  TeleprompterFontSize,
  TeleprompterLineHeight,
} from '../answerArea/teleprompter/useTeleprompterSettings';

interface TeleprompterResizablePanelProps {
  leftWidthPercent: number;
  onResize: (leftWidthPercent: number) => void;
  onResizeEnd: () => void;
  answer?: AnswerPayload;
  width: number;
  fontSize: TeleprompterFontSize;
  lineHeight: TeleprompterLineHeight;
  autoScroll: boolean;
  scrollSpeed: number;
  onWidthChange: (width: number) => void;
  onFontSizeChange: (fontSize: TeleprompterFontSize) => void;
  onLineHeightChange: (lineHeight: TeleprompterLineHeight) => void;
  onAutoScrollChange: (autoScroll: boolean) => void;
  onScrollSpeedChange: (scrollSpeed: number) => void;
  repeatScroll: boolean;
  repeatDelay: number;
  heightMode?: TeleprompterHeightMode;
  scrollDriver?: TeleprompterScrollDriver;
  onRepeatScrollChange: (value: boolean) => void;
  onRepeatDelayChange: (value: number) => void;
}

export const TeleprompterResizablePanel = React.memo(
  function TeleprompterResizablePanel({
    leftWidthPercent,
    onResize,
    onResizeEnd,
    answer,
    width,
    fontSize,
    lineHeight,
    autoScroll,
    scrollSpeed,
    onWidthChange,
    onFontSizeChange,
    onLineHeightChange,
    onAutoScrollChange,
    onScrollSpeedChange,
    repeatScroll,
    repeatDelay,
    heightMode = 'fill',
    scrollDriver,
    onRepeatScrollChange,
    onRepeatDelayChange,
  }: TeleprompterResizablePanelProps) {
    return (
      <>
        <ResizableSplitter
          leftWidthPercent={leftWidthPercent}
          onResize={onResize}
          onResizeEnd={onResizeEnd}
          minLeftPercent={50}
          maxLeftPercent={80}
        />

        <div
          className={[
            'relative flex min-h-0 flex-col',
            'min-w-0 flex-none',
          ].join(' ')}
          style={{
            width: `${100 - leftWidthPercent}%`,
            overscrollBehavior: 'contain',
          }}
          data-right-panel
        >
          <div className="absolute right-3 top-3 z-20">
            <TeleprompterSettingsPopup
              width={width}
              fontSize={fontSize}
              lineHeight={lineHeight}
              autoScroll={autoScroll}
              scrollSpeed={scrollSpeed}
              onWidthChange={onWidthChange}
              onFontSizeChange={onFontSizeChange}
              onLineHeightChange={onLineHeightChange}
              onAutoScrollChange={onAutoScrollChange}
              onScrollSpeedChange={onScrollSpeedChange}
              repeatScroll={repeatScroll}
              repeatDelay={repeatDelay}
              onRepeatScrollChange={onRepeatScrollChange}
              onRepeatDelayChange={onRepeatDelayChange}
            />
          </div>
          <div
            className={
              heightMode === 'adaptive'
                ? 'min-w-0 overflow-hidden rounded-2xl'
                : 'min-h-0 flex-1 overflow-hidden rounded-2xl'
            }
          >
            <TeleprompterPanel
              answer={answer}
              width={width}
              fontSize={fontSize}
              lineHeight={lineHeight}
              autoScroll={autoScroll}
              scrollSpeed={scrollSpeed}
              repeatScroll={repeatScroll}
              repeatDelay={repeatDelay}
              heightMode={heightMode}
              scrollDriver={scrollDriver}
            />
          </div>
        </div>
      </>
    );
  }
);
