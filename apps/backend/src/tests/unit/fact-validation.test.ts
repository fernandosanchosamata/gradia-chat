import { comparisonQueries, declaredChoice, knowledgeQueries } from '../../modules/conversation-engine/engine.js';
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

it('recupera una restricción literal omitida por el intérprete sin inferir preguntas o días ambiguos', () => {
  const raw = semanticTurnSchema.parse({intents:['availability']});
  const msg = 'Solo puedo ese día, ¿entonces ya quedó reservada?';
  expect(acceptTurnFacts(raw,msg,'¿Hay cupo el domingo por la mañana?')).toEqual([
    {kind:'preference', operation:'add', previousValue:null, value:'Solo puedo el domingo por la mañana'},
  ]);
  for (const prior of ['', 'El domingo o el lunes', 'El domingo no puedo']) {
    expect(acceptTurnFacts(raw,msg,prior)).toEqual([]);
  }
  for (const text of ['¿Solo puedo ese día?', 'Si solo puedo ese día, ¿qué hago?', 'No puedo ese día.']) {
    expect(acceptTurnFacts(raw,text,'El domingo')).toEqual([]);
  }
});

it('extrae el par de una comparación con la forma «diferencia hay entre»', () => {
  expect(comparisonQueries('¿Qué diferencia hay entre la consulta y el paquete de terapia?', '')).toEqual([
    'consulta',
    'paquete de terapia',
  ]);
  expect(comparisonQueries('¿Cuánto cuesta la consulta?', '')).toEqual([]);
});

it('separa dos ofertas explícitas al comparar sin ampliar preguntas sobre una sola', () => {
  const names = ['Plan básico','Plan Plus','Otro'];
  expect(knowledgeQueries('comparación','¿Qué diferencia hay entre Plan Basico y Plan Plus?',names)).toEqual(names.slice(0,2));
  expect(knowledgeQueries('duración','¿Cuánto dura Plan Plus?',names)).toEqual(['duración']);
  expect(knowledgeQueries('comparación','Compara Plan Plus y otro servicio',[])).toEqual(['comparación']);
});

it('reconoce solo la elección literal de una oferta única y descarta condicionales y preguntas', () => {
  const names = ['Plan Plus'];
  expect(declaredChoice('Quiero elegir el Plan Plus. Prefiero virtual.',names)).toBe(true);
  for (const text of ['¿Elijo el Plan Plus?', 'Quiero elegir el Plan Plus si hay cupo.', 'Elijo el Plan Plus. No, espera.', 'Elijo el Plan Plus. Prefiero otra opción.', 'Elijo el Plan']) {
    expect(declaredChoice(text,names)).toBe(false);
  }
  expect(declaredChoice('Elijo el Plan Plus.', [...names,...names])).toBe(false);
});
