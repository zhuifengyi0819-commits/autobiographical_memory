import { describe, it } from 'vitest';
import { spreadingActivation } from '../src/cognitive/spreadingActivation.js';
import { EpNodeData } from '../src/types/index.js';
import { randomEmbedding } from '../src/core/utils.js';

describe('spreadingActivation', () => {
  it('should activate nodes based on clue similarity', () => {
    const nodes: EpNodeData[] = [
      {
        id: 'n1', type: 'event', narrative: '数据延迟',
        timestamp: new Date(), emotionalTone: 'neutral',
        selfRelevance: 0.8, stability: 'episodic', sensory: [],
        embedding: randomEmbedding(), groundingTags: [], activation: 0,
      },
      {
        id: 'n2', type: 'event', narrative: '回测速度',
        timestamp: new Date(), emotionalTone: 'neutral',
        selfRelevance: 0.5, stability: 'episodic', sensory: [],
        embedding: randomEmbedding(), groundingTags: [], activation: 0,
      },
    ];
    const clueVecs = [randomEmbedding()];

    const result = spreadingActivation(
      nodes, clueVecs,
      (id) => [],
      { causalBoost: 1.2, emotionBoost: 1.5 },
      [],
    );
    console.log('activated nodes:', result.activatedNodes.map(n => n.id));
    console.log('log entries:', result.logs.length);
  });
});