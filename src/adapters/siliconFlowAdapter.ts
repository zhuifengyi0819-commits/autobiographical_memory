import { ILlmAdapter } from './llmAdapter';
import { EpNodeData } from '../types/index';
import { extractClues } from '../llm/clueExtractor';
import { createEpisodicNode } from '../llm/episodicNode';
import { createAssociativeEdges } from '../llm/associativeEdges';
import { assembleContext } from '../llm/contextAssembler';
import { generateDreamInsight } from '../llm/dreamWeaver';

export class SiliconFlowAdapter implements ILlmAdapter {
  async extractClues(userInput: string) {
    return extractClues(userInput);
  }

  async createEpisodicNode(
    userInput: string,
    aiResponse: string,
    activatedNodes: EpNodeData[],
  ) {
    return createEpisodicNode(userInput, aiResponse, activatedNodes);
  }

  async createAssociativeEdges(
    newNode: EpNodeData,
    activatedNodes: EpNodeData[],
  ) {
    return createAssociativeEdges(newNode, activatedNodes);
  }

  async assembleContext(activatedNodes: EpNodeData[]): Promise<string> {
    return assembleContext(activatedNodes);
  }

  async generateDreamInsight(recentNarratives: string[]): Promise<string> {
    return generateDreamInsight(recentNarratives);
  }
}