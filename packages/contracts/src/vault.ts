import { z } from 'zod';

const key = z.string().max(4096);
const name = z.string().trim().min(1).max(160);
export const vaultAction = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('create'), parent: key, name }),
  z.object({ kind: z.literal('rename'), path: key, name }),
  z.object({ kind: z.literal('move'), path: key, parent: key }),
  z.object({ kind: z.literal('sort'), path: key, direction: z.enum(['up', 'down']) }),
  z.object({ kind: z.literal('trash'), path: key }),
  z.object({ kind: z.literal('restore'), path: key }),
]);
export type VaultAction = z.infer<typeof vaultAction>;
export interface VaultEntry {
  path: string;
  parent: string;
  title: string;
  folder: boolean;
  file?: string;
  id?: string;
  order: number;
  warning?: string;
}
export interface VaultTree {
  name: string;
  entries: VaultEntry[];
  trash: { path: string; original: string }[];
  warnings: string[];
  version: string;
}
