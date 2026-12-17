import type { LogFields, Logger } from '../../infrastructure/observability/logger.js';

export interface RecordedLogEntry {
  level: 'debug' | 'info' | 'warn' | 'error';
  event: string;
  fields: LogFields;
}

export interface RecordingLogger extends Logger {
  entries: RecordedLogEntry[];
}

export function createRecordingLogger(): RecordingLogger {
  const entries: RecordedLogEntry[] = [];
  const push =
    (level: RecordedLogEntry['level']) =>
    (event: string, fields: LogFields = {}): void => {
      entries.push({ level, event, fields });
    };

  return {
    entries,
    debug: push('debug'),
    info: push('info'),
    warn: push('warn'),
    error: push('error'),
  };
}

export function createSilentLogger(): Logger {
  return {
    debug: () => undefined,
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
  };
}
