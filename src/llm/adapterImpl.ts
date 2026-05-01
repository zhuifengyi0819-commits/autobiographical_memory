import { EpNodeData } from '../types/index';
import { getLLMClient, CHAT_MODEL } from './client';

export interface RAGPromptSegments {
  system: string;
  history: string;
  context: string;
  currentInput: string;
}

/**
 * Build a full RAG prompt string from segments.
 */
export function buildRagPromptString(segments: RAGPromptSegments): string {
  const parts: string[] = [];
  if (segments.system) parts.push(`[系统]\n${segments.system}`);
  if (segments.history) parts.push(`[对话历史]\n${segments.history}`);
  if (segments.context) parts.push(`[相关记忆]\n${segments.context}`);
  parts.push(`[当前消息]\n用户: ${segments.currentInput}`);
  parts.push('[回复]');
  return parts.join('\n\n');
}

function stripThinkBlocks(raw: string): string {
  let result = raw;
  const thinkStart = '<think>';
  const thinkEnd = '</think>';
  let start = result.indexOf(thinkStart);
  let end = result.indexOf(thinkEnd);
  while (start !== -1 && end !== -1 && start < end) {
    result = result.substring(0, start) + result.substring(end + thinkEnd.length);
    start = result.indexOf(thinkStart);
    end = result.indexOf(thinkEnd);
  }
  return result;
}

/**
 * Call the LLM to generate a response.
 */
export async function generateLLMResponse(promptStr: string): Promise<string> {
  const client = getLLMClient();
  const response = await client.chat.completions.create({
    model: CHAT_MODEL,
    messages: [{ role: 'user', content: promptStr }],
    temperature: 0.7,
    max_tokens: 1024,
  });
  const raw = response.choices[0]?.message?.content ?? '';
  return stripThinkBlocks(raw);
}

/**
 * Decide whether to create a memory node.
 * Creates a memory when:
 * 1. User asked a question
 * 2. AI response is substantive (>100 chars)
 * 3. Highly activated related memories exist
 */
export async function shouldCreateMemoryNode(
  userInput: string,
  aiResponse: string,
  activatedNodes: EpNodeData[],
): Promise<boolean> {
  // Always remember first substantive message from user (bootstrapping)
  if (userInput.length >= 5) return true;
  if (userInput.includes('?')) return true;
  if (aiResponse.length > 100) return true;
  const hasHighActivation = activatedNodes.some(n => n.activation > 0.5);
  if (hasHighActivation) return true;
  return false;
}
