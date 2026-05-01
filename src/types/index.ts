export type NodeType = 'event' | 'insight' | 'emotion' | 'goal' | 'self_belief' | 'ground' | 'code';
export type EmotionalTone = 'neutral' | 'frustrated' | 'excited' | 'curious' | 'satisfied' | 'concerned' | 'calm';

export interface EmotionalVec {
  valence: number;    // -1 (negative) to 1 (positive)
  arousal: number;    // 0 (calm) to 1 (excited)
  dominance: number;  // 0 (submissive) to 1 (dominant)
}
export type Stability = 'core' | 'episodic' | 'fleeting' | 'archived';

export interface EpNodeData {
  id: string;
  type: NodeType;
  narrative: string;
  timestamp: Date;
  emotionalTone: EmotionalTone;
  emotionalVec?: EmotionalVec;  // dimensional emotion coordinates
  selfRelevance: number;   // 0-1
  stability: Stability;
  sensory: string[];
  embedding: number[];
  groundingTags: string[];
  activation: number;
  activationCount?: number;   // cumulative activation count for dual-factor forgetting
  codeLanguage?: string;   // programming language (e.g., 'typescript', 'python')
  codeBlock?: string;       // original code content
  sourceFile?: string;      // file path if ingested from a file
  challenged?: boolean;
  challengeNote?: string;
  mergedInto?: string;
  ownerId?: string;   // user namespace for multi-user support
}

export interface AssoEdgeData {
  id: string;
  source: string;
  target: string;
  relation: string;
  weight: number;
  weightHistory: number[];
  causalBeta: [number, number] | null;
  embedding: number[];
  noiseScale: number;
  dormancy: boolean;
  isLTMBridge?: boolean;  // true = WM→LTM bridge edge; LTM side is sink (doesn't diffuse activation)
  createdTime: Date;
  lastActivated: Date;
  ownerId?: string;   // user namespace for multi-user support
}

export interface ActivationLogEntry {
  timestamp: Date;
  activatedNodeIds: string[];
}

export interface MetaConfig {
  causalBoost: number;
  emotionBoost: number;
  [key: string]: number;
}

export interface Clue {
  phrase: string;
  vec: number[];
}
