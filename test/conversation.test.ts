import { describe, it, expect } from 'vitest';
import { ConversationWindow } from '../src/llm/conversation';

describe('ConversationWindow', () => {
  describe('basic operations', () => {
    it('should start empty', () => {
      const cw = new ConversationWindow(10);
      expect(cw.getSize('u1')).toBe(0);
      expect(cw.getHistory('u1')).toEqual([]);
    });

    it('should add and retrieve turns', () => {
      const cw = new ConversationWindow(10);
      cw.add('u1', 'user', '你好');
      cw.add('u1', 'assistant', '你好！');
      const hist = cw.getHistory('u1');
      expect(hist.length).toBe(2);
      expect(hist[0]).toMatchObject({ role: 'user', content: '你好' });
      expect(hist[1]).toMatchObject({ role: 'assistant', content: '你好！' });
    });
  });

  describe('sliding window', () => {
    it('should evict oldest turn when exceeding maxHistory', () => {
      const cw = new ConversationWindow(3);
      cw.add('u1', 'user', 'msg1');
      cw.add('u1', 'user', 'msg2');
      cw.add('u1', 'user', 'msg3');
      cw.add('u1', 'user', 'msg4');
      const hist = cw.getHistory('u1');
      expect(hist.length).toBe(3);
      expect(hist[0].content).toBe('msg2'); // msg1 evicted
      expect(hist[1].content).toBe('msg3');
      expect(hist[2].content).toBe('msg4');
    });

    it('should maintain separate windows per userId', () => {
      const cw = new ConversationWindow(2);
      cw.add('u1', 'user', 'u1-msg1');
      cw.add('u1', 'user', 'u1-msg2');
      cw.add('u2', 'user', 'u2-msg1');
      expect(cw.getHistory('u1').length).toBe(2);
      expect(cw.getHistory('u2').length).toBe(1);
    });

    it('should handle interleaved roles', () => {
      const cw = new ConversationWindow(10);
      cw.add('u1', 'user', '问题');
      cw.add('u1', 'assistant', '回答');
      cw.add('u1', 'user', '追问');
      cw.add('u1', 'assistant', '追问回答');
      const hist = cw.getHistory('u1');
      expect(hist.length).toBe(4);
      expect(hist.map(t => t.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
    });
  });

  describe('formatForPrompt', () => {
    it('should format user turn correctly', () => {
      const cw = new ConversationWindow(10);
      cw.add('u1', 'user', '你好');
      expect(cw.formatForPrompt('u1')).toBe('用户: 你好');
    });

    it('should format assistant turn correctly', () => {
      const cw = new ConversationWindow(10);
      cw.add('u1', 'assistant', '有什么可以帮你？');
      expect(cw.formatForPrompt('u1')).toBe('助手: 有什么可以帮你？');
    });

    it('should format multi-turn conversation', () => {
      const cw = new ConversationWindow(10);
      cw.add('u1', 'user', '你好');
      cw.add('u1', 'assistant', '你好！有什么可以帮你？');
      cw.add('u1', 'user', '我的名字是张三');
      const formatted = cw.formatForPrompt('u1');
      expect(formatted).toBe(
        '用户: 你好\n助手: 你好！有什么可以帮你？\n用户: 我的名字是张三',
      );
    });

    it('should return empty string for unknown userId', () => {
      const cw = new ConversationWindow(10);
      expect(cw.formatForPrompt('unknown')).toBe('');
    });
  });

  describe('clear', () => {
    it('should clear history for userId', () => {
      const cw = new ConversationWindow(10);
      cw.add('u1', 'user', 'msg1');
      cw.add('u1', 'assistant', 'msg2');
      cw.clear('u1');
      expect(cw.getSize('u1')).toBe(0);
    });

    it('should not affect other users', () => {
      const cw = new ConversationWindow(10);
      cw.add('u1', 'user', 'u1');
      cw.add('u2', 'user', 'u2');
      cw.clear('u1');
      expect(cw.getSize('u1')).toBe(0);
      expect(cw.getSize('u2')).toBe(1);
    });
  });

  describe('buildRagPrompt', () => {
    it('should include all prompt segments', () => {
      const cw = new ConversationWindow(10);
      cw.add('u1', 'user', '之前的事');
      cw.add('u1', 'assistant', '我记得');
      const prompt = cw.buildRagPrompt('u1', '现在的事', '相关记忆', 'custom system');
      expect(prompt.system).toBe('custom system');
      expect(prompt.history).toContain('之前的事');
      expect(prompt.history).toContain('我记得');
      expect(prompt.context).toBe('相关记忆');
      expect(prompt.currentInput).toBe('现在的事');
    });

    it('should use default system prompt when not provided', () => {
      const cw = new ConversationWindow(10);
      const prompt = cw.buildRagPrompt('u1', 'hi', 'ctx');
      expect(prompt.system.length).toBeGreaterThan(0);
      expect(prompt.system).toContain('记忆');
    });
  });
});
