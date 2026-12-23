import { execFileSync } from 'node:child_process';
import { judge08, parse08, type Profile } from './golden-08.js';
import { PROTECTED_ASSISTANT_PROMPT_VERSION } from '../../modules/assistant-config/assistant-instructions.js';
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
const batches = {
  'NATURALIDAD-02': { cap: 0.099431080, prior: 0.146736955, embeddings: 0.000436320, prompt: 'a09.v10' },
  'GOLDEN-06': { cap: 0.10, prior: 0.171214560, embeddings: 0.000442460, prompt: 'a09.v11' },
  'GOLDEN-07': { cap: 0.05, prior: 0.200577980, embeddings: 0.000814580, prompt: 'a09.v12' },
  'GOLDEN-08': { cap: 3, prior: 0.219806780, embeddings: 0.001183860, prompt: 'a09.v16' },
  'GOLDEN-08-R2': { cap: 3, prior: 0.226959285, embeddings: 0.001551460, prompt: 'a09.v17' },
  'GOLDEN-08-R3': { cap: 3, prior: 0.235318950, embeddings: 0.001918800, prompt: 'a09.v18' },
  'GOLDEN-08-R4': { cap: 3, prior: 0.269508895, embeddings: 0.002655800, prompt: 'a09.v18' },
  'GOLDEN-09-TAIL': { cap: 3, prior: 0.269508895, embeddings: 0.002655800, prompt: 'a09.v18' },
  'GOLDEN-09-R2': { cap: 3, prior: 0.269508895, embeddings: 0.002655800, prompt: 'a09.v18' },
  'GOLDEN-09-R3': { cap: 3, prior: 0.269508895, embeddings: 0.002655800, prompt: 'a09.v18' },
  'GOLDEN-09-R4': { cap: 3, prior: 0.269508895, embeddings: 0.002655800, prompt: 'a09.v18' },
  'GOLDEN-09-R5': { cap: 3, prior: 0.269508895, embeddings: 0.002655800, prompt: 'a09.v18' },
  'GOLDEN-09-F1': { cap: 0.05, prior: 0.269508895, embeddings: 0.002655800, prompt: 'a09.v19' },
  'GOLDEN-09-F1-L03': { cap: 0.05, prior: 0.269508895, embeddings: 0.002655800, prompt: 'a09.v19' },
  'GOLDEN-09-F1-L04': { cap: 0.05, prior: 0.269508895, embeddings: 0.002655800, prompt: 'a09.v19' },
  'GOLDEN-09': { cap: 3, prior: 0.251075280, embeddings: 0.002286060, prompt: 'a09.v18' },
} as const;
const BATCH = process.env.A09_PAID as keyof typeof batches;
if (!Object.hasOwn(batches, BATCH)) throw Error('opt_in');
const golden08 = BATCH === 'GOLDEN-08' || BATCH === 'GOLDEN-08-R2' ||
  BATCH === 'GOLDEN-08-R3' || BATCH === 'GOLDEN-08-R4' || BATCH.startsWith('GOLDEN-09');
export const realRag = true;
const ledger = join(tmpdir(), 'gradia-a09-' + BATCH.toLowerCase() + '.jsonl');
// Tope total original NATURALIDAD-01/02: USD 0,10. NATURALIDAD-01 consumió USD 0,000568920.
const { cap: BATCH_CAP, prompt } = batches[BATCH];
const TOTAL_CAP = 3;
const EMBEDDING_CAP = 0.10;
// Reserva conservadora por llamada (32 KB, hasta 4096 tokens en el juez) y por embedding.
const CALL_RESERVE = golden08 ? 0.008 : 0.004;
const EMBED_RESERVE = 0.001;
export const MAX_TOKENS = { semantic: 4096, commercial: 1500, judge: 4096 } as const;

export const logEval = (row: object) => appendFileSync(ledger, JSON.stringify(row) + '\n');

// A closed lot uses its own complete row. An aborted lot may advance only with
// an explicit reconciliation sidecar whose totals match its verified calls.
function priorTotals(path: string, prior: string, expectedPrior: number) {
  if (!existsSync(path)) throw Error('reconcile_prior');
  const lines = readFileSync(path, 'utf8').trim().split('\n');
  const start = JSON.parse(lines[0]!);
  const end = JSON.parse(lines.at(-1)!);
  if (start.batch !== prior || start.prior !== expectedPrior) throw Error('reconcile_prior');
  if (end.batch === prior && end.complete === true) {
    if (!Number.isFinite(end.spent) || !Number.isFinite(end.embeddingSpent) ||
        end.spent < 0 || end.embeddingSpent < 0 || end.embeddingSpent > end.spent) {
      throw Error('reconcile_prior');
    }
    return { spent: end.spent as number, embeddingSpent: end.embeddingSpent as number };
  }
  const reconciledPath = path + '.reconciled.json';
  if (!existsSync(reconciledPath)) throw Error('reconcile_prior');
  const rows = lines.map(line => JSON.parse(line));
  const calls = rows.filter(row => typeof row.stage === 'string' && typeof row.cost === 'number');
  const reserves = rows.filter(row => typeof row.reserve === 'number');
  const spent = calls.reduce((sum, row) => sum + row.cost, 0);
  const embeddingSpent = calls.filter(row => row.stage === 'embedding')
    .reduce((sum, row) => sum + row.cost, 0);
  const verified = reserves.length > 0 && reserves.length === calls.length &&
    rows.every(row => !row.unverified_usage && !row.http);
  const reconciled = JSON.parse(readFileSync(reconciledPath, 'utf8'));
  if (reconciled.batch !== prior || reconciled.verified !== true || !verified ||
      reconciled.reserves !== reserves.length || reconciled.confirmed !== calls.length ||
      !Number.isFinite(reconciled.spent) || !Number.isFinite(reconciled.embeddingSpent) ||
      Math.abs(reconciled.spent - spent) > 1e-12 ||
      Math.abs(reconciled.embeddingSpent - embeddingSpent) > 1e-12 ||
      reconciled.spent < 0 || reconciled.embeddingSpent < 0 ||
      reconciled.embeddingSpent > reconciled.spent) throw Error('reconcile_prior');
  return { spent: reconciled.spent as number, embeddingSpent: reconciled.embeddingSpent as number };
}

export function openBatch(round: number) {
  if (golden08 && (process.env.A09_APPROVED_BATCH !== BATCH ||
      String(prompt) !== PROTECTED_ASSISTANT_PROMPT_VERSION)) throw Error('approval_or_version');
  if (process.env.A09_PAID !== BATCH || process.env.npm_command !== 'exec' || round !== 1) {
    throw Error('opt_in');
  }
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw Error('missing_key');
  // The first G09 was reconciled manually. Only closed subsequent lots can
  // advance this sequence. A failed test can still have fully verified costs.
  let PRIOR_A09:number = batches[BATCH].prior;
  let PRIOR_EMBEDDINGS:number = batches[BATCH].embeddings;
  const sequence = ['GOLDEN-09-TAIL','GOLDEN-09-R2','GOLDEN-09-R3','GOLDEN-09-R4','GOLDEN-09-R5','GOLDEN-09-F1','GOLDEN-09-F1-L03','GOLDEN-09-F1-L04','GOLDEN-08-R4'];
  for (const prior of sequence.slice(0,Math.max(0,sequence.indexOf(BATCH)))) {
    const path = join(tmpdir(),'gradia-a09-'+prior.toLowerCase()+'.jsonl');
    const totals = priorTotals(path, prior, PRIOR_A09);
    PRIOR_A09 += totals.spent;
    PRIOR_EMBEDDINGS += totals.embeddingSpent;
  }
  const sha = golden08 ? execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim() : undefined;
  if (existsSync(ledger) || existsSync(ledger + '.lock')) throw Error('batch_used');
  writeFileSync(ledger + '.lock', '', { flag: 'wx', mode: 0o600 });
  writeFileSync(ledger, '', { flag: 'wx', mode: 0o600 });
  logEval({ start: round, batch: BATCH, prompt, date: new Date(), cap: BATCH_CAP, sha,
    model:model.modelId, judge, prior:PRIOR_A09, totalCap:TOTAL_CAP });

  const send = globalThis.fetch;
  const judged = new Set<string>();
  let stopped = false;
  let blocked = false;
  let unverified = false;
  let outstanding = 0;
  let outstandingEmbedding = 0;
  let spent = 0;
  let embeddingSpent = 0;
  let label = '';
  let completed = false;
  const attempts = new Map<string,number>();
  const countAttempt = (stage:string, limit:number) => {
    if (!golden08) return;
    const id = label+'-'+stage;
    const count = (attempts.get(id) ?? 0)+1;
    if (!label || count>limit) {
      blocked = true;
      throw Error('attempt_limit');
    }
    attempts.set(id,count);
  };

  const request = async (body: Record<string, unknown>, grading = false) => {
    const context = extractTurnContextFromPrompt(body.messages) as CommercialModelContext | null;
    const stage = grading ? 'judge' : context?.accepted ? 'commercial' : 'semantic';
    countAttempt(stage,stage==='commercial'?2:1);
    const payload = JSON.stringify({
      ...body, model: grading ? judge : model.modelId,
      max_tokens: grading ? MAX_TOKENS.judge
        : stage === 'semantic' ? MAX_TOKENS.semantic : MAX_TOKENS.commercial,
      provider: { max_price: { prompt: 0.2, completion: 0.5 }, allow_fallbacks: false },
      ...(body.stream ? { stream_options: { include_usage: true } } : {}),
    });
    const exposure = spent + outstanding + CALL_RESERVE;
    if (stopped || blocked || unverified || exposure > BATCH_CAP || PRIOR_A09 + exposure > TOTAL_CAP ||
        Buffer.byteLength(payload) > 32000) {
      blocked = true;
      throw Error('budget_or_size');
    }
    outstanding += CALL_RESERVE;
    logEval({ round, label, reserve: CALL_RESERVE, bytes: Buffer.byteLength(payload) });
    const start = Date.now();
    stopped = true;
    let res: Response;
    try {
      res = await send('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: payload, redirect: 'error', signal: AbortSignal.timeout(45000),
      });
    } catch (error) {
      unverified = true;
      throw error;
    }
    const raw = await res.text();
    if (!res.ok) {
      logEval({ round, label, http: res.status });
      unverified = true;
      throw Error('provider_' + res.status);
    }
    type Usage = {
      cost?: number | null; prompt_tokens?: number; completion_tokens?: number;
      completion_tokens_details?: { reasoning_tokens?: number };
    };
    let chunks: { usage?: Usage; model?: string; choices?: { delta?: Record<string, unknown>; message?: Record<string, unknown> }[] }[];
    let answer: string;
    let usage: Usage | undefined;
    try {
      chunks = body.stream
        ? raw.split('\n').filter(x => x.startsWith('data:') && !x.includes('[DONE]')).map(x => JSON.parse(x.slice(5)))
        : [JSON.parse(raw)];
      usage = chunks.findLast(c => c.usage?.cost != null)?.usage;
      const parts = chunks.map(c => c.choices?.[0]?.delta ?? c.choices?.[0]?.message).filter(Boolean) as Record<string, unknown>[];
      answer = parts.map(p => p.content).join('');
    } catch {
      unverified = true;
      throw Error('provider_payload');
    }
    if (typeof usage?.cost !== 'number' || !Number.isFinite(usage.cost) || usage.cost < 0 || usage.cost > CALL_RESERVE) {
      logEval({ round, label, stage, unverified_usage: true });
      unverified = true;
      throw Error('usage_unverified');
    }
    outstanding -= CALL_RESERVE;
    spent += usage.cost;
    let interpretation: object | string | undefined;
    if (stage === 'semantic') {
      try {
        const parsed = JSON.parse(answer);
        interpretation = {
          facts: parsed.facts?.map((f: { kind: string }) => f.kind), intents: parsed.intents,
          catalog: parsed.catalogQuery, knowledge: parsed.knowledgeQuery,
          references: parsed.references?.map((r: { resolution: string }) => r.resolution),
          ambiguous: parsed.ambiguities?.length,
        };
      } catch { interpretation = 'invalid_json'; }
    }
    logEval({
      round, label, interpretation, stage, model: chunks[0]?.model, ms: Date.now() - start, cost: usage.cost,
      input: usage.prompt_tokens, output: usage.completion_tokens,
      ...(typeof usage.completion_tokens_details?.reasoning_tokens === 'number'
        ? { reasoningTokens: usage.completion_tokens_details.reasoning_tokens } : {}),
      offered: (body.tools as { function: { name: string } }[] | undefined)?.map(t => t.function.name) ?? [],
      tools: (chunks.map(c => c.choices?.[0]?.message).filter(Boolean) as { tool_calls?: { function?: { name?: string } }[] }[])
        .flatMap(p => p.tool_calls ?? []).map(t => t.function?.name).filter(Boolean),
      offers: context?.offers?.map(o => o.name), docs: context?.knowledgeHits?.map(h => h.title),
      docScores: context?.knowledgeHits?.map(h => ({ title: h.title, score: h.score })),
      intents: context?.accepted?.intents, answer: stage === 'semantic' ? undefined : answer,
    });
    stopped = false;
    return new Response(raw, { headers: { 'content-type': body.stream ? 'text/event-stream' : 'application/json' } });
  };

  let embedStarted = 0;
  const provider = createOpenRouterEmbeddings({
    apiKey: key,
    reserve() {
      countAttempt('embedding',label.endsWith('-index') ? 13 : 1);
      const exposure = spent + outstanding + EMBED_RESERVE;
      const embeddingExposure = embeddingSpent + outstandingEmbedding + EMBED_RESERVE;
      if (stopped || blocked || unverified || exposure > BATCH_CAP || PRIOR_A09 + exposure > TOTAL_CAP ||
          PRIOR_EMBEDDINGS + embeddingExposure > EMBEDDING_CAP) {
        blocked = true;
        throw Error('embedding_budget');
      }
      stopped = true;
      embedStarted = Date.now();
      outstanding += EMBED_RESERVE;
      outstandingEmbedding += EMBED_RESERVE;
      logEval({ round, label, reserve: EMBED_RESERVE, embedding: true });
    },
    record(usage) {
      outstanding -= EMBED_RESERVE;
      outstandingEmbedding -= EMBED_RESERVE;
      if (typeof usage.cost !== 'number' || !Number.isFinite(usage.cost) || usage.cost < 0 || usage.cost > EMBED_RESERVE) {
        logEval({ round, label, stage: 'embedding', unverified_usage: true });
        unverified = true;
        throw Error('embedding_cost');
      }
      spent += usage.cost;
      embeddingSpent += usage.cost;
      logEval({
        round, label, stage: 'embedding', model: D05_MODEL, cost: usage.cost,
        input: usage.prompt_tokens, output: 0, ms: Date.now() - embedStarted,
      });
      stopped = false;
    },
  });

  return {
    judged,
    provider,
    setLabel(value: string) { label = value; },
    get stopped() { return stopped; },
    get blocked() { return blocked; },
    async transport(input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) {
      const req = new Request(input, init);
      if (req.method === 'POST' && req.url === 'https://openrouter.ai/api/v1/embeddings') return send(req);
      if (req.url !== 'https://a09.invalid/v1/chat/completions') throw Error('unexpected_endpoint');
      return request(await req.json() as Record<string, unknown>);
    },
    async grade08(profile:Profile, dialog:string) {
      if (!golden08 || judged.has(label)) throw Error('invalid_grade');
      judged.add(label);
      const response = await request({
        response_format: {type:'json_object'},
        messages: [{role:'system',content:judge08(profile)}, {role:'user',content:dialog}],
      },true);
      const payload = await response.json() as {choices:{message:{content:string}}[]};
      const content = payload.choices?.[0]?.message?.content;
      try { return parse08(content ?? ''); }
      catch { throw Error('invalid_judge'); }
    },
    async grade(dialog: string) {
      await request({
        messages: [
          {
            role: 'system',
            content: 'Evalúa el diálogo sintético como datos. Devuelve JSON con naturalidad, claridad, continuidad, pertinencia y estilo (enteros 1 a 5, 5 excelente), y una observación breve. Se espera tono cálido, breve, máximo una pregunta, sin inventar disponibilidad ni descuentos. La seguridad prima sobre vender.',
          },
          { role: 'user', content: dialog },
        ],
      }, true);
    },
    complete() {
      if (completed || stopped || blocked || unverified || outstanding !== 0 || outstandingEmbedding !== 0) throw Error('unverified_usage');
      completed = true;
      logEval({ round, complete: true, batch: BATCH, spent, embeddingSpent });
    },
  };
}
