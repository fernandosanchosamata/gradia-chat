// Offline projection of the synthetic run. Do not include credentials, texts from D1 or vectors.
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const corpus = JSON.parse(readFileSync(new URL('../datasets/d05-horizonte.json', import.meta.url)));
const rows = readFileSync(join(tmpdir(),'gradia-d05-te3s-v1.jsonl'),'utf8').trim().split('\n').map(s => JSON.parse(s));
const calls = rows.filter(r => r.reserve);
const charges = rows.filter(r => r.cost !== undefined);
const total = charges.reduce((n,r) => n + r.cost, 0);
assert.equal(calls.length, charges.length);
assert.ok(total <= 0.1 && calls.length <= 50);
assert.ok(rows.some(r => r.complete) && rows.some(r => r.engineComplete));
console.log('# D-05 · Recuperación local con texto sintético · 2026-12-20\n');
console.log('Se enviaron '+charges.reduce((n,r)=>n+r.tokens,0)+' tokens en '+calls.length+' llamadas a OpenRouter por USD '+total.toFixed(8)+'. Incluye indexación y dos recorridos del motor.\n');
console.log('Se consultaron los tres primeros resultados sin corte para comparar umbrales. La columna final aplica 0,45 al primer resultado. El corte se ajustó tras observar los resultados y requiere validación independiente.\n');
console.log('| Grupo | Pregunta | Esperado | Primero | Coseno | Admitido |');
console.log('| --- | --- | --- | --- | ---: | --- |');
for (const r of rows.filter(r => r.split)) {
  const [question,expected] = corpus[r.split][r.index];
  assert.equal(expected,r.expected);
  const top = r.hits[0];
  console.log('| '+[r.split==='calibration'?'Calibración':'Validación',question,corpus.documents[expected]?.title ?? 'Ninguno',corpus.documents[top.doc].title,top.score.toFixed(4),top.score>=0.45?'Sí':'No'].join(' | ')+' |');
}
console.log('\n## Respuestas guardadas durante el ajuste\n');
console.log('La primera ejecución usó 0,36. La segunda usó 0,45. El tercer turno repite la primera pregunta con el documento de modalidades ya desactivado. Se generó texto con modelos deterministas.\n');
for (const r of rows.filter(r => r.turn)) console.log('- Turno '+r.turn+' · '+r.answer);
