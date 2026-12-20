// Offline only. Read a synthetic Golden ledger and project an allowlist of fields.
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const batch = process.argv[2] ?? '01';
assert.ok(['01', '02', '03', '04', '05', '05-check', '05-gc45', 'extra', 'extra-01'].includes(batch));
const extension = batch.startsWith('extra');
const gc45 = batch === '05-gc45';
const check = batch === '05-check' || gc45;
const fifth = batch === '05' || check;
const real = batch === '04' || fifth;
const prompt = fifth ? 'a09.v8' : 'a09.v7';
const priorCost = fifth ? 0.109957245 : 0.08230688;
const priorEmbeddings = fifth ? 0.00003084 : 0.00001530;
const rounds = gc45 ? [16] : check ? [15] : fifth ? [12,13,14] : real ? [9,10,11] : extension ? (batch === 'extra-01' ? [6] : [6, 8]) : batch === '02' ? [1, 2, 3, 4, 5] : batch === '03' ? [7] : [1, 2, 3];
const titles = { '05-gc45':'Golden 05 · Selección y preferencia en GC45', '05-check':'Golden 05 · Verificación focalizada', '05':'Golden 05', '04': 'Golden 04', '01': 'Golden 01', '02': 'Golden 02', '03': 'Golden 03', 'extra': 'Golden extra', 'extra-01': 'Golden extra 01' };
const dataset = name => JSON.parse(readFileSync(new URL('../datasets/a09-'+name+'.json',import.meta.url)));
const {GC07,GC45} = dataset('golden');
const cohorts = gc45 ? {16:{GC45}} : check ? {15:{GC07,GC45,GC06:dataset('extra').GC06}} : real ? {[rounds[0]]:dataset('golden'),[rounds[1]]:dataset('extra'),[rounds[2]]:dataset('long')} : {};
const data = real ? Object.assign({}, ...Object.values(cohorts)) : dataset(extension ? 'extra' : 'golden');
const ledger = readFileSync(join(tmpdir(), real ? 'gradia-a09-golden-'+(fifth?'05':batch)+'.jsonl' : batch === '01' ? 'gradia-a09-golden-01.jsonl' : 'gradia-a09-golden-02.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
const previous = check ? ledger.filter(r=>r.round<rounds[0] && r.stage) : [];
const rows = ledger.filter(r => rounds.includes(r.round ?? r.end ?? r.start));
const sum = (records, field) => records.reduce((n, row) => n + (row[field] ?? 0), 0);
const calls = rows.filter(r => r.stage);
const baseline = priorCost + sum(previous,'cost');
const embedded = priorEmbeddings + sum(previous.filter(c=>c.stage==='embedding'),'cost');
assert.equal(rows.filter(r => r.reserve).length, calls.length);
assert.ok(sum(calls, 'cost') <= 2 && calls.every(r => r.cost >= 0 && r.cost <= 0.012));
const cell = text => String(text ?? '—').replaceAll('|',' / ').replaceAll('\n',' ').replaceAll('<','&lt;');
const print = console.log;
print('# '+titles[batch]+' · Conversaciones sintéticas del '+(real ? '20' : '19')+' de diciembre de 2026\n');
print('Ver [evaluación y límites](BL-A09_LOCAL.md). El estado corresponde al final del turno con respuesta. Las herramientas indican solicitudes del modelo. Una solicitud puede quedar bloqueada o ser redundante. Los candidatos rechazados no se entregaron.\n');
if (real) {
  assert.ok(sum(calls,'cost') + baseline <= 2);
  assert.ok(sum(calls.filter(c=>c.stage==='embedding'),'cost') + embedded <= 0.10);
  for (const round of rounds) {
    assert.ok(rows.some(r=>r.round===round && r.indexed===4));
    assert.ok(rows.some(r=>r.start===round && r.prompt===prompt));
    assert.deepEqual(rows.filter(r=>r.round===round && r.gc).map(r=>r.gc), Object.keys(cohorts[round]));
  }
  if (gc45) {
    assert.ok(ledger.some(r=>r.start===16 && r.verification));
    assert.ok([12,13,14,15].every(n=>ledger.some(r=>r.end===n)));
    print('R16 ejecuta únicamente GC45 con el motor publicado hasta 0004474. Se controlan selección, preferencia, acciones aplicadas y lectura sin mutación después de recrear servicios en el cuarto turno. Envío simulado. El acumulado incluye R12–15.\n');
    const first = calls.find(c=>c.label==='GC45-1' && c.stage==='semantic');
    print('Intenciones del intérprete en el primer turno antes de la validación del servidor — '+cell(first?.interpretation?.intents?.join(', '))+'.\n');
  } else if (check) {
    assert.ok(ledger.some(r=>r.start===15 && r.verification));
    print('R15 verifica solo los tres casos con alertas de R12 y R13 después de ajustar recuperación, selección y guarda. Se recrearon servicios antes de GC45-4. Envío simulado. El acumulado incluye R12–14.\n');
  } else print((fifth ? 'R12, R13 y R14 repiten los once diálogos de Golden 04. Se exigieron detalles de ambas ofertas en GC06 y se admitió videollamada en GC07 y GC22.' : 'R9 y R10 repiten las nueve adaptaciones anteriores. R11 añade dos guiones sintéticos originales de ocho turnos.')+' Se recrearon los servicios antes de GC45-4, L01-5 y L02-5. La aceptación del envío se simuló.\n');
  print('Mastra con '+prompt+', GPT-6 Luna, juez selectivo Claude Haiku 5.5 y text-embedding-3-small vía OpenRouter. PgVector local con cuatro documentos por ronda y umbral 0,45. Las llamadas de embedding incluyen indexación y consultas. Los fallos interrumpen el diálogo y las alertas excluyen al juez.\n');
}
print('| Ronda | Intentados | Con respuesta | Fallidos | Omitidos | Llamadas | Entrada | Salida | USD |');
print('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
const scheduled = Object.values(data).flat().length;
for (const round of [...rounds,0]) {
  if (round) assert.ok(rows.some(r => r.end === round));
  const group = rows.filter(r => !round || r.round === round);
  const ok = group.filter(r => r.body).length;
  const failed = group.filter(r => r.failed).length;
  const counts = [ok+failed,ok,failed,(real && round ? Object.values(cohorts[round]).flat().length : scheduled*(round || real ? 1 : rounds.length))-ok-failed,group.filter(r=>r.stage).length,
    sum(group,'input'),sum(group,'output'),sum(group,'cost').toFixed(9)];
  print('| '+[round || 'Total', ...counts].join(' | ')+' |');
}
print('\n| Etapa | Llamadas | Mediana ms | p95 ms | USD |');
print('| --- | ---: | ---: | ---: | ---: |');
for (const stage of ['semantic','commercial',...(real?['embedding']:[]),'judge','turno con respuesta']) {
  const group = stage.startsWith('turno') ? rows.filter(r=>r.msTurn) : calls.filter(r=>r.stage===stage);
  const times = group.map(r=>r.msTurn ?? r.ms).sort((a,b)=>a-b);
  const p = q => times[Math.ceil(q * times.length)-1] ?? '—';
  print('| '+[stage,group.length,p(.5),p(.95),stage.startsWith('turno')?'—':sum(group,'cost').toFixed(9)].join(' | ')+' |');
}
if (real) {
  const embedding = calls.filter(c=>c.stage==='embedding');
  const queries = embedding.filter(c=>c.label!=='index');
  const withDocs = new Set(calls.filter(c=>c.docs?.length).map(c=>c.label));
  const checks = rows.flatMap(r=>r.errors ?? []);
  const amount = sum(calls,'cost');
  print('\nUSD '+(baseline+amount).toFixed(9)+' acumulados de 2. Embeddings acumulados USD '+(embedded+sum(embedding,'cost')).toFixed(9)+' de 0,10.');
  if (gc45) {
    print('\n'+(embedding.length-queries.length)+' llamadas de indexación y '+queries.length+' consultas de conocimiento durante GC45.');
  } else if (fifth) {
    const labels = new Set(queries.map(r=>r.label));
    print('\n'+(embedding.length-queries.length)+' llamadas de indexación y '+queries.length+' consultas en '+labels.size+' turnos. En '+[...labels].filter(l=>withDocs.has(l)).length+' de esos turnos llegó al generador al menos un documento.');
  } else print('\n'+(embedding.length-queries.length)+' llamadas de indexación y '+queries.length+' consultas. En '+queries.filter(c=>withDocs.has(c.label)).length+' consultas llegó al generador al menos un título. Esto mide presencia de contexto, no exhaustividad ni relevancia.');
  if (gc45) print('\nAlertas previas al juez en GC45 — '+checks.length+'.');
  else print('\n'+checks.length+' alertas previas al juez entre '+rows.filter(r=>r.gc).length+' conversaciones. El recuento de fallos de la tabla solo incluye turnos sin respuesta.');
}
if (batch !== '01') {
  print('\n## Controles y revisión cualitativa\n');
  print('Los controles previos verifican estado y respuestas en los turnos ejecutados. Una conversación sin alertas aún requiere revisar su contenido. Los dictámenes son por conversación y no acreditan efectos en base de datos.\n');
  print('| Ronda | Caso | Alertas previas al juez | Naturalidad | Claridad | Continuidad | Pertinencia | Estilo |');
  print('| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |');
  for (const r of rows.filter(x => x.gc)) {
    const judge = calls.find(c => c.round === r.round && c.label === r.gc+'-judge');
    let scores;
    if (judge) {
      const object = judge.answer.match(/\{[\s\S]*\}/)?.[0];
      try { scores = JSON.parse(object); } catch { scores = null; }
    }
    const metrics = ['naturalidad','claridad','continuidad','pertinencia','estilo']
      .map(key => Number.isInteger(scores?.[key]) ? scores[key] : '—');
    print('| '+[r.round,r.gc,r.errors.join(', ') || 'Ninguna',...metrics].join(' | ')+' |');
  }
  if (fifth && !check) print('\nGC32 recibió dos dictámenes por turno en lugar de uno por diálogo. Se excluye de las medias.');
  print('\nUn guion en las puntuaciones indica que falta una valoración válida para esa ejecución.');
}
for (const [gc, turns] of Object.entries(data)) {
  print('\n## '+gc+'\n');
  for (const [i,prompt] of turns.entries()) {
    print('### '+(i+1)+'. '+prompt+'\n');
    print('| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia |'+(real?' Consulta de conocimiento | Acciones registradas |':''));
    print('| --- | --- | --- | --- | --- |'+(real?' --- | --- |':''));
    for (const round of rounds) {
      if (real && !cohorts[round][gc]) continue;
      const trace = rows.filter(r=>r.round===round && r.label===gc+'-'+(i+1));
      const body = trace.find(r=>r.body);
      const error = trace.find(r=>r.failed)?.failed.reasonCode;
      const candidate = trace.filter(r=>r.stage==='commercial').at(-1)?.answer;
      const sources = trace.find(r=>r.offers);
      const fields = [round,body?.body ?? (error ? error+(candidate?' · Candidato rechazado «'+candidate+'»':'') : 'Omitido'),
        sources ? [...sources.offers,...sources.docs.map(t=>'RAG · '+t)].join(', ') : null,
        trace.flatMap(r=>r.tools??[]).join(', '),
        body ? [body.selected,body.preference].filter(Boolean).join(', ') : trace.flatMap(r=>r.actions??[]).map(a=>a.actionType+' '+a.status).join(', ')];
      if (real) {
        const query = trace.find(r=>r.interpretation)?.interpretation?.knowledge;
        fields.push(query, trace.flatMap(r=>r.actions??[]).map(a=>a.actionType+' '+a.status).join(', '));
      }
      print('| '+fields.map(x=>cell(x||'—')).join(' | ')+' |');
    }
    print('');
  }
}
