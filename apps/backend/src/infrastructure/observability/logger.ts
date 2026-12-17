export type LogFields = Record<string, string | number | boolean | null | undefined>;

export interface Logger {
  debug(event: string, fields?: LogFields): void;
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
}

const severity: Record<'debug' | 'info' | 'warn' | 'error', number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export function createLogger(level: 'debug' | 'info' | 'warn' | 'error'): Logger {
  const threshold = severity[level];

  function emit(current: 'debug' | 'info' | 'warn' | 'error', event: string, fields?: LogFields): void {
    if (severity[current] < threshold) return;
    const record: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      level: current,
      event,
    };
    if (fields) {
      for (const [key, value] of Object.entries(fields)) {
        if (value !== undefined) record[key] = value;
      }
    }
    const line = JSON.stringify(record);
    if (current === 'error' || current === 'warn') {
      console.error(line);
    } else {
      console.log(line);
    }
  }

  return {
    debug: (event, fields) => emit('debug', event, fields),
    info: (event, fields) => emit('info', event, fields),
    warn: (event, fields) => emit('warn', event, fields),
    error: (event, fields) => emit('error', event, fields),
  };
}

export function sanitizeError(error: unknown): { name: string; code: string | null } {
  if (error instanceof Error) {
    const maybeCode = (error as { code?: unknown }).code;
    return {
      name: error.name,
      code: typeof maybeCode === 'string' ? maybeCode : null,
    };
  }
  return { name: 'UnknownError', code: null };
}
