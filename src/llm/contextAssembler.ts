import { EpNodeData } from '../types/index';
import { getLLMClient, CHAT_MODEL } from './client';

export async function assembleContext(activatedNodes: EpNodeData[]): Promise<string> {
  if (activatedNodes.length === 0) return '';
  // Directly format activated nodes as a fact list — no extra LLM call needed.
  // The final response LLM will naturally use only relevant facts from this list.
  const facts = activatedNodes
    .filter(n => n.type !== 'insight') // skip insight/meta nodes
    .map(n => `- ${n.narrative}`)
    .join('\n');
  return `[你的自传记忆]\n${facts}\n`;
}