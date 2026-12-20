import { describe, expect, it } from 'vitest';
import { acceptTurnFacts } from '../../modules/conversation-engine/fact-validation.js';
import { semanticTurnSchema } from '../../modules/conversation-engine/semantic-schema.js';

function infer(message: string, evidence: string, previous = '', value = evidence) {
  const raw = semanticTurnSchema.parse({ intents:['preference'], facts:[
    { kind:'preference', operation:'add', evidence, value },
  ] });
  return acceptTurnFacts(raw, message, previous).map(f => f.value);
}

describe('A09 evidencia de preferencias', () => {
  it('rechaza preguntas aun si el intérprete afirmó detectar una preferencia', () => {
    expect(infer('¿Qué otra opción hay que cueste menos?', 'cueste menos')).toEqual([]);
    expect(infer('What if I prefer the cheaper one?', 'cheaper')).toEqual([]);
    expect(infer('No prefiero virtual.', 'virtual')).toEqual([]);
    expect(infer('Prefiero presencial.', 'presencial', '', 'virtual')).toEqual(['presencial']);
  });

  it('separa una declaración explícita de la pregunta contigua', () => {
    expect(infer('Prefiero virtual, ¿cuánto cuesta?', 'virtual')).toEqual(['virtual']);
    expect(infer('I prefer pickup. What is the price?', 'pickup')).toEqual(['pickup']);
  });

  it('no persiste un día relativo sin un antecedente único', () => {
    for (const prior of ['', '¿El lunes o el domingo?', 'No puedo el domingo ni el martes.']) {
      expect(infer('Solo puedo ese día.', 'ese día', prior)).toEqual([]);
    }
    expect(infer('Solo puedo ese día.', 'ese día', '¿Abren el sábado por la tarde?'))
      .toEqual(['Solo puedo el sábado por la tarde']);
  });
});
