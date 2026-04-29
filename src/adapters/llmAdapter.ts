import { EpNodeData, Clue } from '../types/index';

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
}