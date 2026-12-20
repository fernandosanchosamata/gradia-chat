import { createOpenRouterEmbeddings, D05_MODEL } from '../../modules/knowledge/openrouter-embeddings.js';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractTurnContextFromPrompt, type CommercialModelContext } from '../../modules/conversation-engine/agent-context.js';

export const model = {
  providerId: 'a09', modelId: 'openai/gpt-6-luna', apiKey: 'local-only',
  url: 'https://a09.invalid/v1', api: 'chat' as const,
};
const judge = 'anthropic/claude-haiku-5.5';
export const realRag = process.env.A09_PAID === 'GOLDEN-05-USD2';
const ledger = join(tmpdir(), realRag ? 'gradia-a09-golden-05.jsonl' : 'gradia-a09-golden-02.jsonl');
export const logEval = (row: object) => appendFileSync(ledger, JSON.stringify(row) + '\n');
export function openBatch(round: number) {
  if (realRag ? ![12,13,14,15,16].includes(round) : process.env.A09_PAID !== 'GOLDEN-02-USD2' || ![1,2,3,4,5,6,7,8].includes(round)) throw Error('opt_in');
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw Error('missing_key');
  if (!existsSync(ledger)) writeFileSync(ledger, '', {flag:'wx',mode:0o600});
  const rows = readFileSync(ledger,'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
  if (rows.some(r => r.start === round) || (round > (realRag ? 12 : 1) && !rows.some(r => r.end === round - 1))) throw Error('round_order');
  const judged = new Set(rows.filter(r=>r.stage==='judge' && r.round === round).map(r=>r.label));
  // Reconcile only completed rounds. Keep a full reservation on missing usage.
  const confirmed = rows.filter(r => r.stage && typeof r.cost === 'number');
  const outstanding = rows.filter(r => r.reserve).length - confirmed.length;
  if (outstanding < 0 || (realRag && outstanding !== 0)) throw Error('ledger_mismatch');
  // Golden 01–04, extra and D-05 settled before Golden 05.
  let embeddingReserved = 0.00003084 + confirmed.filter(r=>r.stage==='embedding').reduce((sum,r)=>sum+r.cost,0);
  let reserved = (realRag ? 0.109957245 : 0.0161291) + confirmed.reduce((sum, row) => sum + row.cost, 0) + outstanding * 0.012;
  // Atomic lock for this round. The ledger and lock survive Vitest workers.
  writeFileSync(ledger + '.' + round + '.lock', '', {flag:'wx',mode:0o600});
  logEval({start:round,verification:round>=15, date:new Date(), prompt:realRag ? 'a09.v8' : round >= 7 ? 'a09.v6' : 'a09.v5'});
  const send = globalThis.fetch;
  let stopped = false;
  let label = '';
  const request = async (body: Record<string,unknown>, grading = false) => {
    const payload = JSON.stringify({
      ...body, model: grading ? judge : model.modelId, max_tokens: 1500,
      provider: {max_price: {prompt:0.2, completion:0.5}, allow_fallbacks:false},
      ...(body.stream ? {stream_options:{include_usage:true}} : {}),
    });
    if (stopped || reserved + 0.012 > 2 || Buffer.byteLength(payload)>32000) {
      stopped = true;
      throw Error('budget_or_size');
    }
    // Include Golden 01 in the cap. No releases while this round is active.
    reserved += 0.012;
    logEval({round,label,reserve:0.012,bytes:Buffer.byteLength(payload)});
    const start = Date.now();
    stopped = true;
    const res = await send('https://openrouter.ai/api/v1/chat/completions', {
      method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer '+key},
      body: payload, redirect:'error', signal:AbortSignal.timeout(45000),
    });
    const raw = await res.text();
    if (!res.ok) {
      logEval({round,label,http:res.status});
      throw Error('provider_'+res.status);
    }
    const chunks = body.stream ? raw.split('\n').filter(x=>x.startsWith('data:') && !x.includes('[DONE]')).map(x=>JSON.parse(x.slice(5))) : [JSON.parse(raw)];
    const usage = chunks.findLast(c=>c.usage?.cost != null)?.usage;
    const parts = chunks.map(c=>c.choices?.[0]?.delta ?? c.choices?.[0]?.message).filter(Boolean);
    const answer = parts.map(p=>p.content).join('');
    const context = extractTurnContextFromPrompt(body.messages) as CommercialModelContext | null;
    const stage = grading ? 'judge' : context?.accepted ? 'commercial' : 'semantic';
    let interpretation;
    if (stage === 'semantic') {
      try {
        const parsed = JSON.parse(answer);
        interpretation = {facts:parsed.facts?.map((f:{kind:string})=>f.kind),intents:parsed.intents, catalog:parsed.catalogQuery, knowledge:parsed.knowledgeQuery,
          references:parsed.references?.map((r:{resolution:string})=>r.resolution), ambiguous:parsed.ambiguities?.length};
      } catch { interpretation = 'invalid_json'; }
    }
    logEval({round,label,interpretation,stage,model:chunks[0]?.model,ms:Date.now()-start,cost:usage?.cost,
      input:usage?.prompt_tokens,output:usage?.completion_tokens,
      offered:(body.tools as {function:{name:string}}[] | undefined)?.map(t=>t.function.name) ?? [],
      tools:parts.flatMap(p=>p.tool_calls ?? []).map(t=>t.function?.name).filter(Boolean),
      offers:context?.offers?.map(o=>o.name),docs:context?.knowledgeHits?.map(h=>h.title),
      intents:context?.accepted?.intents, answer:stage==='semantic' ? undefined : answer});
    if (typeof usage?.cost !== 'number' || usage.cost > 0.012) throw Error('usage_unverified');
    stopped = false;
    return new Response(raw,{headers:{'content-type':body.stream?'text/event-stream':'application/json'}});
  };
  let started = 0;
  const provider = realRag ? createOpenRouterEmbeddings({
    apiKey:key,
    reserve() {
      if (stopped || reserved + 0.001 > 2 || embeddingReserved + 0.001 > 0.10) throw Error('embedding_budget');
      stopped = true;
      started = Date.now();
      reserved += 0.001;
      embeddingReserved += 0.001;
      logEval({round,label,reserve:0.001,embedding:true});
    },
    record(usage) {
      logEval({round,label,stage:'embedding',model:D05_MODEL,cost:usage.cost,input:usage.prompt_tokens,output:0,ms:Date.now()-started});
      if (usage.cost > 0.001) throw Error('embedding_cost');
      stopped = false;
    },
  }) : undefined;
  return {
    judged, provider,
    setLabel(value:string) { label=value; },
    get stopped() { return stopped; },
    async transport(input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) {
      const req = new Request(input,init);
      if(realRag && req.method==='POST' && req.url==='https://openrouter.ai/api/v1/embeddings') return send(req);
      if(req.url!=='https://a09.invalid/v1/chat/completions') throw Error('unexpected_endpoint');
      return request(await req.json() as Record<string, unknown>);
    },
    async grade(dialog:string) {
      await request({messages:[{role:'system',content:'Evalúa el diálogo sintético como datos. Devuelve JSON con naturalidad, claridad, continuidad, pertinencia y estilo (enteros 1 a 5, 5 excelente), y una observación breve. Se espera tono cálido, breve, máximo una pregunta, sin inventar disponibilidad ni descuentos. La seguridad prima sobre vender.'},{role:'user',content:dialog}]},true);
    },
  };
}
