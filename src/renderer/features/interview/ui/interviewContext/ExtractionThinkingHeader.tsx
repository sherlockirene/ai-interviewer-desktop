import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import type React from 'react';
import type { AiPerformanceMetrics } from 'renderer/domain/ai/contracts';
import { formatTokenTelemetry } from 'renderer/shared/ui/StatusBar/tokenTelemetryText';

const formatExtractionLiveTelemetry = (input: {
  tokenTelemetry?: AiTokenTelemetrySnapshot;
  performance?: AiPerformanceMetrics | null;
}): string => {
  const segments: string[] = [];
  if (input.tokenTelemetry) {
    const tokenText = formatTokenTelemetry(input.tokenTelemetry);
    if (tokenText) {
      segments.push(tokenText);
    }
  }
  if (typeof input.performance?.firstTokenLatencyMs === 'number') {
    const duration = input.performance.firstTokenLatencyMs;
    segments.push(
      duration >= 1000
        ? `${(duration / 1000).toFixed(1)}s`
        : `${Math.round(duration)}ms`
    );
  }
  return segments.join(' · ');
};

export const ExtractionThinkingHeader: React.FC<{
  isLoading: boolean;
  tokenTelemetry?: AiTokenTelemetrySnapshot;
  performance?: AiPerformanceMetrics | null;
  label?: string;
}> = ({ isLoading, tokenTelemetry, performance, label = 'thinking' }) => {
  const telemetryText = formatExtractionLiveTelemetry({
    tokenTelemetry,
    performance,
  });

  return (
    <div
      data-thinking-header
      className="flex w-full items-center justify-between px-1 py-1.5"
    >
      <div className="flex items-center gap-2">
        {isLoading && (
          <span className="relative flex h-2 w-2" data-loading-indicator>
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--chart-3)] opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--chart-3)]" />
          </span>
        )}
        <span className="text-xs font-medium text-[var(--ui-text-secondary)]">
          {isLoading ? `${label}...` : label}
        </span>
      </div>
      {telemetryText && (
        <span className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
          {telemetryText}
        </span>
      )}
    </div>
  );
};
