import { MemoryGraph } from '../core/memoryGraph';

export function exportToDot(
  graph: MemoryGraph,
  options: { ownerId?: string; includeArchived?: boolean } = {}
): string {
  const nodes = graph.getAllNodes().filter(n => {
    if (!options.includeArchived && n.stability === 'archived') return false;
    if (options.ownerId && n.ownerId !== options.ownerId) return false;
    return true;
  });
  const edges = graph.getAllEdges().filter(e => {
    if (!options.includeArchived && e.dormancy) return false;
    if (options.ownerId && e.ownerId !== options.ownerId) return false;
    return true;
  });

  const colorMap: Record<string, string> = {
    ground: '#e74c3c',
    self_belief: '#3498db',
    event: '#2ecc71',
    insight: '#9b59b6',
    emotion: '#f39c12',
    goal: '#1abc9c',
    code: '#95a5a6',
    archived: '#bdc3c7',
  };

  let dot = 'digraph memory {\n  rankdir=LR;\n  node [shape=box style=filled fontname="Helvetica"];\n  edge [fontname="Helvetica"];\n';
  for (const n of nodes) {
    const color = colorMap[n.type] ?? '#95a5a6';
    const label = n.narrative.replace(/"/g, '\\"').slice(0, 50).replace(/\n/g, ' ');
    const archived = n.stability === 'archived' ? ' [style=dashed]' : '';
    dot += `  "${n.id}" [label="${label}" fillcolor="${color}"${archived}];\n`;
  }
  for (const e of edges) {
    if (e.dormancy) continue;
    const pw = (e.weight * 2).toFixed(1);
    dot += `  "${e.source}" -> "${e.target}" [label="${e.relation.replace(/"/g, '\\"')}" penwidth=${pw}];\n`;
  }
  dot += '}\n';
  return dot;
}

export function saveDotToFile(dot: string, filePath: string): void {
  const fs = require('fs');
  fs.writeFileSync(filePath, dot, 'utf-8');
}