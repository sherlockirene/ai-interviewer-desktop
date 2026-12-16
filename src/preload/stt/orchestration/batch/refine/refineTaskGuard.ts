// Guard helpers for stable-prefix trimming on refine tasks.
export const applyStablePrefixGuard = (input: {
  taskStartMs: number;
  taskEndMs: number;
  taskPcm: Int16Array;
  stablePrefixEndMs: number;
  sampleRate: number;
  bypassGuard: boolean;
}):
  | {
      skip: true;
    }
  | {
      skip: false;
      taskStartMs: number;
      taskPcm: Int16Array;
    } => {
  if (input.bypassGuard || input.stablePrefixEndMs <= 0) {
    return {
      skip: false,
      taskStartMs: input.taskStartMs,
      taskPcm: input.taskPcm,
    };
  }
  if (input.taskEndMs <= input.stablePrefixEndMs) {
    return { skip: true };
  }
  if (input.taskStartMs >= input.stablePrefixEndMs) {
    return {
      skip: false,
      taskStartMs: input.taskStartMs,
      taskPcm: input.taskPcm,
    };
  }
  const trimMs = input.stablePrefixEndMs - input.taskStartMs;
  const trimSamples = Math.max(
    0,
    Math.min(
      input.taskPcm.length,
      Math.floor((trimMs / 1000) * input.sampleRate)
    )
  );
  return {
    skip: false,
    taskStartMs: input.stablePrefixEndMs,
    taskPcm: input.taskPcm.subarray(trimSamples),
  };
};
