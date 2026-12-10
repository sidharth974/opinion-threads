import type { ThreadRow } from '@/types/db';

export type ThreadNode = ThreadRow & { children: ThreadNode[] };

/**
 * Build the reply tree. Roots sort by upvotes (desc) then age; replies read chronologically.
 * Orphans (parent filtered out) are promoted to roots so nothing silently disappears.
 */
export function buildThreadTree(rows: ThreadRow[]): ThreadNode[] {
  const byId = new Map<string, ThreadNode>();
  for (const r of rows) byId.set(r.id, { ...r, children: [] });
  const roots: ThreadNode[] = [];
  for (const node of byId.values()) {
    const parent = node.parent_id ? byId.get(node.parent_id) : undefined;
    (parent ? parent.children : roots).push(node);
  }
  const byAge = (a: ThreadNode, b: ThreadNode) => a.created_at.localeCompare(b.created_at);
  roots.sort((a, b) => b.upvotes_count - a.upvotes_count || byAge(a, b));
  for (const n of byId.values()) n.children.sort(byAge);
  return roots;
}

export type FlatThread = { node: ThreadNode; level: number };

/** Depth-first flatten for virtualised rendering. */
export function flattenTree(roots: ThreadNode[]): FlatThread[] {
  const out: FlatThread[] = [];
  const walk = (n: ThreadNode) => {
    out.push({ node: n, level: Math.min(n.depth, 4) });
    n.children.forEach(walk);
  };
  roots.forEach(walk);
  return out;
}
