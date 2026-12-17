import { describe, expect, it } from 'vitest';
import { sanitizeError } from '../../infrastructure/observability/logger.js';

describe('saneamiento de errores en observabilidad', () => {
  it('conserva solo nombre y código, nunca el mensaje potencialmente sensible', () => {
    const error = Object.assign(new Error('password=super-secreta'), { code: '23514' });
    const safe = sanitizeError(error);
    expect(safe).toEqual({ name: 'Error', code: '23514' });
    expect(JSON.stringify(safe)).not.toContain('super-secreta');
  });

  it('maneja valores que no son Error', () => {
    expect(sanitizeError('texto con secreto')).toEqual({ name: 'UnknownError', code: null });
    expect(sanitizeError(null)).toEqual({ name: 'UnknownError', code: null });
  });
});
