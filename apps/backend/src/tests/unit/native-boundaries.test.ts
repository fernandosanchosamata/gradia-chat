import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Memory } from '@mastra/memory';
import { scopedThread } from '../../modules/conversation-engine/native-memory.js';

describe('A08 — fronteras de almacenamiento nativo', () => {
  it('rechaza resultados del adaptador con hilo o recurso distintos del autorizado', async () => {
    for (const thread of [{id:'otro', resourceId:'contacto'}, {id:'hilo', resourceId:'otro'}]) {
      const memory = { getThreadById: async () => thread } as unknown as Memory;
      await expect(scopedThread(memory, 'hilo', 'contacto')).rejects.toThrow('memory_scope_invalid');
    }
  });

  it('limita imports nativos y acceso directo a los módulos responsables', () => {
    const root = fileURLToPath(new URL('../../', import.meta.url));
    const memory = 'modules/conversation-engine/native-memory.ts';
    const vector = 'modules/knowledge/knowledge-vector-store.ts';
    const owners = [memory, 'modules/conversation-engine/engine.ts',
      'modules/conversation-engine/accepted-offers.ts'];
    const violations: string[] = [];
    for (const path of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      const name = path.split(sep).join('/');
      if (!name.endsWith('.ts') || name.startsWith('tests/')) continue;
      const source = readFileSync(join(root, path), 'utf8');
      if (name !== memory && name !== vector && /['"]@mastra\/pg(?:['"]|\/)/.test(source)) {
        violations.push(name);
      }
      if (!owners.includes(name) && /['"]@mastra\/memory|\.(getWorkingMemory|updateWorkingMemory|getThreadById|createThread|updateThread)\s*\(/.test(source)) {
        violations.push(name);
      }
      if (/\b(app_mastra|app_vectors)\s*\./.test(source)) violations.push(name);
    }
    expect(violations).toEqual([]);
  });
});
