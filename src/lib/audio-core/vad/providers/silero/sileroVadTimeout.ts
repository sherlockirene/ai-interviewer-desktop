import type { SileroVadFallbackReason } from './sileroVadTypes';

export const withTimeout = async <T>(
	promise: Promise<T>,
	timeoutMs: number,
	timeoutReason: SileroVadFallbackReason
): Promise<
	| { ok: true; value: T }
	| {
			ok: false;
			reason: SileroVadFallbackReason;
			timedOut: boolean;
			errorMessage: string | null;
		}
> => {
	let timer: ReturnType<typeof setTimeout> | null = null;
	let didTimeout = false;
	try {
		const value = await Promise.race([
			promise,
			new Promise<never>((_, reject) => {
				timer = setTimeout(() => {
					didTimeout = true;
					reject(new Error(timeoutReason));
				}, timeoutMs);
			}),
		]);
		return { ok: true, value };
	} catch (error) {
		return {
			ok: false,
			reason: timeoutReason,
			timedOut: didTimeout,
			errorMessage: error instanceof Error ? error.message : String(error),
		};
	} finally {
		if (timer) {
			clearTimeout(timer);
		}
	}
};
