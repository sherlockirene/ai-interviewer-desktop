// E05 候选人语音对应的转写节奏：按短句、停顿和补充说明分段推进。

type TranscriptPacingPoint = Readonly<{
  audioProgress: number;
  transcriptProgress: number;
}>;

const TRANSCRIPT_PACING: readonly TranscriptPacingPoint[] = [
  { audioProgress: 0, transcriptProgress: 0 },
  { audioProgress: 0.16, transcriptProgress: 0.08 },
  { audioProgress: 0.23, transcriptProgress: 0.08 },
  { audioProgress: 0.46, transcriptProgress: 0.36 },
  { audioProgress: 0.53, transcriptProgress: 0.36 },
  { audioProgress: 0.82, transcriptProgress: 0.72 },
  { audioProgress: 0.89, transcriptProgress: 0.72 },
  { audioProgress: 1, transcriptProgress: 1 },
] as const;

const transcriptProgressAt = (audioProgress: number): number => {
  const clamped = Math.min(1, Math.max(0, audioProgress));
  for (let index = 1; index < TRANSCRIPT_PACING.length; index += 1) {
    const next = TRANSCRIPT_PACING[index];
    if (!next || clamped > next.audioProgress) continue;
    const previous = TRANSCRIPT_PACING[index - 1];
    if (!previous) return next.transcriptProgress;
    const span = next.audioProgress - previous.audioProgress;
    const localProgress =
      span === 0 ? 1 : (clamped - previous.audioProgress) / span;
    return (
      previous.transcriptProgress +
      (next.transcriptProgress - previous.transcriptProgress) * localProgress
    );
  }
  return 1;
};

export const transcriptAtProgress = (
  text: string,
  audioProgress: number
): string => {
  const transcriptProgress = transcriptProgressAt(audioProgress);
  if (transcriptProgress <= 0) return '';
  if (transcriptProgress >= 1) return text;
  return text.slice(
    0,
    Math.max(1, Math.floor(text.length * transcriptProgress))
  );
};
