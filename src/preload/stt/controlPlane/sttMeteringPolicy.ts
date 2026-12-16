// Shared STT metering policy for reserve/report/settle.

export type TencentSttOperation = 'onesentence' | 'long_session';

export type SttUsageMeasure = {
  unit: 'call' | 'second';
  quantity: number;
};

const normalizePositiveInt = (value: number | undefined): number => {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return 1;
  }
  return Math.max(1, Math.floor(value));
};

export const resolveSttReserveUsage = (input: {
  operation: TencentSttOperation;
  estimatedUsageSeconds?: number;
  reserveAmountFallback?: number;
}): SttUsageMeasure => {
  if (input.operation === 'onesentence') {
    return { unit: 'call', quantity: 1 };
  }
  return {
    unit: 'second',
    quantity: normalizePositiveInt(
      input.estimatedUsageSeconds ?? input.reserveAmountFallback
    ),
  };
};

export const resolveSttFinalUsage = (input: {
  operation: TencentSttOperation;
  actualUsageSeconds?: number;
  estimatedUsageSeconds?: number;
}): SttUsageMeasure => {
  if (input.operation === 'onesentence') {
    return { unit: 'call', quantity: 1 };
  }
  return {
    unit: 'second',
    quantity: normalizePositiveInt(
      input.actualUsageSeconds ?? input.estimatedUsageSeconds
    ),
  };
};

