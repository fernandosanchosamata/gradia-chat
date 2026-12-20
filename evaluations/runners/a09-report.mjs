// Offline only. Read a synthetic Golden ledger and project an allowlist of fields.
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const batch = process.argv[2] ?? '01';
assert.ok(['01', '02', '03', 'extra', 'extra-01'].includes(batch));
const extension = batch.startsWith('extra');
const rounds = extension ? (batch === 'extra-01' ? [6] : [6, 8]) : batch === '02' ? [1, 2, 3, 4, 5] : batch === '03' ? [7] : [1, 2, 3];
const titles = { '01': 'Golden 01', '02': 'Golden 02', '03': 'Golden 03', 'extra': 'Golden extra', 'extra-01': 'Golden extra 01' };
const data = JSON.parse(readFileSync(new URL(extension ? '../datasets/a09-extra.json' : '../datasets/a09-golden.json', import.meta.url)));
const rows = readFileSync(join(tmpdir(), batch === '01' ? 'gradia-a09-golden-01.jsonl' : 'gradia-a09-golden-02.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line))
  .filter(r => rounds.includes(r.round ?? r.end ?? r.start));
const sum = (records, field) => records.reduce((n, row) => n + (row[field] ?? 0), 0);
const calls = rows.filter(r => r.stage);
assert.equal(rows.filter(r => r.reserve).length, calls.length);
assert.ok(sum(calls, 'cost') <= 2 && calls.every(r => r.cost >= 0 && r.cost <= 0.012));
const cell = text => String(text ?? '—').replaceAll('|',' / ').replaceAll('\n',' ').replaceAll('<','&lt;');
const print = console.log;
print('# '+titles[batch]+' · Conversaciones sintéticas del 19 de diciembre de 2026\n');
print('Ver [evaluación y límites](BL-A09_LOCAL.md). El estado corresponde al final del turno con respuesta. Las herramientas indican solicitudes del modelo. Una solicitud puede quedar bloqueada o ser redundante. Los candidatos rechazados no se entregaron.\n');
print('| Ronda | Intentados | Con respuesta | Fallidos | Omitidos | Llamadas | Entrada | Salida | USD |');
print('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
const scheduled = Object.values(data).flat().length;
for (const round of [...rounds,0]) {
  if (round) assert.ok(rows.some(r => r.end === round));
  const group = rows.filter(r => !round || r.round === round);
  const ok = group.filter(r => r.body).length;
  const failed = group.filter(r => r.failed).length;
  const counts = [ok+failed,ok,failed,scheduled*(round?1:rounds.length)-ok-failed,group.filter(r=>r.stage).length,
    sum(group,'input'),sum(group,'output'),sum(group,'cost').toFixed(9)];
  print('| '+[round || 'Total', ...counts].join(' | ')+' |');
}
print('\n| Etapa | Llamadas | Mediana ms | p95 ms | USD |');
print('| --- | ---: | ---: | ---: | ---: |');
for (const stage of ['semantic','commercial','judge','turno con respuesta']) {
  const group = stage.startsWith('turno') ? rows.filter(r=>r.msTurn) : calls.filter(r=>r.stage===stage);
  const times = group.map(r=>r.msTurn ?? r.ms).sort((a,b)=>a-b);
  const p = q => times[Math.ceil(q * times.length)-1] ?? '—';
  print('| '+[stage,group.length,p(.5),p(.95),stage.startsWith('turno')?'—':sum(group,'cost').toFixed(9)].join(' | ')+' |');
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
  print('\nUn guion en las puntuaciones indica que falta una valoración válida para esa ejecución.');
}
for (const [gc, turns] of Object.entries(data)) {
  print('\n## '+gc+'\n');
  for (const [i,prompt] of turns.entries()) {
    print('### '+(i+1)+'. '+prompt+'\n');
    print('| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia |');
    print('| --- | --- | --- | --- | --- |');
    for (const round of rounds) {
      const trace = rows.filter(r=>r.round===round && r.label===gc+'-'+(i+1));
      const body = trace.find(r=>r.body);
      const error = trace.find(r=>r.failed)?.failed.reasonCode;
      const candidate = trace.filter(r=>r.stage==='commercial').at(-1)?.answer;
      const sources = trace.find(r=>r.offers);
      const fields = [round,body?.body ?? (error ? error+(candidate?' · Candidato rechazado «'+candidate+'»':'') : 'Omitido'),
        sources ? [...sources.offers,...sources.docs.map(t=>'RAG · '+t)].join(', ') : null,
        trace.flatMap(r=>r.tools??[]).join(', '),
        body ? [body.selected,body.preference].filter(Boolean).join(', ') : trace.flatMap(r=>r.actions??[]).map(a=>a.actionType+' '+a.status).join(', ')];
      print('| '+fields.map(x=>cell(x||'—')).join(' | ')+' |');
    }
    print('');
  }
}
