import { Agent } from '@mastra/core/agent';
import { InMemoryStore } from '@mastra/core/storage';
import { createTool } from '@mastra/core/tools';
import { MastraLanguageModelV2Mock } from '@mastra/core/test-utils/llm-mock';
import { Memory } from '@mastra/memory';
import { z } from 'zod';

/**
 * Fase 0 · Spike local reproducible (sin red, sin pagos, sin migraciones).
 *
 * Valida en @mastra/core@1.89.0 la combinación:
 * Structured Output estricto + tool con efecto + Memory readOnly + recuperación
 * sin repetir la tool. También prueba el contrato mínimo de bloques propuesto.
 */

const versions = {
  core: '1.89.0',
  memory: '1.44.0',
  pg: '1.40.1',
};

const blocksSchema = z.strictObject({
  blocks: z.array(z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('prose'), text: z.string().trim().min(1).max(400) }),
    z.strictObject({ type: z.literal('quote'), offers: z.array(z.string().trim().min(1)).min(1).max(5) }),
    z.strictObject({ type: z.literal('availability'), offerAlias: z.string().trim().min(1),
      status: z.literal('not_confirmed') }),
    z.strictObject({ type: z.literal('confirmation'), action: z.enum(['selection', 'preference']),
      offerAlias: z.string().trim().min(1) }),
  ])).min(1).max(8),
});

function mockTextResult(text: string) {
  return {
    content: [{ type: 'text' as const, text }],
    finishReason: 'stop' as const,
    usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
    warnings: [],
  };
}

function mockToolCallResult(toolCallId: string, toolName: string, input: unknown) {
  return {
    content: [{
      type: 'tool-call' as const,
      toolCallId,
      toolName,
      input: JSON.stringify(input),
    }],
    finishReason: 'tool-calls' as const,
    usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
    warnings: [],
  };
}

async function main() {
  const results: Record<string, unknown> = { versions };

  // Contrato de bloques: estricto, sin importes libres dentro del bloque quote.
  const validBlocks = blocksSchema.parse({
    blocks: [
      { type: 'prose', text: 'Claro, te ayudo con esa consulta.' },
      { type: 'quote', offers: ['offer-1'] },
    ],
  });
  const invalidBlocks = (() => {
    try {
      blocksSchema.parse({ blocks: [{ type: 'quote', offers: ['offer-1'], price: 90 }] });
      return false;
    } catch {
      return true;
    }
  })();
  const naturalProseAccepted = blocksSchema.safeParse({
    blocks: [{ type: 'prose', text: 'Tengo 3 opciones; mañana hay citas disponibles y no aplica descuento.' }],
  }).success;
  results.blockContract = {
    valid: validBlocks.blocks.length === 2,
    rejectsFreePriceField: invalidBlocks,
    acceptsNaturalVocabularyWithoutWordOrDigitBans: naturalProseAccepted,
  };

  // Memoria nativa en memoria del proceso, sin PostgreSQL ni migraciones.
  const storage = new InMemoryStore({ id: 'gradia-fase0-spike' });
  const memory = new Memory({
    storage,
    options: {
      lastMessages: false,
      readOnly: true,
      generateTitle: false,
      semanticRecall: false,
      workingMemory: {
        enabled: false,
        scope: 'thread',
        schema: z.strictObject({ note: z.string().nullable() }),
        agentManaged: false,
      },
    },
  });
  const threadId = 'tenant:spike:conversation:one';
  const resourceId = 'tenant:spike:contact:one';
  const now = new Date();
  await memory.saveThread({
    thread: { id: threadId, resourceId, title: 'Spike', createdAt: now, updatedAt: now },
  });

  let toolEffects = 0;
  const setSelection = createTool({
    id: 'setSelection',
    description: 'Tool de efecto para el spike; registra una única selección.',
    inputSchema: z.strictObject({ offerAlias: z.string() }),
    execute: async () => {
      toolEffects += 1;
      return { status: 'applied', replayed: toolEffects > 1 };
    },
  });

  let modelCalls = 0;
  let seenToolChoice: unknown;
  const model = new MastraLanguageModelV2Mock({
    provider: 'gradia-spike',
    modelId: 'structured-tools-recovery',
    doGenerate: async (options: any) => {
      modelCalls += 1;
      seenToolChoice = options?.toolChoice ?? options?.providerOptions ?? null;
      if (modelCalls === 1) {
        return mockToolCallResult('call-1', 'setSelection', { offerAlias: 'offer-1' });
      }
      return mockTextResult(JSON.stringify({
        blocks: [
          { type: 'prose', text: 'Listo, seguimos con la consulta.' },
          { type: 'quote', offers: ['offer-1'] },
          { type: 'confirmation', action: 'selection', offerAlias: 'offer-1' },
        ],
      }));
    },
  });

  const agent = new Agent({
    id: 'gradia-fase0-commercial-spike',
    name: 'gradia-fase0-commercial-spike',
    instructions: 'Responde con bloques validados y no inventes precios.',
    model,
    tools: { setSelection },
    memory,
  });

  let memoryBefore: unknown;
  try { memoryBefore = await memory.recall({ threadId, resourceId, perPage: 10 }); } catch { memoryBefore = null; }

  let result: any;
  let generationError: string | null = null;
  try {
    result = await agent.generate('Quiero la consulta.', {
      memory: {
        thread: threadId,
        resource: resourceId,
        options: {
          lastMessages: false,
          readOnly: true,
          generateTitle: false,
          semanticRecall: false,
          workingMemory: { enabled: false },
        },
      },
      structuredOutput: {
        schema: blocksSchema,
        errorStrategy: 'strict',
        jsonPromptInjection: 'inline',
      },
      maxSteps: 2,
      prepareStep: ({ stepNumber }: { stepNumber: number }) => stepNumber === 0
        ? { activeTools: ['setSelection'], toolChoice: 'required' as const }
        : { activeTools: [], toolChoice: 'none' as const },
    });
  } catch (error) {
    generationError = error instanceof Error ? error.message : String(error);
  }

  let memoryAfter: unknown;
  try { memoryAfter = await memory.recall({ threadId, resourceId, perPage: 10 }); } catch { memoryAfter = null; }

  results.structuredToolsMemory = {
    generated: !generationError,
    generationError,
    modelCalls,
    steps: Array.isArray(result?.steps) ? result.steps.length : null,
    toolEffects,
    resultObjectValid: !!result?.object && blocksSchema.safeParse(result.object).success,
    resultTextIsJson: typeof result?.text === 'string' && result.text.trim().startsWith('{'),
    threadUnchanged: JSON.stringify((memoryBefore as any)?.messages ?? [])
      === JSON.stringify((memoryAfter as any)?.messages ?? []),
    storedMessages: (memoryAfter as any)?.total ?? (memoryAfter as any)?.messages?.length ?? null,
  };

  // Recuperación: error estructurado en el segundo paso y nueva llamada sin tools.
  let recoveryModelCalls = 0;
  const badThenGoodModel = new MastraLanguageModelV2Mock({
    provider: 'gradia-spike',
    modelId: 'structured-recovery',
    doGenerate: async () => {
      recoveryModelCalls += 1;
      if (recoveryModelCalls === 1) {
        return mockToolCallResult('call-recovery-1', 'setSelection', { offerAlias: 'offer-1' });
      }
      if (recoveryModelCalls === 2) {
        return mockTextResult(JSON.stringify({ blocks: [{ type: 'quote', offers: ['offer-1'], amount: 90 }] }));
      }
      return mockTextResult(JSON.stringify({
        blocks: [
          { type: 'prose', text: 'Listo, quedó registrada tu elección.' },
          { type: 'quote', offers: ['offer-1'] },
        ],
      }));
    },
  });
  const recoveryAgent = new Agent({
    id: 'gradia-fase0-recovery-spike',
    name: 'gradia-fase0-recovery-spike',
    instructions: 'Responde con bloques validados.',
    model: badThenGoodModel,
    tools: { setSelection },
    memory,
  });

  const effectsBeforeRecovery = toolEffects;
  let recoveryError: string | null = null;
  let recoveryObjectValid = false;
  try {
    await recoveryAgent.generate('Quiero la consulta.', {
      memory: {
        thread: threadId,
        resource: resourceId,
        options: {
          lastMessages: false,
          readOnly: true,
          generateTitle: false,
          semanticRecall: false,
          workingMemory: { enabled: false },
        },
      },
      structuredOutput: { schema: blocksSchema, errorStrategy: 'strict', jsonPromptInjection: 'inline' },
      maxSteps: 2,
      prepareStep: ({ stepNumber }: { stepNumber: number }) => stepNumber === 0
        ? { activeTools: ['setSelection'], toolChoice: 'required' as const }
        : { activeTools: [], toolChoice: 'none' as const },
    });
  } catch (error) {
    recoveryError = error instanceof Error ? error.message : String(error);
  }
  const effectsAfterFailedGeneration = toolEffects;
  const modelCallsAfterFailedGeneration = recoveryModelCalls;
  let recoveryOutput: any;
  let recoverySecondError: string | null = null;
  try {
    recoveryOutput = await recoveryAgent.generate('Quiero la consulta.', {
      memory: {
        thread: threadId,
        resource: resourceId,
        options: {
          lastMessages: false,
          readOnly: true,
          generateTitle: false,
          semanticRecall: false,
          workingMemory: { enabled: false },
        },
      },
      structuredOutput: { schema: blocksSchema, errorStrategy: 'strict', jsonPromptInjection: 'inline' },
      activeTools: [],
      toolChoice: 'none',
      maxSteps: 1,
    });
    recoveryObjectValid = blocksSchema.safeParse(recoveryOutput.object).success;
  } catch (error) {
    recoverySecondError = error instanceof Error ? error.message : String(error);
  }
  let memoryAfterRecovery: unknown;
  try { memoryAfterRecovery = await memory.recall({ threadId, resourceId, perPage: 10 }); } catch { memoryAfterRecovery = null; }
  results.recovery = {
    firstGenerationFailed: !!recoveryError,
    firstError: recoveryError,
    effectsBeforeRecovery,
    effectsAfterFailedGeneration,
    modelCallsAfterFailedGeneration,
    recoverySecondSucceeded: !recoverySecondError,
    recoverySecondError,
    recoveryModelCallsTotal: recoveryModelCalls,
    recoveryObjectValid,
    effectsAfterRecovery: toolEffects,
    memoryThreadUnchangedAfterRecovery:
      JSON.stringify((memoryAfter as any)?.messages ?? []) ===
      JSON.stringify((memoryAfterRecovery as any)?.messages ?? []),
  };

  console.log(JSON.stringify(results, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
