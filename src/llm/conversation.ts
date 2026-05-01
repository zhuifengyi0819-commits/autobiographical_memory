export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface FormattedPrompt {
  system: string;
  history: string;
  context: string;
  currentInput: string;
}

/**
 * Per-user sliding conversation window.
 * Keeps the most recent `maxHistory` turns per userId.
 */
export class ConversationWindow {
  private windowSize: number;
  private history: Map<string, ConversationTurn[]>;

  constructor(windowSize = 30) {
    this.windowSize = windowSize;
    this.history = new Map();
  }

  /**
   * Add a turn for a given userId. Evicts oldest turns if window exceeds maxHistory.
   */
  add(userId: string, role: 'user' | 'assistant', content: string): void {
    const turns = this.history.get(userId) ?? [];
    turns.push({ role, content, timestamp: Date.now() });
    // Sliding window: keep most recent `windowSize` turns
    if (turns.length > this.windowSize) {
      turns.splice(0, turns.length - this.windowSize);
    }
    this.history.set(userId, turns);
  }

  /**
   * Get conversation history for a userId (oldest first).
   */
  getHistory(userId: string): ConversationTurn[] {
    return this.history.get(userId) ?? [];
  }

  /**
   * Get the count of turns for a userId.
   */
  getSize(userId: string): number {
    return this.history.get(userId)?.length ?? 0;
  }

  /**
   * Format history as a readable string for prompt injection.
   * Format: "用户: <content>\n助手: <content>\n..."
   */
  formatForPrompt(userId: string): string {
    const turns = this.getHistory(userId);
    return turns
      .map(t => `${t.role === 'user' ? '用户' : '助手'}: ${t.content}`)
      .join('\n');
  }

  /**
   * Clear all history for a userId.
   */
  clear(userId: string): void {
    this.history.delete(userId);
  }

  /**
   * Build the full RAG prompt segments.
   * @param userId - user namespace
   * @param currentInput - the current user message
   * @param contextStr - assembled context from activated memory nodes
   * @param systemPrompt - optional custom system prompt
   */
  buildRagPrompt(
    userId: string,
    currentInput: string,
    contextStr: string,
    systemPrompt?: string,
  ): FormattedPrompt {
    const defaultSystem = `你是一个拥有长期记忆的AI助手。
记忆上下文中的信息是用户曾经亲口告诉你的真实事实，是你"知道"的信息，而不是"参考材料"。
当用户询问关于他们自己的事情（名字、爱好、工作等）时，必须直接使用记忆上下文回答，不要说"抱歉"或"我不记得"。
如果记忆中没有相关信息，才说不知道。`.trim();

    return {
      system: systemPrompt ?? defaultSystem,
      history: this.formatForPrompt(userId),
      context: contextStr,
      currentInput,
    };
  }
}
