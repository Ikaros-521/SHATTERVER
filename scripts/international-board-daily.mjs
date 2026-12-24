/* global fetch, AbortSignal */
import { appendFile } from 'node:fs/promises';
import { CLOUD_CONFIG } from '../src/net/config.ts';

const ROW_LIMIT = 1000;
const SAMPLE_SIZE = 10;
const formatNumber = new Intl.NumberFormat('zh-CN');

async function readLatestArchive() {
  const { gameId, apiKey } = CLOUD_CONFIG;
  const path = `/games/${encodeURIComponent(gameId)}/scoreboards/daily/archives/latest`;
  const response = await fetch(`https://api.cheddaboards.com${path}?limit=${ROW_LIMIT}`, {
    headers: { 'X-Game-ID': gameId, 'X-API-Key': apiKey },
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`归档读取失败（HTTP ${response.status}）`);

  const { ok, data } = await response.json();
  if (
    !ok ||
    data?.config?.period !== 'daily' ||
    !Number.isFinite(data.config.periodStart) ||
    !Array.isArray(data.entries) ||
    !Number.isSafeInteger(data.totalEntries) ||
    data.totalEntries < data.entries.length ||
    data.entries.some(({ rank, score }) => !Number.isSafeInteger(rank) || !Number.isFinite(score))
  ) {
    throw new Error('归档数据格式异常');
  }
  return data;
}

function renderReport(date, archive) {
  const title = `## 国际榜日报 · ${date}（UTC）`;
  const periodStart = archive && new Date(archive.config.periodStart / 1_000_000);
  if (!periodStart || periodStart.toISOString().slice(0, 10) !== date) {
    return `${title}\n\n所查日期的日榜归档暂未提供，暂无可报告的上榜人数。\n`;
  }

  const { entries, totalEntries } = archive;
  const lines = [
    title,
    '',
    `**日榜上榜人数** ${formatNumber.format(totalEntries)}`,
    '',
    '日榜每位玩家保留一条最佳成绩。未提交成绩的玩家不在此统计中。',
  ];
  if (entries.length < totalEntries) {
    lines.push('', `服务端返回了 ${formatNumber.format(entries.length)} 条成绩，低分记录来自这一范围。`);
  }
  if (entries.length > 0) {
    lines.push('', '### 低分记录', '', '| 榜单名次 | 分数 |', '| ---: | ---: |');
    const sample = [...entries].sort((a, b) => a.score - b.score || a.rank - b.rank).slice(0, SAMPLE_SIZE);
    for (const { rank, score } of sample) {
      lines.push(`| ${rank} | ${formatNumber.format(score)} |`);
    }
  }
  return `${lines.join('\n')}\n`;
}

try {
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const report = renderReport(yesterday, await readLatestArchive());
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) await appendFile(summaryPath, report, 'utf8');
  else process.stdout.write(report);
} catch (error) {
  console.error(`国际榜日报生成失败：${error.message}`);
  process.exitCode = 1;
}
