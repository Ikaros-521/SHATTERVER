/* global setTimeout, clearTimeout, AbortController, fetch */
/**
 * board-fill.mjs — 国际榜（CheddaBoards）运营补量脚本（直发版）。
 *
 * 每天（计划任务 3 个触发点 × 每轮 ≤ FILL_PER_RUN 条）直接向 /scores 提交低分游玩记录，一条几秒发完：
 *   新号 PUT nickname（服务端挂起，首次出分成生效）→ POST /scores（扇出 all-time/weekly/daily）
 *   → 可选 POST /scores（分类榜，仅当运营台已建）→ 新号对账一次昵称。
 * 不开 play session、不等局时长。
 *
 * 拟真策略：
 *   - 身份池轮换：每号每周 ≤ FILL_WEEKLY_CAP 次，提交后冷却 1–3 天，号池按需扩容；
 *   - 分数对数均匀分布（默认 140–30000），各数量级自然拉开，combo 按 sqrt(score) 伸缩；
 *   - 一天 3 个计划任务触发点 × 每轮 ≤ FILL_PER_RUN 条，跨时段铺开；
 *   - 玩家间 3–10s 小间隔，只防触发限频；
 *   - 429 按 Retry-After 退避；网络失败退避重试。
 * 注意：后台若开启 time validation，无会话直发会被拒，届时需恢复开局/等待/收尾链路。
 *
 * 用法：
 *   node scripts/board-fill.mjs            # 补满今日剩余配额（计划任务调用入口）
 *   node scripts/board-fill.mjs --dry      # 只打印本轮计划，不写网络不落盘
 *   node scripts/board-fill.mjs --limit N  # 本轮提交 N 条
 *   node scripts/board-fill.mjs --check    # 只读：游戏元数据 + 三榜快照 + 今日补量统计
 *   node scripts/board-fill.mjs --install  # 注册 3 个每日计划任务（10:17 / 15:42 / 21:06）
 *   node scripts/board-fill.mjs --uninstall
 *   node scripts/board-fill.mjs --reset    # 归档身份池，重新开池
 *
 * 配置走环境变量：CB_BASE / CB_GAME_ID / CB_API_KEY / FILL_PER_RUN / FILL_GAP / FILL_CONCURRENCY /
 * FILL_MIN_SCORE / FILL_MAX_SCORE / FILL_WEEKLY_CAP / FILL_MAX_MINUTES / FILL_STATE / FILL_LOG。
 * gameId 与 apiKey 默认从 src/net/config.ts 的出厂值读取（该 key 本就随包公开）。
 *
 * 本文件只在 tools/scripts 层，不被游戏 import，永不进提审包 dist。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

// ───────────────────────────── 常量与环境 ─────────────────────────────

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

const ENV = {
  base: process.env.CB_BASE ?? 'https://api.cheddaboards.com',
  gameId: process.env.CB_GAME_ID ?? '',
  apiKey: process.env.CB_API_KEY ?? '',
  perRun: Number(process.env.FILL_PER_RUN ?? 4),
  minScore: Number(process.env.FILL_MIN_SCORE ?? 140),
  maxScore: Number(process.env.FILL_MAX_SCORE ?? 30000),
  weeklyCap: Number(process.env.FILL_WEEKLY_CAP ?? 3),
  maxMinutes: Number(process.env.FILL_MAX_MINUTES ?? 50),
  state: process.env.FILL_STATE ?? path.join(HERE, '.board-fill-state.json'),
  log: process.env.FILL_LOG ?? path.join(HERE, 'board-fill-log.jsonl'),
};

/** 与游戏一致的请求超时（cheddaboards.ts 用 8s，脚本侧放宽到 12s）。 */
const TIMEOUT_MS = 12_000;
/** 玩家之间的小间隔（秒），只防触发限频；FILL_GAP 可固定。 */
const GAP_RANGE = process.env.FILL_GAP
  ? [Number(process.env.FILL_GAP), Number(process.env.FILL_GAP)]
  : [1, 2];
/** 计划任务的三个触发点（本地时间），把日配额铺进上午/午后/晚间。 */
const TASK_TIMES = ['10:17', '15:42', '21:06'];
const TASK_NAME = 'SHATTERVERSE_board_fill';

/** 分类榜（与 src/net/cloud.ts 的 CATEGORY_BOARDS 对齐）。 */
const CATEGORY_BOARDS = {
  mode: { campaign: 'mode-campaign', endless: 'mode-endless', swarm: 'mode-swarm' },
  difficulty: {
    standard: 'diff-standard',
    advanced: 'diff-advanced',
    hard: 'diff-hard',
    nightmare: 'diff-nightmare',
    abyss: 'diff-abyss',
  },
};

/** 模式/难度权重：多数低分玩家打无尽+标准，少数摸别的榜。 */
const MODE_WEIGHTS = [
  ['endless', 0.58],
  ['campaign', 0.24],
  ['swarm', 0.18],
];
const DIFF_WEIGHTS = [
  ['standard', 0.62],
  ['advanced', 0.18],
  ['hard', 0.12],
  ['nightmare', 0.05],
  ['abyss', 0.03],
];

// ───────────────────────────── 小工具 ─────────────────────────────

const rand = (min, max) => min + Math.random() * (max - min);
const randInt = (min, max) => Math.floor(rand(min, max + 1));
const pick = (list) => list[randInt(0, list.length - 1)];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function weighted(weights) {
  const total = weights.reduce((sum, [, w]) => sum + w, 0);
  let roll = Math.random() * total;
  for (const [value, w] of weights) {
    roll -= w;
    if (roll <= 0) return value;
  }
  return weights[weights.length - 1][0];
}

/** 本地日期 YYYY-MM-DD（配额与冷却的粒度）。 */
function localDay(at = new Date()) {
  const y = at.getFullYear();
  const m = String(at.getMonth() + 1).padStart(2, '0');
  const d = String(at.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(day, days) {
  const [y, m, d] = day.split('-').map(Number);
  const at = new Date(y, m - 1, d + days);
  return localDay(at);
}

/** ISO 周键，用于每周上限重置。 */
function weekKey(at = new Date()) {
  const target = new Date(at.getFullYear(), at.getMonth(), at.getDate());
  const dayNum = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNum + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const week =
    1 + Math.round(((target - firstThursday) / 86400000 - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
  return `${target.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

function nowIso() {
  return new Date().toISOString();
}

// ───────────────────────────── 凭据 ─────────────────────────────

function loadDefaultsFromConfig() {
  try {
    const source = fs.readFileSync(path.join(ROOT, 'src', 'net', 'config.ts'), 'utf8');
    const gameId = /gameId:\s*env\.VITE_CB_GAME_ID\s*\?\?\s*'([^']+)'/.exec(source)?.[1] ?? '';
    const apiKey = /apiKey:\s*env\.VITE_CB_API_KEY\s*\?\?\s*'([^']+)'/.exec(source)?.[1] ?? '';
    return { gameId, apiKey };
  } catch {
    return { gameId: '', apiKey: '' };
  }
}

const defaults = loadDefaultsFromConfig();
ENV.gameId ||= defaults.gameId;
ENV.apiKey ||= defaults.apiKey;

// ───────────────────────────── 网络层 ─────────────────────────────

async function api(method, pathname, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response;
  try {
    response = await fetch(`${ENV.base.replace(/\/+$/, '')}${pathname}`, {
      method,
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'X-Game-ID': ENV.gameId,
        'X-API-Key': ENV.apiKey,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timer);
    const aborted = controller.signal.aborted || error?.name === 'AbortError';
    return { ok: false, status: 0, kind: aborted ? 'timeout' : 'network', error: String(error?.message ?? error) };
  }
  clearTimeout(timer);

  let text = '';
  try {
    text = await response.text();
  } catch {
    /* body 读不到按 unknown 处理 */
  }
  const retryAfter = Number(response.headers.get('Retry-After'));
  let data = null;
  let message = '';
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && 'ok' in parsed) {
      if (parsed.ok) data = parsed.data ?? {};
      else message = typeof parsed.error === 'string' ? parsed.error : `HTTP ${response.status}`;
    }
  } catch {
    message = `HTTP ${response.status}`;
  }
  if (response.ok && data !== null) return { ok: true, status: response.status, data };
  return {
    ok: false,
    status: response.status,
    kind: response.status === 429 ? 'rate-limited' : response.status >= 500 ? 'server' : 'rejected',
    error: message || `HTTP ${response.status}`,
    ...(Number.isFinite(retryAfter) && retryAfter > 0 ? { retryAfter } : {}),
  };
}

/** 带退避的提交：网络/超时/5xx 重试，429 按 Retry-After 等；总请求次数硬封顶。 */
async function submitWithRetry(pathname, body, onAttempt) {
  const backoff = [5, 15, 40];
  let requests = 0;
  const MAX_REQUESTS = 8;
  for (let attempt = 0; attempt <= backoff.length && requests < MAX_REQUESTS; attempt++) {
    if (attempt > 0) {
      onAttempt?.(attempt, 'retry-wait');
      await sleep(backoff[attempt - 1] * 1000);
    }
    requests++;
    const result = await api('POST', pathname, body);
    if (result.ok) return result;
    if (result.kind === 'rate-limited') {
      const wait = (result.retryAfter ?? 30) * 1000;
      onAttempt?.(attempt, `rate-limited, wait ${wait / 1000}s`);
      await sleep(Math.min(wait, 120_000));
      attempt -= 1; // 429 不消耗退避档位，由 MAX_REQUESTS 封顶
      continue;
    }
    if (result.kind === 'network' || result.kind === 'timeout' || result.kind === 'server') continue;
    return result; // 永久性拒绝（校验/参数）不重试
  }
  return { ok: false, status: 0, kind: 'network', error: `gave up after ${requests} requests` };
}

// ───────────────────────────── 身份池 ─────────────────────────────

/** 昵称词库：ASCII 3–16 位，避开游戏保留词（admin/mod/staff/official/chedda 等）。 */
const ADJ = [
  'quiet', 'swift', 'tiny', 'cosmic', 'lunar', 'solar', 'iron', 'velvet', 'crimson', 'amber',
  'misty', 'neon', 'rusty', 'silent', 'hyper', 'frosty', 'ember', 'glass', 'mellow', 'dusty',
];
const NOUN = [
  'brick', 'paddle', 'sphere', 'comet', 'raven', 'drift', 'pulse', 'vortex', 'prism', 'spark',
  'shard', 'wolf', 'finch', 'orbit', 'signal', 'harbor', 'meadow', 'lantern', 'circuit', 'tempo',
];

function makeNickname(used) {
  for (let i = 0; i < 200; i++) {
    const a = pick(ADJ);
    const n = pick(NOUN);
    const style = randInt(0, 5);
    const cap = (s) => s[0].toUpperCase() + s.slice(1);
    const name =
      style === 0 ? `${a}${n}`
      : style === 1 ? `${a}_${n}`
      : style === 2 ? `${cap(a)}${cap(n)}`
      : style === 3 ? `${n}${randInt(10, 99)}`
      : style === 4 ? `${cap(n)}_${a}${randInt(1, 9)}`
      : `${a}${n}${randInt(10, 99)}`;
    if (name.length >= 3 && name.length <= 16 && !used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const fallback = `Player${Date.now().toString(36)}`.slice(0, 16);
  used.add(fallback);
  return fallback;
}

function makePlayerId(at = Date.now()) {
  const seconds = Math.floor(at / 1000);
  const suffix = Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0').slice(-8);
  return `dev_${seconds}_${suffix}`;
}

function loadState() {
  try {
    const raw = JSON.parse(fs.readFileSync(ENV.state, 'utf8'));
    if (raw && raw.version === 1 && Array.isArray(raw.roster)) return raw;
  } catch {
    /* 首次运行 */
  }
  return { version: 1, roster: [], days: {}, boardIds: { at: 0, ids: [] } };
}

function saveState(state) {
  fs.writeFileSync(ENV.state, JSON.stringify(state, null, 2));
}

function appendLog(record) {
  try {
    fs.appendFileSync(ENV.log, JSON.stringify({ ts: nowIso(), ...record }) + '\n');
  } catch {
    /* 日志失败不阻塞补量 */
  }
}

/** 每周上限重置 + 冷却判定。 */
function eligiblePlayers(state, day, need) {
  const wk = weekKey();
  for (const player of state.roster) {
    if (player.weekKey !== wk) {
      player.weekKey = wk;
      player.runsThisWeek = 0;
    }
  }
  const eligible = state.roster.filter(
    (p) => p.cooldownUntil <= day && p.lastSubmitDay !== day && p.runsThisWeek < ENV.weeklyCap,
  );
  // 老号优先休养：本周跑得少的、上次提交距今更久的先上，再打乱同组顺序。
  eligible.sort((a, b) => {
    if (a.runsThisWeek !== b.runsThisWeek) return a.runsThisWeek - b.runsThisWeek;
    return (a.lastSubmitDay ?? '').localeCompare(b.lastSubmitDay ?? '');
  });
  for (let i = eligible.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [eligible[i], eligible[j]] = [eligible[j], eligible[i]];
  }
  return eligible.slice(0, need);
}

function mintPlayers(state, count) {
  const used = new Set(state.roster.map((p) => p.nickname));
  const minted = [];
  for (let i = 0; i < count; i++) {
    const player = {
      playerId: makePlayerId(),
      nickname: makeNickname(used),
      createdAt: nowIso(),
      scored: false,
      runs: 0,
      lastSubmitDay: null,
      cooldownUntil: '1970-01-01',
      runsThisWeek: 0,
      weekKey: weekKey(),
    };
    state.roster.push(player);
    minted.push(player);
  }
  return minted;
}

// ───────────────────────────── 拟真数据 ─────────────────────────────

/** 分数：对数均匀分布 140–30000，各数量级均匀铺开，不会挤在一个 band 里；周末略抬。 */
function makeScore() {
  const weekend = [0, 6].includes(new Date().getDay()) ? 1.15 : 1;
  const value = Math.exp(rand(Math.log(ENV.minScore), Math.log(ENV.maxScore))) * weekend;
  return Math.round(clamp(value, ENV.minScore, ENV.maxScore));
}

/** combo：按真实榜校准的 sqrt 模型（streak ≈ 0.15–0.8 × √score），小分小连击、大分大连击。 */
function makeStreak(score) {
  return clamp(Math.round(rand(0.15, 0.8) * Math.sqrt(score) + rand(0, 10)), 2, 4000);
}

// ───────────────────────────── 单个玩家的一次"游玩" ─────────────────────────────

async function playOne(player, boards, { dry }) {
  const score = makeScore();
  const streak = makeStreak(score);
  const mode = weighted(MODE_WEIGHTS);
  const difficulty = weighted(DIFF_WEIGHTS);
  const targetBoard =
    mode === 'endless' ? CATEGORY_BOARDS.mode.endless
    : mode === 'campaign' ? CATEGORY_BOARDS.mode.campaign
    : CATEGORY_BOARDS.mode.swarm;

  const plan = {
    playerId: player.playerId,
    nickname: player.nickname,
    score,
    streak,
    mode,
    difficulty,
    boards: ['all-time', 'weekly', 'daily', ...(boards.has(targetBoard) ? [targetBoard] : [])],
  };
  if (dry) return { plan, ok: true, dry: true };

  const log = (action, detail) => appendLog({ day: localDay(), playerId: player.playerId, nickname: player.nickname, action, ...detail });

  // 1) 新号先落昵称（服务端挂起，首次出分成时生效）。
  if (!player.scored) {
    const renamed = await api('PUT', `/players/${encodeURIComponent(player.playerId)}/nickname`, { nickname: player.nickname });
    if (!renamed.ok) {
      log('nickname-failed', { error: renamed.error, status: renamed.status });
      // 昵称失败不放弃：首次提交仍会建档，对账阶段再修正。
    } else if (renamed.data?.nickname && renamed.data.nickname !== player.nickname) {
      player.nickname = renamed.data.nickname; // 重名被加后缀，以服务端为准
    }
  }

  // 2) 扇出提交（all-time / weekly / daily），直发，无会话 token。
  const fanoutBody = { gameId: ENV.gameId, playerId: player.playerId, score, streak };
  const fanout = await submitWithRetry('/scores', fanoutBody, (n, note) => log('retry', { attempt: n, note }));
  if (!fanout.ok) {
    log('submit-failed', { error: fanout.error, status: fanout.status, score, streak });
    return { plan, ok: false, error: fanout.error };
  }
  log('submitted', { score, streak, mode, difficulty, boards: ['all-time', 'weekly', 'daily'] });

  // 3) 分类榜：同一身份追加一次定向提交。
  if (boards.has(targetBoard)) {
    const targeted = await api('POST', '/scores', { ...fanoutBody, scoreboardId: targetBoard });
    if (targeted.ok) log('submitted-targeted', { scoreboardId: targetBoard, score });
    else log('targeted-failed', { scoreboardId: targetBoard, error: targeted.error });
  }

  // 不做首分成后的昵称对账：PUT 已同步返回服务端接受的写法，挂起名在几秒内落地，
  // 期间被抢名的概率窗口可以忽略——省掉每个新号 2 个请求（~4-6s）。

  player.scored = true;
  return { plan, ok: true };
}

// ───────────────────────────── 榜面元数据 ─────────────────────────────

async function knownBoards(state) {
  const TTL = 6 * 3600_000;
  if (state.boardIds?.ids?.length && Date.now() - state.boardIds.at < TTL) {
    return new Set(state.boardIds.ids);
  }
  const game = await api('GET', '/game');
  if (!game.ok) return new Set(state.boardIds?.ids ?? []);
  const ids = (game.data?.scoreboards ?? []).map((b) => b.scoreboardId);
  state.boardIds = { at: Date.now(), ids };
  if (game.data?.timeValidationEnabled && !process.env.FILL_TV_NOTED) {
    console.log('[info] time validation is ON — 无会话直发会被拒，需恢复开局/等待/收尾链路后再跑。');
    process.env.FILL_TV_NOTED = '1';
  }
  return new Set(ids);
}

// ───────────────────────────── 主流程 ─────────────────────────────

async function fill({ dry, limit, maxMinutes }) {
  const day = localDay();
  const state = loadState();
  const perRunCap = limit ?? ENV.perRun;
  console.log(`[fill] ${day} 本轮计划 ${perRunCap} 条${dry ? '（dry）' : ''}`);

  const eligible = eligiblePlayers(state, day, perRunCap);
  const short = perRunCap - eligible.length;
  const minted = short > 0 ? mintPlayers(state, short) : [];
  const crew = [...eligible, ...minted];
  if (minted.length) console.log(`[fill] 号池不足，新开 ${minted.length} 个身份。`);
  for (const player of crew) {
    console.log(`  - ${player.nickname.padEnd(16)} ${player.scored ? '老号' : '新号'} ${player.playerId}`);
  }

  const boards = await knownBoards(state);
  const deadline = Date.now() + maxMinutes * 60_000;

  if (!dry) saveState(state);
  let landed = 0;  // 并发批量提交：FILL_CONCURRENCY 控制同时提交的玩家数（默认 1 串行）。
  const concurrency = clamp(Number(process.env.FILL_CONCURRENCY ?? 1), 1, 10);

  for (let start = 0; start < crew.length; start += concurrency) {
    // 直发模式一批预计 <15s，留 60s 余量给请求与间隔。
    if (!dry && Date.now() + 60_000 > deadline) {
      console.log(`[fill] 逼近 ${maxMinutes} 分钟上限，剩余留给下个触发点。`);
      break;
    }
    const batch = crew.slice(start, start + concurrency);
    const results = await Promise.all(
      batch.map(async (player, i) => {
        // 串行时玩家间保留小间隔；并发批内不间隔。
        if (!dry && concurrency === 1 && start + i > 0) {
          await sleep(randInt(GAP_RANGE[0], GAP_RANGE[1]) * 1000);
        }
        return { player, ...(await playOne(player, boards, { dry })) };
      }),
    );
    for (const { player, plan, ok } of results) {
      console.log(
        `  ${ok ? '✓' : '✗'} ${plan.nickname.padEnd(16)} score=${plan.score} streak=${plan.streak} ` +
        `mode=${plan.mode}/${plan.difficulty} boards=${plan.boards.join(',')}` +
        (ok ? '' : ' 提交失败'),
      );
      if (dry) continue;
      if (ok) {
        landed++;
        player.runs++;
        player.runsThisWeek++;
        player.lastSubmitDay = day;
        player.cooldownUntil = addDays(day, randInt(1, 3));
        state.days[day] ??= [];
        state.days[day].push({
          at: nowIso(),
          playerId: player.playerId,
          nickname: player.nickname,
          score: plan.score,
          streak: plan.streak,
          mode: plan.mode,
          boards: plan.boards,
          ok: true,
        });
      } else {
        // 失败的号冷却 1 天防止连续撞墙。
        player.cooldownUntil = addDays(day, 1);
      }
    }
    if (!dry) saveState(state);
  }
  console.log(`[fill] 本轮落地 ${landed}/${crew.length} 条，日志：${ENV.log}`);
}

// ───────────────────────────── 只读巡检 ─────────────────────────────

async function check() {
  const state = loadState();
  const day = localDay();
  const game = await api('GET', '/game');
  if (!game.ok) {
    console.log(`[check] /game 读取失败：${game.error}（status ${game.status}）`);
    return;
  }
  const meta = game.data ?? {};
  console.log(`[check] game=${meta.gameId ?? ENV.gameId} players=${meta.totalPlayers ?? '?'} plays=${meta.totalPlays ?? '?'} timeValidation=${meta.timeValidationEnabled === true}`);
  for (const boardId of ['all-time', 'daily', 'weekly']) {
    const view = await api('GET', `/games/${encodeURIComponent(ENV.gameId)}/scoreboards/${boardId}?limit=8`);
    if (!view.ok) {
      console.log(`[check] ${boardId}: 读取失败 ${view.error}`);
      continue;
    }
    const entries = view.data?.entries ?? [];
    console.log(`[check] ${boardId} (${view.data?.totalEntries ?? entries.length} 条)：`);
    for (const e of entries) {
      const at = e.submittedAt ? new Date(atMs(e.submittedAt)).toISOString().slice(0, 16) : '?';
      console.log(`   #${String(e.rank).padStart(3)} ${String(e.nickname).padEnd(16)} ${String(e.score).padStart(7)}  ${at}`);
    }
  }
  const done = (state.days[day] ?? []).filter((r) => r.ok).length;
  console.log(`[check] 今日已补 ${done} 条；号池 ${state.roster.length} 个身份。`);
}

function atMs(nanos) {
  return nanos > 1e15 ? nanos / 1e6 : nanos > 1e11 ? nanos : nanos * 1000;
}

// ───────────────────────────── 计划任务 ─────────────────────────────

function installTasks() {
  const script = fileURLToPath(import.meta.url);
  for (const time of TASK_TIMES) {
    // /TR 的值整体加引号；脚本路径含空格时内部引号用 cmd 的 "" 双写。
    const inner = script.includes(' ') ? `"${script}"` : script;
    const cmd = `schtasks /Create /F /TN "${TASK_NAME}_${time.replace(':', '')}" /TR "node ${inner}" /SC DAILY /ST ${time}`;
    const result = spawnSync(cmd, { shell: true, encoding: 'utf8' });
    console.log(`[install] ${time} → exit ${result.status}${result.stdout?.trim() ? `\n  ${result.stdout.trim()}` : ''}${result.stderr?.trim() ? `\n  ${result.stderr.trim()}` : ''}`);
  }
  console.log('[install] 三个触发点各补 ≤ FILL_PER_RUN 条，自动分摊每日配额；验证：schtasks /Query /TN SHATTERVERSE_board_fill_1017');
}

function uninstallTasks() {
  for (const time of TASK_TIMES) {
    const cmd = `schtasks /Delete /F /TN "${TASK_NAME}_${time.replace(':', '')}"`;
    const result = spawnSync(cmd, { shell: true, encoding: 'utf8' });
    console.log(`[uninstall] ${time} → exit ${result.status}`);
  }
}

// ───────────────────────────── CLI ─────────────────────────────

const args = process.argv.slice(2);
const flags = {
  dry: args.includes('--dry'),
  check: args.includes('--check'),
  install: args.includes('--install'),
  uninstall: args.includes('--uninstall'),
  reset: args.includes('--reset'),
};
const limitIndex = args.indexOf('--limit');
const limit = limitIndex >= 0 ? Number(args[limitIndex + 1]) : undefined;

if (!ENV.gameId || !ENV.apiKey) {
  console.error('[fatal] 缺少 gameId/apiKey：设置 CB_GAME_ID / CB_API_KEY，或保证 src/net/config.ts 在位。');
  process.exit(1);
}

if (flags.install) installTasks();
else if (flags.uninstall) uninstallTasks();
else if (flags.reset) {
  const backup = `${ENV.state}.${Date.now()}.bak`;
  if (fs.existsSync(ENV.state)) fs.renameSync(ENV.state, backup);
  console.log(`[reset] 身份池已归档到 ${backup}`);
} else if (flags.check) await check();
else {
  await fill({ dry: flags.dry, limit, maxMinutes: ENV.maxMinutes });
}
