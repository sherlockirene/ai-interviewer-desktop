// Startup-only UI scale resolver for cross-display comfort consistency.
type ResolveMainScreenStartupScaleInput = {
  devicePixelRatio: number;
  viewportWidth: number;
};

const clampScale = (value: number): number => {
  return Math.min(1.18, Math.max(0.92, Number(value.toFixed(2))));
};

export const resolveMainScreenStartupScale = (
  input: ResolveMainScreenStartupScaleInput
): number => {
  const dpr = Number.isFinite(input.devicePixelRatio)
    ? Math.max(1, input.devicePixelRatio)
    : 1;
  const width = Number.isFinite(input.viewportWidth)
    ? Math.max(0, input.viewportWidth)
    : 0;

  if (dpr >= 1.8) {
    return clampScale(1.18);
  }
  if (dpr >= 1.4) {
    return clampScale(1.12);
  }
  if (dpr <= 1.1 && width >= 2500) {
    return clampScale(1.03);
  }
  if (dpr <= 1.1 && width >= 2100) {
    return clampScale(1.01);
  }
  return clampScale(1.02);
};

export const resolveMainScreenStartupScaleFromWindow = (): number => {
  if (typeof window === 'undefined') {
    return 1;
  }
  return resolveMainScreenStartupScale({
    devicePixelRatio: window.devicePixelRatio,
    viewportWidth: window.innerWidth,
  });
};
