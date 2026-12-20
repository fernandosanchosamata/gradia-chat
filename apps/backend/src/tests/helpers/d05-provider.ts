import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createOpenRouterEmbeddings } from '../../modules/knowledge/openrouter-embeddings.js';
import { requireIntegrationEnv } from './local-env.js';

export function openD05Batch(stage: 'calibration' | 'engine') {
  if (process.env.D05_PAID !== 'LOCAL-TE3S-010' || process.env.npm_command !== 'exec') throw Error('opt_in');
  const file = join(tmpdir(),'gradia-d05-te3s-v1.jsonl');
  const prior = existsSync(file) ? readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(x=>JSON.parse(x)) : [];
  if (stage === 'calibration' ? prior.some(x=>x.complete) : !prior.some(x=>x.complete) || prior.some(x=>x.engineComplete)) {
    throw Error('batch_order');
  }
  const log = (row:object) => appendFileSync(file,JSON.stringify(row)+'\n',{mode:0o600});
  let calls = prior.filter(x=>x.reserve).length;
  // One execution per configuration. Keep prior attempts in the same budget.
  writeFileSync(file+'.'+stage+'.045.lock','',{flag:'wx',mode:0o600});
  const provider = createOpenRouterEmbeddings({
    apiKey:requireIntegrationEnv('OPENROUTER_API_KEY'),
    reserve() {
      if (calls >= 50) throw Error('batch_budget');
      log({reserve:0.002,call:++calls});
    },
    record(usage) {
      log({cost:usage.cost,tokens:usage.prompt_tokens});
      if (usage.cost > 0.002) throw Error('unexpected_cost');
    },
  });
  return {provider,log, count: () => calls};
}
