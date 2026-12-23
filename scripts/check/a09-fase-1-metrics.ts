import { Agent } from '@mastra/core/agent';
import { MastraLanguageModelV2Mock } from '@mastra/core/test-utils/llm-mock';
import { performance } from 'node:perf_hooks';
import type { CatalogOffer } from '../../apps/backend/src/modules/catalog/catalog-contracts.js';
import { commercialResponseSchema, validateCommercialResponseBlocks } from '../../apps/backend/src/modules/conversation-engine/commercial-blocks.js';
import { guardComposedResponse, guardResponseProseBlocks } from '../../apps/backend/src/modules/conversation-engine/commercial-guard.js';
import { composeCommercialResponse } from '../../apps/backend/src/modules/conversation-engine/response-composer.js';
import type { OutputGuardContext } from '../../apps/backend/src/modules/conversation-engine/output-guard.js';

/**
 * Fase 1 - medicion local reproducible con modelos simulados.
 * No usa red, proveedor real, PostgreSQL ni pagos. Cuenta llamadas reales al
 * doble del modelo, pasos del agente, tokens simulados y latencia local.
 */

const offers: CatalogOffer[] = [
  {
    offerRef: 'ref-basico', kind: 'service', name: 'Plan Básico', itemName: 'Plan Básico',
    description: 'Sesión de 50 minutos.', currency: 'PEN', priceAmount: '49',
    commercialConditions: '', updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    offerRef: 'ref-ampliado', kind: 'service', name: 'Plan Ampliado', itemName: 'Plan Ampliado',
    description: 'Sesión extendida.', currency: 'PEN', priceAmount: '89',
    commercialConditions: '', updatedAt: '2026-12-22T00:00:00.000Z',
  },
];
const offersByAlias = new Map([['offer-1', offers[0]!], ['offer-2', offers[1]!]]);
const guardContext: OutputGuardContext = {
  priceInformationAllowed: true,
  discountAllowed: false,
  allowedPrices: [
    { offerName: 'Plan Básico', currency: 'PEN', amount: 49 },
    { offerName: 'Plan Ampliado', currency: 'PEN', amount: 89 },
  ],
  internalValues: [],
};
const usage = { inputTokens: 120, outputTokens: 40, totalTokens: 160 };

function modelResult(text: string) {
  return { content: [{ type: 'text' as const, text }], finishReason: 'stop' as const,
    usage, warnings: [] };
}

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return Number((sorted[index] ?? 0).toFixed(3));
}

function summarize(label: string, input: {
  calls: number; agentExecutions: number; modelSteps: number;
  inputTokens: number; outputTokens: number; promptChars: number;
  latencies: number[]; outcome: string;
}) {
  return {
    label,
    outcome: input.outcome,
    modelCalls: input.calls,
    agentExecutions: input.agentExecutions,
    modelSteps: input.modelSteps,
    inputTokens: input.inputTokens,
    outputTokens: input.outputTokens,
    promptChars: input.promptChars,
    latencyMsP50: percentile(input.latencies, 0.5),
    latencyMsP95: percentile(input.latencies, 0.95),
  };
}

async function runOnce(mode: 'baseline' | 'normal' | 'recovery') {
  const prompts: string[] = [];
  let calls = 0;
  let recoveryCalls = 0;
  void recoveryCalls;
  const model = new MastraLanguageModelV2Mock({
    provider: 'gradia-fase1-metrics', modelId: mode,
    doGenerate: async options => {
      calls += 1;
      prompts.push(JSON.stringify(options.prompt));
      if (mode === 'baseline') return modelResult('Respuesta comercial en texto libre.');
      if (mode === 'normal') {
        return modelResult(JSON.stringify({ blocks: [
          { type: 'prose', text: 'Tenemos dos opciones.' },
          { type: 'quote', offers: ['offer-1', 'offer-2'] },
        ] }));
      }
      if (calls === 1) {
        return modelResult(JSON.stringify({ blocks: [
          { type: 'prose', text: 'El Plan Básico cuesta 899 PEN.' },
        ] }));
      }
      return modelResult(JSON.stringify({ blocks: [
        { type: 'prose', text: 'Tenemos dos opciones.' },
        { type: 'quote', offers: ['offer-1', 'offer-2'] },
      ] }));
    },
  });
  const instructions = 'Responde con el contrato comercial solicitado.';
  const started = performance.now();
  const agent = new Agent({
    id: `metrics-${mode}`, name: `metrics-${mode}`, instructions, model,
  });
  let outcome = 'ok';
  let steps = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let agentExecutions = 0;
  if (mode === 'baseline') {
    const result = await agent.generate([{ role: 'user', content: '¿Qué planes ofrecen?' }]);
    agentExecutions += 1;
    steps += Array.isArray(result.steps) ? result.steps.length : 0;
    const resultUsage = result.totalUsage ?? result.usage;
    inputTokens += resultUsage?.inputTokens ?? 0;
    outputTokens += resultUsage?.outputTokens ?? 0;
  } else {
    const structured = {
      schema: commercialResponseSchema,
      errorStrategy: 'strict' as const,
      jsonPromptInjection: 'inline' as const,
    };
    const initial = await agent.generate(
      [{ role: 'user', content: '¿Qué planes ofrecen?' }],
      { structuredOutput: structured, maxSteps: 1 },
    );
    agentExecutions += 1;
    steps += Array.isArray(initial.steps) ? initial.steps.length : 0;
    const initialUsage = initial.totalUsage ?? initial.usage;
    inputTokens += initialUsage?.inputTokens ?? 0;
    outputTokens += initialUsage?.outputTokens ?? 0;
    const validation = validateCommercialResponseBlocks(initial.object, {
      offersByAlias,
      allowedQuoteOfferRefs: new Set(['ref-basico', 'ref-ampliado']),
      requiredQuoteOfferRefs: [],
      priceAllowed: true,
    });
    if (!validation.ok) { outcome = validation.reasonCode; }
    else {
      const proseGuard = guardResponseProseBlocks(validation.response, ['es'], true);
      const composed = composeCommercialResponse(validation.response, offersByAlias, 'es');
      const guard = proseGuard.ok
        ? guardComposedResponse(composed.text, guardContext, composed)
        : proseGuard;
      if (!guard.ok && mode === 'recovery') {
        const recovery = await agent.generate(
          [{ role: 'user', content: 'Corrige la respuesta anterior sin inventar precios.' }],
          { structuredOutput: structured, activeTools: [], toolChoice: 'none', maxSteps: 1 },
        );
        recoveryCalls += 1;
        agentExecutions += 1;
        steps += Array.isArray(recovery.steps) ? recovery.steps.length : 0;
        const recoveryUsage = recovery.totalUsage ?? recovery.usage;
        inputTokens += recoveryUsage?.inputTokens ?? 0;
        outputTokens += recoveryUsage?.outputTokens ?? 0;
        const recovered = validateCommercialResponseBlocks(recovery.object, {
          offersByAlias,
          allowedQuoteOfferRefs: new Set(['ref-basico', 'ref-ampliado']),
          requiredQuoteOfferRefs: [],
          priceAllowed: true,
        });
        if (!recovered.ok) outcome = recovered.reasonCode;
        else {
          const recoveredProse = guardResponseProseBlocks(recovered.response, ['es'], true);
          const recoveredComposed = composeCommercialResponse(recovered.response, offersByAlias, 'es');
          const recoveredGuard = recoveredProse.ok
            ? guardComposedResponse(recoveredComposed.text, guardContext, recoveredComposed)
            : recoveredProse;
          outcome = recoveredGuard.ok ? 'recovered' : recoveredGuard.reasonCode;
        }
      } else {
        outcome = guard.ok ? 'ok' : guard.reasonCode;
      }
    }
  }
  return {
    outcome,
    calls,
    recoveryCalls,
    agentExecutions,
    steps,
    inputTokens,
    outputTokens,
    promptChars: Math.max(...prompts.map(prompt => prompt.length)),
    latency: performance.now() - started,
  };
}

async function main() {
  const iterations = 15;
  const rows = [];
  for (const mode of ['baseline', 'normal', 'recovery'] as const) {
    // Calentamiento fuera de la medicion para no cargar el costo de importacion
    // perezosa de Mastra en el primer percentil.
    await runOnce(mode);
    const runs = [];
    for (let index = 0; index < iterations; index += 1) runs.push(await runOnce(mode));
    const first = runs[0]!;
    rows.push(summarize(mode === 'baseline'
      ? 'baseline: 1 agente comercial con texto libre'
      : mode === 'normal'
        ? 'Fase 1: 1 agente comercial con bloques estrictos'
        : 'Fase 1: reformulación recuperable única (agente inicial + recuperación)', {
      calls: first.calls,
      agentExecutions: first.agentExecutions,
      modelSteps: first.steps,
      inputTokens: first.inputTokens,
      outputTokens: first.outputTokens,
      promptChars: first.promptChars,
      latencies: runs.map(run => run.latency),
      outcome: first.outcome,
    }));
  }
  console.log(JSON.stringify({
    environment: {
      node: process.version,
      model: 'MastraLanguageModelV2Mock',
      network: false,
      paidCalls: 0,
      usageSimulated: usage,
      iterations,
      note: 'Los tokens son del doble simulado; promptChars aproxima el coste del schema inline. Sin proveedor real no se mide tokenizacion real.',
    },
    rows,
  }, null, 2));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
