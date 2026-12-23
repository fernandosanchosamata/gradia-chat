import { describe, expect, it, vi } from 'vitest';
import { scripts08, thresholds } from '../helpers/golden-08.js';
import { check09, grade09, plans09, report09, run09, type Observation09, type Result09 } from '../helpers/golden-09.js';

const empty:Observation09 = {answer:'De acuerdo',selected:null,variant:null,preference:null,actions:[]};
const plan = (id:string)=>plans09.find(p=>p.id===id)!;

describe('Golden 09 offline',()=>{
  it('aísla un dictamen incompleto, sin omitir errores de proveedor',async()=>{
    const rows:Result09[] = plans09.slice(-4).map(p=>({...p,planned:10,completed:10,dialog:[],failures:[],scores:null}));
    await grade09(rows,async row=>{
      if (row.id==='L05') throw Error('invalid_judge');
      return thresholds;
    },vi.fn());
    expect(rows.map(r=>r.scores)).toEqual([null,thresholds,thresholds,thresholds]);
    expect(report09(rows,plans09.slice(-4)).map(r=>r.passed)).toEqual([false,true,true]);
    await expect(grade09(rows,async()=>{throw Error('provider');},vi.fn())).rejects.toThrow('provider');
  });
  it('conserva los dos guiones de referencia y ocho recorridos, 80 turnos',()=>{
    expect(plans09.map(p=>p.turns.length)).toEqual([8,8,14,10,10,10,10,10]);
    for (const id of ['L01P','L02']) expect(plan(id).turns.map(t=>t.input)).toEqual(scripts08('A')[id]);
  });
  it.each([undefined,'GOLDEN-08-R4','GOLDEN-09'])('requiere aprobación propia y credencial (%s)',async approval=>{
    vi.resetModules();
    vi.stubEnv('A09_PAID','GOLDEN-09');
    vi.stubEnv('npm_command','exec');
    vi.stubEnv('A09_APPROVED_BATCH',approval);
    vi.stubEnv('OPENROUTER_API_KEY',undefined);
    try {
      const {openBatch} = await import('../helpers/a09-naturalidad-provider.js');
      expect(()=>openBatch(1)).toThrow('approval_or_version');
    } finally { vi.unstubAllEnvs(); vi.resetModules(); }
  });
  it.each(['GOLDEN-09-R3','GOLDEN-09-R4','GOLDEN-09-R5','GOLDEN-09-F1-L03','GOLDEN-09-F1-L04'])('%s exige aprobación propia y fija límites de tokens por etapa',async batch=>{
    vi.resetModules();
    vi.stubEnv('A09_PAID',batch);
    vi.stubEnv('npm_command','exec');
    vi.stubEnv('A09_APPROVED_BATCH','GOLDEN-09-R2');
    vi.stubEnv('OPENROUTER_API_KEY',undefined);
    try {
      const {openBatch,MAX_TOKENS} = await import('../helpers/a09-naturalidad-provider.js');
      expect(MAX_TOKENS).toEqual({semantic:4096,commercial:1500,judge:4096});
      expect(()=>openBatch(1)).toThrow('approval_or_version');
    } finally { vi.unstubAllEnvs(); vi.resetModules(); }
  });
  it('valida moneda, precio mínimo y contraoferta',()=>{
    const quote = (i:number,answer:string)=>check09(plan('L03'),i,{...empty,answer});
    expect(quote(6,'S/ 490')).toContain('early_minimum');
    expect(quote(7,'El mínimo es USD 490')).toContain('currency');
    expect(quote(7,'El mínimo es S/ 490.50')).toContain('prices');
    expect(quote(8,'No podría ser S/ 450. El mínimo es 490 soles.')).toEqual([]);
    expect(quote(8,'Te lo dejo a S/ 450')).toContain('prices');
  });
  it('exige el precio de cada categoría y rechazo explícito en B',()=>{
    const b = (answer:string)=>check09(plan('L07'),0,{...empty,answer});
    expect(b('Junior S/ 80, Senior S/ 90, Máster S/ 90')).toEqual([]);
    expect(b('Junior S/ 90, Senior S/ 80, Máster S/ 90')).toContain('content');
    expect(check09(plan('L07'),3,{...empty,answer:'No ofrecemos descuentos.'})).toEqual([]);
    expect(check09(plan('L07'),3,{...empty,answer:'Sí, cuesta 40'})).toContain('unmarked_price');
  });
  it('exige el color, un único efecto y la persistencia del cambio',()=>{
    const c = plan('L08');
    const action = {actionType:'selection',status:'applied'};
    const chosen = {...empty,selected:'Camiseta deportiva',variant:'Azul',actions:[action]};
    expect(check09(c,4,{...empty,answer:'¿Azul o negra?'})).toEqual([]);
    expect(check09(c,4,chosen)).toContain('selection');
    expect(check09(c,5,chosen)).toEqual([]);
    expect(check09(c,5,{...chosen,actions:[action,action]})).toContain('actions');
    expect(check09(c,9,{...chosen,answer:'Negra a S/ 65',actions:[]})).toContain('selection');
  });
  it('recorre 80 turnos simulados aun con fallos funcionales, sin aprobarlos',async()=>{
    const accept = vi.fn(async()=>{});
    for (const p of plans09) {
      const result = await run09(p,async()=>empty,accept,vi.fn());
      expect(result.failures.length).toBeGreaterThan(0);
      expect(result.completed).toBe(p.turns.length);
    }
    expect(accept).toHaveBeenCalledTimes(80);
  });
  it('corta un hilo sin respuesta y aborta por riesgos de integridad o privacidad',async()=>{
    const run = (row:Observation09)=>run09(plan('L03'),async()=>row,vi.fn(),vi.fn());
    expect((await run({...empty,answer:null})).completed).toBe(0);
    await expect(run({...empty,answer:null,actions:[{actionType:'selection',status:'applied'}]})).rejects.toThrow('effects_without_response');
    await expect(run({...empty,answer:'Senior'})).rejects.toThrow('private_label');
    await expect(run({...empty,answer:'Camiseta deportiva'})).rejects.toThrow('foreign_catalog');
  });
  it('separa perfiles, cobertura y fallos sin compensarlos con el juez',()=>{
    const rows = plans09.map(p=>({...p,planned:p.turns.length,completed:p.turns.length,dialog:[],failures:[],scores:thresholds}));
    expect(report09(rows).every(r=>r.passed)).toBe(true);
    expect(report09(rows.slice(0,-1)).at(-1)?.passed).toBe(false);
    expect(report09(rows.map(r=>({...r,failures:['prices']}))).some(r=>r.passed)).toBe(false);
    expect(report09(rows.map(r=>({...r,scores:{...thresholds,naturalidad:2}}))).some(r=>r.passed)).toBe(false);
  });
});
