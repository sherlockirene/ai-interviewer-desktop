export interface LoggerPort {
  debug(event: string, meta: Record<string, unknown>): void;
  info(event: string, meta: Record<string, unknown>): void;
  warn(event: string, meta: Record<string, unknown>): void;
  error(event: string, meta: Record<string, unknown>): void;
}
