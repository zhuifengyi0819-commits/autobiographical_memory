import { ILlmAdapter } from './llmAdapter';
import { EpNodeData } from '../types/index';
import { extractClues } from '../llm/clueExtractor';
import { createEpisodicNode } from '../llm/episodicNode';
import { createAssociativeEdges } from '../llm/associativeEdges';
import { assembleContext } from '../llm/contextAssembler';
import { generateDreamInsight } from '../llm/dreamWeaver';
import { FormattedPrompt } from '../llm/conversation';
import {
  buildRagPromptString,
  generateLLMResponse,
  shouldCreateMemoryNode,
} from '../llm/adapterImpl';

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

  async generateResponse(prompt: FormattedPrompt, _userId: string): Promise<string> {
    const promptStr = buildRagPromptString({
      system: prompt.system,
      history: prompt.history,
      context: prompt.context,
      currentInput: prompt.currentInput,
    });
    return generateLLMResponse(promptStr);
  }

  async shouldCreateMemory(
    userInput: string,
    aiResponse: string,
    activatedNodes: EpNodeData[],
  ): Promise<boolean> {
    return shouldCreateMemoryNode(userInput, aiResponse, activatedNodes);
  }
}