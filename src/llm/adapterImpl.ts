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
 * Format: system + history + context + current input
 */
export function buildRagPromptString(segments: RAGPromptSegments): string {
  const parts: string[] = [];

  if (segments.system) {
    parts.push(`[系统]\n${segments.system}`);
  }
  if (segments.history) {
    parts.push(`[对话历史]\n${segments.history}`);
  }
  if (segments.context) {
    parts.push(`[相关记忆]\n${segments.context}`);
  }
  parts.push(`[当前消息]\n用户: ${segments.currentInput}`);
  parts.push('[回复]');

  return parts.join('\n\n');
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
  return response.choices[0]?.message?.content ?? '';
}

/**
 * Decide whether to create a memory node.
 * Creates a memory when:
 * 1. There are activated nodes (something was recalled)
 * 2. Or user input has significant novelty (length, question marks, emotional tone)
 */
export async function shouldCreateMemoryNode(
  userInput: string,
  aiResponse: string,
  activatedNodes: EpNodeData[],
): Promise<boolean> {
  // If no meaningful recall happened, skip memory creation
  if (activatedNodes.length === 0) return false;

  // If user asked a question, worth remembering
  if (userInput.includes('?')) return true;

  // If the response was substantive, the interaction is worth recording
  if (aiResponse.length > 100) return true;

  // If there were highly activated related memories, worth recording
  const hasHighActivation = activatedNodes.some(n => n.activation > 0.5);
  if (hasHighActivation) return true;

  return false;
}
