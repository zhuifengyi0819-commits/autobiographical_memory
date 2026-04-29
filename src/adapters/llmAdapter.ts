import { EpNodeData, Clue } from '../types/index';
import { FormattedPrompt } from '../llm/conversation';

export interface ILlmAdapter {
  extractClues(userInput: string): Promise<Clue[]>;
  createEpisodicNode(
    userInput: string,
    aiResponse: string,
    activatedNodes: EpNodeData[],
  ): Promise<EpNodeData | null>;
  createAssociativeEdges(
    newNode: EpNodeData,
    activatedNodes: EpNodeData[],
  ): Promise<Array<{
    source: string;
    target: string;
    relation: string;
    weight: number;
    causal: boolean;
    embedding: number[];
  }>>;
  assembleContext(activatedNodes: EpNodeData[]): Promise<string>;
  generateDreamInsight(recentNarratives: string[]): Promise<string>;
  /**
   * Generate a response using a pre-built RAG prompt.
   * @param prompt Segments of the RAG prompt
   * @param userId user namespace
   */
  generateResponse(prompt: FormattedPrompt, userId: string): Promise<string>;
  /**
   * Decide whether to create a new episodic memory node.
   * Returns true if the conversation contains enough novelty/salience.
   */
  shouldCreateMemory(
    userInput: string,
    aiResponse: string,
    activatedNodes: EpNodeData[],
  ): Promise<boolean>;
}