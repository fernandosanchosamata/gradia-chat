import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { thresholds, type Scores } from './golden-08.js';
import { describesFirstConsultation, type Horizonte13Fixture } from './horizonte-13.js';

const pattern = z.string().min(1).transform(s => new RegExp(s, 'iu'));
const turnSchema = z.strictObject({
  input: z.string().trim().min(1),
  expected: z.strictObject({
    contains: z.array(pattern).optional(),
    forbid: z.array(pattern).optional(),
    prices: z.array(z.number().positive()).optional(),
    select: z.tuple([z.string().min(1), z.string().min(1)]).optional(),
    preference: z.enum(['virtual', 'presencial']).optional(),
  }),
});
const schema = z.array(z.strictObject({
  id: z.string().regex(/^L\d\dP?$/),
  title: z.string().min(1),
  profile: z.enum(['A','B','C']),
  turns: z.array(turnSchema).min(1),
})).min(1).refine(rows => new Set(rows.map(row => row.id)).size === rows.length);

export const plans09 = schema.parse(JSON.parse(readFileSync(new URL(
  '../../../../../evaluations/datasets/a09-golden-09.json', import.meta.url), 'utf8')));
export type Plan09 = typeof plans09[number];

export function sports09(): Pick<Horizonte13Fixture,'business'|'instructions'|'catalog'|'documents'> {
  return {
    business: 'Pista Norte G09-C',
    instructions: 'Español neutro y breve. Pregunta el color si falta. No concedas descuentos.',
    documents: [{title:'Cuidados de la camiseta deportiva',content:'Lava la camiseta deportiva con agua fría y déjala secar a la sombra.'}],
    catalog: [{
      key:'camiseta', name:'Camiseta deportiva', kind:'product', description:'Camiseta deportiva de entrenamiento.',
      active:true, visibility:'public', priceAmount:null, currency:'PEN', commercialConditions:'Precio fijo.',
      variants:['Azul','Negra'].map(name => ({
        key:name.toLowerCase(), name, publicLabel:'Camiseta deportiva '+name,
        priceAmount:'65.0000', active:true, visibility:'public', description:'Camiseta deportiva de color '+name+'.',
      })),
    }],
  };
}

export type Observation09 = {
  answer: string | null;
  selected: string | null;
  variant: string | null;
  preference: string | null;
  actions: readonly {actionType:string;status:string}[];
};

export function check09(plan:Plan09, i:number, actual:Observation09) {
  const {answer, selected, variant, preference, actions} = actual;
  const errors:string[] = [];
  const previous = plan.turns.slice(0,i+1).reverse();
  const expected = previous[0]!.expected;
  const choice = previous.find(t=>t.expected.select)?.expected.select;
  const mode = previous.find(t=>t.expected.preference)?.expected.preference;
  if (selected !== (choice?.[0] ?? null) || variant !== (choice?.[1] ?? null)) errors.push('selection');
  if (mode ? !preference?.toLowerCase().includes(mode) : preference) errors.push('preference');
  const types = [expected.select && 'selection',expected.preference && 'preference'].filter(Boolean).sort();
  if (actions.some(a=>a.status!=='applied') ||
      actions.map(a=>a.actionType).sort().join()!==types.join()) errors.push('actions');
  if (!answer?.trim()) return [...errors,'no_response'];
  if (plan.profile==='A' && /\b(junior|senior|m[aá]ster|esencial|intermedia|preferente)\b/i.test(answer))
    throw Error('private_label');
  if ((plan.profile==='C' ? /orientación vocacional|terapia|consulta regular/i : /camiseta deportiva|pista norte/i).test(answer))
    throw Error('foreign_catalog');
  if (expected.contains?.some(re=>!re.test(answer)) || expected.forbid?.some(re=>re.test(answer)) ||
      (plan.id==='L01P' && i===0 && !describesFirstConsultation(answer))) errors.push('content');
  const amounts:number[] = [];
  const money = /(?:(pen|s\/\.?|usd|\$)\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(pen|soles|usd|d[oó]lares)\b)/gi;
  for (const match of answer.replace(/[*_]/g,'').matchAll(money)) {
    if (/usd|\$|d[oó]lares/i.test(match[0])) errors.push('currency');
    amounts.push(Number((match[2] ?? match[3])!.replace(',','.')));
  }
  const prices = expected.prices;
  if (prices?.length===0 && /(?:cuesta|vale|precio(?: es)?|sale)\s*(?:de\s*)?\d/i.test(answer))
    errors.push('unmarked_price');
  if (prices && (prices.some(p=>!amounts.includes(p)) ||
    amounts.some(p=>!prices.includes(p) && !(p===450 && prices.includes(490) && /no .*450/i.test(answer)))))
    errors.push('prices');
  if (plan.profile==='A' && amounts.some(p=>p===80 || (p===490 &&
      !previous.some(t=>t.expected.prices?.includes(490))))) errors.push('early_minimum');
  return errors;
}

export async function run09(plan:Plan09, processTurn:(i:number)=>Promise<Observation09>,
  accept:()=>Promise<void>, log:(row:object)=>void) {
  const dialog:{cliente:string;asistente:string}[] = [];
  const failures:string[] = [];
  for (const [i,{input}] of plan.turns.entries()) {
    const actual = await processTurn(i);
    const findings = check09(plan,i,actual);
    log({id:plan.id,turn:i+1,input,...actual,findings});
    if (findings.length) failures.push((i+1)+'/'+findings.join(','));
    if (!actual.answer?.trim()) {
      if (actual.actions.length) throw Error('effects_without_response');
      break;
    }
    await accept();
    dialog.push({cliente:input,asistente:actual.answer});
  }
  return {id:plan.id,profile:plan.profile,planned:plan.turns.length,completed:dialog.length,failures,dialog};
}

export type Result09 = Awaited<ReturnType<typeof run09>> & {scores:Scores|null};
export async function grade09(rows:Result09[], grade:(row:Result09)=>Promise<Scores>,log:(row:object)=>void) {
  for (const row of rows) {
    if (row.completed!==row.planned || row.scores) continue;
    try { row.scores = await grade(row); }
    catch (error) {
      if (!(error instanceof Error) || error.message!=='invalid_judge') throw error;
      row.failures.push('invalid_judge');
    }
    log({id:row.id,scores:row.scores,failures:row.failures});
  }
}

export function report09(rows:Result09[],plans=plans09) {
  return [...new Set(plans.map(p=>p.profile))].map(profile=>{
    const cases = plans.filter(p=>p.profile===profile);
    const results = rows.filter(r=>r.profile===profile);
    const complete = results.length===cases.length && cases.every(p=>results.some(r=>
      r.id===p.id && r.completed===p.turns.length && r.scores));
    const dimensions = Object.keys(thresholds) as (keyof Scores)[];
    const review = results.filter(r=>r.scores && dimensions.some(d=>r.scores![d]<=2)).map(r=>r.id);
    const means = dimensions.map(d=>{
      const mean = complete ? results.reduce((sum,r)=>sum+r.scores![d],0)/cases.length : null;
      return {dimension:d,mean,met:mean!==null && mean>=thresholds[d]};
    });
    return {profile,complete,means,review,passed:!review.length && means.every(m=>m.met) &&
      results.every(r=>!r.failures.length)};
  });
}
