import { MemoryGraph, MemoryEngine, SiliconFlowAdapter, MemoryStore, EpNodeData, exportToDot, saveDotToFile, DocumentIngester, getEmbeddings } from '../src/index';
import { DreamScheduler } from '../src/scheduler/dreamScheduler';
import { semanticSearch } from '../src/cognitive/semanticSearch';
import * as readline from 'readline';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config();

async function main() {
  console.log("=== 自传神经记忆系统 ===\n");

  const store = new MemoryStore('./memory.db');
  const graph = new MemoryGraph();
  store.loadGraph(graph);

  let currentUserId = 'default';

  if (graph.getAllNodes().length === 0) {
    console.log("冷启动，初始化地面节点...");
    const [groundEmb, selfEmb] = await getEmbeddings([
      '用户叫陈明，量化交易员。',
      '我是助手，目标是深度理解陈明的交易系统需求。',
    ]);
    const groundNode: EpNodeData = {
      id: 'ground-1',
      type: 'ground',
      narrative: '用户叫陈明，量化交易员。',
      timestamp: new Date(),
      emotionalTone: 'neutral',
      selfRelevance: 1.0,
      stability: 'core',
      sensory: [],
      embedding: groundEmb,
      groundingTags: [],
      activation: 0,
      ownerId: 'default',
    };
    graph.addNode(groundNode);

    const selfNode: EpNodeData = {
      id: 'self-1',
      type: 'self_belief',
      narrative: '我是助手，目标是深度理解陈明的交易系统需求。',
      timestamp: new Date(),
      emotionalTone: 'neutral',
      selfRelevance: 1.0,
      stability: 'core',
      sensory: [],
      embedding: selfEmb,
      groundingTags: [],
      activation: 0,
      ownerId: 'default',
    };
    graph.addNode(selfNode);
    store.saveGraph(graph);
  }

  const adapter = new SiliconFlowAdapter();
  const engine = new MemoryEngine(graph, adapter);
  engine.setStorage(store);

  // 梦境调度器（默认每天凌晨3点）
  const scheduler = new DreamScheduler(engine);

  console.log(`已加载 ${graph.getAllNodes().length} 个记忆节点。`);
  console.log("输入内容与助手对话，输入 /dream 执行梦境，输入 /quit 退出。\n");

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const prompt = (q: string) => new Promise<string>(res => rl.question(q, res));

  while (true) {
    const input = await prompt("[用户] ");
    const trimmed = input.trim();
    if (trimmed === '/quit' || trimmed === '/exit') break;

    if (trimmed === '/dream') {
      await engine.dreamCycle();
      continue;
    }
    if (trimmed === '/dream micro') {
      await engine.microDream();
      continue;
    }
    if (trimmed === '/dream deep') {
      await engine.deepDream();
      continue;
    }
    if (trimmed === '/dream grand') {
      await engine.grandDream();
      continue;
    }

    if (trimmed === '/memory') {
      printMemory(graph, engine);
      continue;
    }

    if (trimmed === '/edges') {
      printEdges(graph);
      continue;
    }

    if (trimmed === '/stats') {
      printStats(graph, engine, scheduler);
      continue;
    }

    if (trimmed === '/help') {
      printHelp();
      continue;
    }

    if (trimmed.startsWith('/search ')) {
      const query = trimmed.slice(8);
      await searchMemory(graph, query);
      continue;
    }

    if (trimmed.startsWith('/inspect ')) {
      const id = trimmed.slice(9).trim();
      inspectNode(graph, id);
      continue;
    }

    if (trimmed === '/prune') {
      pruneDormant(graph, engine);
      continue;
    }

    if (trimmed === '/scheduler') {
      printSchedulerStatus(scheduler);
      continue;
    }

    if (trimmed.startsWith('/scheduler ')) {
      const sub = trimmed.slice(11).trim();
      handleSchedulerCmd(scheduler, sub);
      continue;
    }

    if (trimmed.startsWith('/user ')) {
      const uid = trimmed.slice(6).trim();
      currentUserId = uid || 'default';
      console.log(`\n[用户] 已切换到用户: ${currentUserId}\n`);
      continue;
    }

    if (trimmed.startsWith('/memory filter ')) {
      const expr = trimmed.slice(15).trim();
      filterMemory(graph, expr);
      continue;
    }

    if (trimmed === '/timeline') {
      printTimeline(graph);
      continue;
    }

    if (trimmed.startsWith('/forget ')) {
      const id = trimmed.slice(8).trim();
      forgetNode(graph, engine, id);
      continue;
    }

    if (trimmed.startsWith('/challenge ')) {
      const parts = trimmed.slice(11).trim().split(/\s+/);
      if (parts.length >= 2) {
        const id = parts[0];
        const correction = parts.slice(1).join(' ');
        await engine.challengeMemory(id, correction);
      } else {
        console.log('[挑战] 请提供节点 ID 和纠正内容，如: /challenge node-42 正确的应该是...');
      }
      continue;
    }

    if (trimmed.startsWith('/graph export ')) {
      const filepath = trimmed.slice(14).trim();
      exportGraph(graph, filepath);
      continue;
    }

    if (trimmed === '/graph') {
      exportGraph(graph, '');
      continue;
    }

    if (trimmed === '/viz') {
      const { spawn } = require('child_process');
      const serverPath = path.join(__dirname, '..', 'web', 'serve.js');
      spawn('node', [serverPath], { detached: true, stdio: 'ignore' })
        .unref();
      console.log('\n[可视化] 启动中: http://localhost:8080\n');
      continue;
    }

    if (trimmed.startsWith('/merge ')) {
      const parts = trimmed.slice(7).trim().split(/\s+/);
      if (parts.length < 2) {
        console.log('[合并] 用法: /merge <sourceId> <targetId>\n');
        continue;
      }
      const [sourceId, targetId] = parts;
      await engine.mergeNodes(sourceId, targetId);
      continue;
    }

    if (trimmed.startsWith('/ingest ')) {
      const filepath = trimmed.slice(8).trim();
      const ingester = new DocumentIngester(engine);
      try {
        const count = await ingester.ingestFile(filepath);
        console.log(`\n[摄取] 已从文件创建 ${count} 个记忆节点。\n`);
      } catch (err: any) {
        console.log(`\n[摄取] 出错: ${err.message}\n`);
      }
      continue;
    }

    if (trimmed.length > 0) {
      const reply = await engine.processTurn(trimmed, currentUserId);
      console.log(`[助手] ${reply}\n`);
    }
  }

  scheduler.stop();
  rl.close();
  store.close();
  console.log("再见！");
}

// --- CLI 命令实现 ---

function printMemory(graph: MemoryGraph, engine: MemoryEngine): void {
  const nodes = graph.getAllNodes();
  if (nodes.length === 0) {
    console.log("\n[记忆] 暂无记忆节点。\n");
    return;
  }
  console.log(`\n📚 记忆节点 (共 ${nodes.length} 个):`);
  for (const n of nodes) {
    const preview = n.narrative.length > 55 ? n.narrative.slice(0, 55) + '...' : n.narrative;
    const age = getAgeStr(n.timestamp);
    const act = n.activation?.toFixed(2) ?? '0';
    console.log(`  [${n.id}] [${n.type}] ${preview}`);
    console.log(`         稳定度:${n.stability} 情感:${n.emotionalTone} 激活:${act} 年龄:${age}`);
  }
  console.log('');
}

function printEdges(graph: MemoryGraph): void {
  const edges = graph.getAllEdges();
  if (edges.length === 0) {
    console.log("\n[边] 暂无联想边。\n");
    return;
  }
  console.log(`\n🔗 联想边 (共 ${edges.length} 条):`);
  for (const e of edges) {
    const dormancyMark = e.dormancy ? ' 💤' : '';
    console.log(`  ${e.source} --[${e.relation}]--> ${e.target} (权重:${e.weight.toFixed(2)})`);
    console.log(`         噪声:${e.noiseScale?.toFixed(3)} 休眠:${e.dormancy}${dormancyMark}`);
  }
  console.log('');
}

function printStats(graph: MemoryGraph, engine: MemoryEngine, scheduler: DreamScheduler): void {
  const nodes = graph.getAllNodes();
  const edges = graph.getAllEdges();
  const sched = scheduler.status();
  const dormant = edges.filter(e => e.dormancy).length;

  const typeCount: Record<string, number> = {};
  for (const n of nodes) typeCount[n.type] = (typeCount[n.type] ?? 0) + 1;

  console.log(`\n📊 记忆系统统计:`);
  console.log(`  节点总数: ${nodes.length}`);
  for (const [t, c] of Object.entries(typeCount)) console.log(`    - ${t}: ${c}`);
  console.log(`  边总数: ${edges.length} (休眠: ${dormant})`);
  console.log(`  激活日志: ${engine.activationLog.length} 条`);
  console.log(`  调度器: ${sched.enabled ? '运行中' : '未启动'} (${sched.schedule})`);
  if (sched.lastRun) console.log(`    上次运行: ${sched.lastRun.toLocaleString('zh-CN')}`);
  if (sched.nextRun) console.log(`    下次运行: ${sched.nextRun.toLocaleString('zh-CN')}`);
  console.log('');
}

function printHelp(): void {
  console.log(`
🧠 可用命令:
  /memory            查看所有记忆节点
  /memory filter <expr>  按字段过滤记忆，如 type=insight
  /edges             查看所有联想边
  /search <关键词>   搜索记忆节点
  /inspect <id>      查看单个节点详情
  /dream             手动触发梦境巩固
  /dream micro       触发微梦（快速赫布更新）
  /dream deep        触发深梦（完整梦境）
  /dream grand       触发大梦（跨时段全局模式挖掘）
  /prune             清理休眠边
  /stats             查看记忆系统统计
  /timeline          按时间顺序查看所有记忆
  /forget <id>       归档指定记忆节点
  /merge <sourceId> <targetId>  将源节点合并到目标节点
  /challenge <id> <correction>  挑战并纠正记忆节点
  /scheduler         查看调度器状态
  /scheduler start   启动梦境调度器
  /scheduler stop    停止梦境调度器
  /scheduler cron <expr>  设置 cron 表达式
  /user <userId>     切换当前用户 ID
  /graph export [filepath]  导出 DOT 格式图谱
  /viz               启动 Web 图谱可视化 (http://localhost:8080)
  /ingest <filepath>  从文本文件摄取记忆节点
  /help              显示本帮助
  /quit, /exit       退出系统

直接输入文字进行对话。
  `);
}

async function searchMemory(graph: MemoryGraph, query: string): Promise<void> {
  if (!query) {
    console.log('[搜索] 请提供关键词，如: /search 量化\n');
    return;
  }
  const nodes = graph.getAllNodes();
  const results = await semanticSearch(nodes, query, 5);
  if (results.length === 0) {
    console.log(`\n[搜索] 未找到与 "${query}" 语义相关的记忆。\n`);
    return;
  }
  console.log(`\n🔍 搜索 "${query}" (${results.length} 条结果):`);
  for (const r of results) {
    const preview = r.node.narrative.length > 60 ? r.node.narrative.slice(0, 60) + '...' : r.node.narrative;
    console.log(`  [${r.node.id}] [相似度:${r.score.toFixed(3)}] ${preview}`);
  }
  console.log('');
}

function inspectNode(graph: MemoryGraph, id: string): void {
  if (!id) {
    console.log('[查看] 请提供节点 ID，如: /inspect node-42\n');
    return;
  }
  const node = graph.getNode(id);
  if (!node) {
    console.log(`[查看] 节点 ${id} 不存在。\n`);
    return;
  }
  console.log(`\n🔎 节点详情 [${node.id}]:`);
  console.log(`  类型: ${node.type}`);
  console.log(`  叙事: ${node.narrative}`);
  console.log(`  稳定度: ${node.stability}`);
  console.log(`  情感: ${node.emotionalTone}`);
  console.log(`  自我关联: ${node.selfRelevance}`);
  console.log(`  激活: ${node.activation?.toFixed(4) ?? 0}`);
  console.log(`  年龄: ${getAgeStr(node.timestamp)}`);
  console.log(`  创建: ${node.timestamp.toLocaleString('zh-CN')}`);
  if (node.sensory?.length) console.log(`  感官: ${node.sensory.join(', ')}`);
  if (node.groundingTags?.length) console.log(`  接地标签: ${node.groundingTags.join(', ')}`);

  const outEdges = graph.getOutEdges(id);
  const inEdges = graph.getInEdges(id);
  console.log(`  出边: ${outEdges.length}`);
  for (const e of outEdges) console.log(`    -> ${e.target} [${e.relation}] w=${e.weight.toFixed(2)}`);
  console.log(`  入边: ${inEdges.length}`);
  for (const e of inEdges) console.log(`    <- ${e.source} [${e.relation}] w=${e.weight.toFixed(2)}`);
  console.log('');
}

function pruneDormant(graph: MemoryGraph, engine: MemoryEngine): void {
  const edges = graph.getAllEdges();
  const dormant = edges.filter(e => e.dormancy);
  if (dormant.length === 0) {
    console.log('\n[修剪] 无休眠边需要清理。\n');
    return;
  }
  for (const e of dormant) {
    graph.removeEdge(e.id);
  }
  console.log(`\n[修剪] 已清理 ${dormant.length} 条休眠边。\n`);
  engine.save();
}

function printSchedulerStatus(scheduler: DreamScheduler): void {
  const s = scheduler.status();
  console.log(`\n⏰ 梦境调度器:`);
  console.log(`  状态: ${s.enabled ? '运行中' : '已停止'}`);
  console.log(`  Cron: ${s.schedule}`);
  if (s.lastRun) console.log(`  上次: ${s.lastRun.toLocaleString('zh-CN')}`);
  if (s.nextRun) console.log(`  下次: ${s.nextRun.toLocaleString('zh-CN')}`);
  console.log('');
}

function handleSchedulerCmd(scheduler: DreamScheduler, sub: string): void {
  if (sub === 'start') {
    scheduler.start();
  } else if (sub === 'stop') {
    scheduler.stop();
  } else if (sub.startsWith('cron ')) {
    const expr = sub.slice(5).trim();
    console.log(`[调度器] 暂不支持动态修改 cron，请重启并传参。\n`);
  } else {
    console.log('[调度器] 未知子命令: start / stop / cron <expr>\n');
  }
}

function getAgeStr(timestamp: Date): string {
  const days = Math.floor((Date.now() - timestamp.getTime()) / (1000 * 60 * 60 * 24));
  if (days === 0) return '今天';
  if (days === 1) return '1天';
  return `${days}天`;
}

function filterMemory(graph: MemoryGraph, expr: string): void {
  if (!expr || !expr.includes('=')) {
    console.log('[过滤] 请提供过滤表达式，如: /memory filter type=insight\n');
    return;
  }
  const [field, value] = expr.split('=').map(s => s.trim());
  if (!field || !value) {
    console.log('[过滤] 表达式格式错误，请使用 field=value\n');
    return;
  }
  const nodes = graph.getAllNodes().filter(n => {
    const fieldValue = (n as any)[field];
    return fieldValue !== undefined && String(fieldValue) === value;
  });
  if (nodes.length === 0) {
    console.log(`\n[过滤] 未找到 ${field}=${value} 的记忆。\n`);
    return;
  }
  console.log(`\n[过滤] ${field}=${value} (${nodes.length} 条结果):`);
  for (const n of nodes) {
    const preview = n.narrative.length > 60 ? n.narrative.slice(0, 60) + '...' : n.narrative;
    console.log(`  [${n.id}] [${n.type}] ${preview}`);
    console.log(`         稳定度:${n.stability} 情感:${n.emotionalTone}`);
  }
  console.log('');
}

function printTimeline(graph: MemoryGraph): void {
  const nodes = graph.getAllNodes().sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  if (nodes.length === 0) {
    console.log('\n[时间线] 暂无记忆节点。\n');
    return;
  }
  console.log(`\n📅 时间线 (共 ${nodes.length} 条，按时间排序):`);
  nodes.forEach((n, idx) => {
    const preview = n.narrative.length > 50 ? n.narrative.slice(0, 50) + '...' : n.narrative;
    const age = getAgeStr(n.timestamp);
    console.log(`  ${idx + 1}. [${n.id}] [${n.type}] ${preview}`);
    console.log(`      ${age}`);
  });
  console.log('');
}

function forgetNode(graph: MemoryGraph, engine: MemoryEngine, id: string): void {
  if (!id) {
    console.log('[遗忘] 请提供节点 ID，如: /forget node-42\n');
    return;
  }
  const node = graph.getNode(id);
  if (!node) {
    console.log(`[遗忘] 节点 ${id} 不存在。\n`);
    return;
  }
  if (node.stability === 'core') {
    console.log(`[遗忘] 核心节点不可被归档。\n`);
    return;
  }
  node.stability = 'archived';
  engine.save();
  console.log(`\n[遗忘] 节点 ${id} 已归档。\n`);
}

function exportGraph(graph: MemoryGraph, filepath: string): void {
  const dot = exportToDot(graph);
  if (filepath) {
    saveDotToFile(dot, filepath);
    console.log(`\n[导出] DOT 图谱已保存到 ${filepath}\n`);
  } else {
    console.log('\n' + dot);
  }
}

main().catch(console.error);
