import * as fs from 'fs';
import * as path from 'path';
import { MemoryEngine } from '../core/memoryEngine';
import { EpNodeData } from '../types/index';
import { uuid, randomEmbedding } from '../core/utils';
import { getEmbeddings } from '../llm/client';

export class DocumentIngester {
  constructor(private engine: MemoryEngine) {}

  private chunkText(text: string, maxChars: number): string[] {
    const chunks: string[] = [];
    const paragraphs = text.split(/\n\n+/);
    let current = '';
    for (const para of paragraphs) {
      if ((current + '\n\n' + para).length <= maxChars) {
        current += (current ? '\n\n' : '') + para;
      } else {
        if (current) chunks.push(current);
        current = para;
      }
    }
    if (current) chunks.push(current);
    return chunks;
  }

  async ingestFile(filePath: string): Promise<number> {
    if (!fs.existsSync(filePath)) {
      throw new Error(`文件不存在: ${filePath}`);
    }
    const ext = path.extname(filePath).toLowerCase();
    const langMap: Record<string, string> = {
      '.ts': 'typescript', '.tsx': 'typescript', '.js': 'javascript',
      '.py': 'python', '.rs': 'rust', '.go': 'go', '.java': 'java',
      '.md': 'markdown', '.txt': 'text', '.json': 'json',
    };
    const codeLanguage = langMap[ext] ?? 'text';
    const content = fs.readFileSync(filePath, 'utf-8');
    const chunks = this.chunkText(content, 500);
    let count = 0;
    for (const chunk of chunks) {
      try {
        const embeddings = await getEmbeddings([chunk]);
        const node: EpNodeData = {
          id: uuid(),
          type: codeLanguage !== 'text' && codeLanguage !== 'markdown' ? 'code' : 'event',
          narrative: chunk.slice(0, 200),
          timestamp: new Date(),
          emotionalTone: 'neutral',
          selfRelevance: 0.6,
          stability: 'episodic',
          sensory: [],
          embedding: embeddings[0] ?? randomEmbedding(),
          groundingTags: ['文档摄取'],
          activation: 0,
          codeLanguage: codeLanguage !== 'text' ? codeLanguage : undefined,
          codeBlock: codeLanguage !== 'text' && codeLanguage !== 'markdown' ? chunk : undefined,
          sourceFile: filePath,
        };
        this.engine.graph.addNode(node);
        count++;
      } catch (err) {
        console.warn(`[摄取] 处理片段失败: ${err}`);
      }
    }
    this.engine.save();
    return count;
  }
}