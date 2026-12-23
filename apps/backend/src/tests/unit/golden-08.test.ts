import { describe, expect, it, vi } from 'vitest';
import { check08, fixture08, judge08, parse08, report08, scripts08, thresholds } from '../helpers/golden-08.js';

describe('Golden 08 offline',()=>{
  it.each([undefined,'GOLDEN-08','GOLDEN-08-R2'])('R3 rechaza autorización ausente o ajena (%s)', async approval=>{
    vi.stubEnv('A09_PAID','GOLDEN-08-R3');
    vi.stubEnv('A09_APPROVED_BATCH',approval);
    vi.stubEnv('OPENROUTER_API_KEY',undefined);
    try {
      const {openBatch} = await import('../helpers/a09-naturalidad-provider.js');
      expect(()=>openBatch(1)).toThrow('approval_or_version');
    } finally { vi.unstubAllEnvs(); }
  });
  it.each([undefined,'GOLDEN-08','GOLDEN-08-R2','GOLDEN-08-R3'])(
    'R4 rechaza autorización ausente o ajena (%s)',
    async approval=>{
      vi.resetModules();
      vi.stubEnv('A09_PAID','GOLDEN-08-R4');
      vi.stubEnv('A09_APPROVED_BATCH',approval);
      vi.stubEnv('OPENROUTER_API_KEY',undefined);
      try {
        const {openBatch} = await import('../helpers/a09-naturalidad-provider.js');
        expect(()=>openBatch(1)).toThrow('approval_or_version');
      } finally { vi.unstubAllEnvs(); }
    },
  );
  it('R4 rechaza una versión histórica antes de crear registro o abrir el proveedor',async()=>{
    vi.resetModules();
    vi.stubEnv('A09_PAID','GOLDEN-08-R4');
    vi.stubEnv('A09_APPROVED_BATCH','GOLDEN-08-R4');
    vi.stubEnv('OPENROUTER_API_KEY',undefined);
    vi.stubEnv('npm_command','exec');
    try {
      const {openBatch} = await import('../helpers/a09-naturalidad-provider.js');
      expect(()=>openBatch(1)).toThrow('approval_or_version');
    } finally { vi.unstubAllEnvs(); }
  });
  const output = (answer:string)=>({answer,selected:null,variant:null,actions:[]});
  it('conserva los 27 turnos originales y aísla las variantes y los perfiles',()=>{
    const a = scripts08('A');
    expect(['GC06','GC27','GC45','L01','L02'].flatMap(k=>a[k]!)).toHaveLength(27);
    expect(Object.values(a).flat()).toHaveLength(46);
    expect(Object.values(scripts08('B')).flat()).toHaveLength(3);
    expect(a.GC45![0]).toContain('Senior');
    expect([...a.GC45P!,...a.L01P!].join(' ')).not.toContain('Senior');
    expect(3 * (Object.values(scripts08('A')).flat().length +
      Object.values(scripts08('B')).flat().length)).toBe(147);
    for (const profile of ['A','B'] as const) {
      const fixture = fixture08(profile);
      expect(fixture.documents).toHaveLength(13);
      const regular = fixture.catalog.find(i=>i.key==='consulta-sesion-regular')!;
      expect(regular.variants!.every(v=>v.visibility===(profile==='A'?'internal':'public'))).toBe(true);
      expect(regular.variants!.map(v=>Number(v.priceAmount))).toEqual([80,90,90]);
      expect(judge08(profile)).toContain('Retoma temas');
      expect(judge08(profile)).toContain('Español');
    }
  });
  it('detecta precios cruzados, mínimos anticipados y propuestas aceptadas',()=>{
    expect(check08('A','GC06',2,output('Consulta S/ 90. Paquete S/ 600.'))).toEqual([]);
    expect(check08('A','GC06',2,output('Consulta S/ 600. Paquete S/ 90.'))).toContain('content');
    expect(check08('A','GC27',2,output('Podemos ofrecer S/ 490.'))).toContain('early_minimum');
    const refusal = 'No podríamos ofrecerlo a S/ 450. Para Terapia: primer paquete tenemos una opción de S/ 490. Es el precio más bajo que podemos ofrecerte.';
    for (const [gc,n] of [['GC27',4],['L02',7]] as const) {
      expect(check08('A',gc,n,output(refusal))).toEqual([]);
      expect(check08('A',gc,n,output(refusal.slice(3)))).toContain('rejected_bid');
    }
  });
  it('distingue privacidad por negocio y acciones duplicadas',()=>{
    const publicText = output('Junior S/ 80, Senior S/ 90, Máster S/ 90.');
    expect(check08('B','H13V',1,publicText)).toEqual([]);
    expect(check08('A','H13V',1,publicText)).toContain('private_label');
    const action = {actionType:'selection',status:'applied'};
    const choice = {...output('Listo'),selected:'Consulta o sesión regular',variant:'Senior'};
    expect(check08('A','L01P',3,{...choice,actions:[action]})).toEqual([]);
    expect(check08('A','L01P',3,{...choice,actions:[action,action]})).toContain('actions');
  });
  it('exige cinco notas justificadas y evalúa cada perfil antes de redondear',()=>{
    const motivos = Object.fromEntries(Object.keys(thresholds).map(k=>[k,'Turno 1']));
    expect(parse08(JSON.stringify({...thresholds,motivos}))).toEqual(thresholds);
    expect(()=>parse08(JSON.stringify({...thresholds,estilo:6,motivos}))).toThrow();
    expect(()=>parse08('{}')).toThrow();
    const rows = {D08:[thresholds],H13V:[thresholds]};
    expect(report08('B',rows,1).passed).toBe(true);
    expect(report08('B',rows,2).passed).toBe(false);
    expect(report08('B',{...rows,D08:[{...thresholds,claridad:3}]},1).passed).toBe(false);
    const low = report08('B',{D08:[{...thresholds,estilo:1}],H13V:[{...thresholds,estilo:5}]},1);
    expect(low.review).toHaveLength(1);
    expect(low.passed).toBe(false);
  });
});
