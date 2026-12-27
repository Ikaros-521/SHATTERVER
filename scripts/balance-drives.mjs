// Same seed window and 60 Hz step for every free starter. No save, browser or network required.
// node scripts/balance-drives.mjs [early|precise|endless|swarm|full] [seed count]
import { createServer } from 'vite';

const suites = {
  early: { mode: 'campaign', seeds: 100, sloppy: true, seconds: 650, goal: 10 },
  precise: { mode: 'campaign', seeds: 30, sloppy: false, seconds: 650, goal: 10 },
  endless: { mode: 'endless', seeds: 20, sloppy: true, seconds: 650, goal: 10 },
  swarm: { mode: 'swarm', seeds: 100, sloppy: true, seconds: 150 },
  full: { mode: 'campaign', seeds: 30, sloppy: false, seconds: 3000 },
};
const [suite, override] = process.argv.slice(2);
if (suite && !Object.hasOwn(suites, suite)) throw new Error('Unknown suite: ' + suite);
if (override && (!Number.isSafeInteger(Number(override)) || Number(override) < 1)) {
  throw new Error('Expected a positive number of seeds');
}

const server = await createServer({
  configFile: 'vite.toy.config.ts',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
});
try {
  const load = (path) => server.ssrLoadModule('/' + path + '.ts');
  const { Session } = await load('src/game/session');
  const { RNG } = await load('src/core/rng');
  const { CAMPAIGN_LENGTH } = await load('src/game/levels/generator');
  const { STARTERS } = await load('src/game/starters');
  const { DRIVES, driveById } = await load('src/game/drives');
  const { sensible, summarize, worldIsFinite } = await load('tests/sim');

  function play(starter, seed, { mode, goal, sloppy, seconds }) {
    const s = new Session(mode, seed, {
      starter,
      characterBoss: true,
      tricks: true,
      bot: true,
      botSloppy: sloppy,
    });
    const drive = driveById(starter.id);
    const rng = new RNG(seed ^ 0x5eed);
    const target = goal ?? CAMPAIGN_LENGTH;
    const swarm = mode === 'swarm';
    s.start();
    let frame = 0;
    for (; frame < seconds * 60 && s.phase !== 'over' && s.phase !== 'won'; frame++) {
      if (!swarm && s.run.levelsCleared >= target) break;
      if (s.phase === 'draft') {
        // Preview each drive's synergies once. All further picks follow the shared test policy.
        const card =
          (drive && s.draft.find((d) => drive.upgrades.includes(d.id) && !s.run.upgrades[d.id])) ??
          sensible(s.draft, s.run.upgrades, rng);
        if (card) s.choose(card.id);
        else s.skip();
      }
      s.update(1 / 60);
    }
    if (!worldIsFinite(s.world)) throw new Error('Non-finite state: ' + starter.id + ' seed ' + seed);
    const cleared = s.run.levelsCleared;
    const won = swarm ? frame === seconds * 60 && s.phase !== 'over' : cleared >= target;
    if (!won && !swarm && s.phase !== 'over') throw new Error('Timeout: ' + starter.id + ' seed ' + seed);
    return { cleared, won, score: Math.round(s.run.score), time: s.world.time, history: s.run.history };
  }

  const p50 = (values) => (values.length ? Number(summarize(values).median.toFixed(1)) : null);
  for (const [name, config] of Object.entries(suites)) {
    if (suite && suite !== name) continue;
    const n = Number(override) || config.seeds;
    const rows = [];
    for (const starter of [...STARTERS, ...DRIVES]) {
      const runs = Array.from({ length: n }, (_, i) => play(starter, i + 1, config));
      const wins = runs.filter((r) => r.won);
      const scores = runs.map((r) => r.score);
      rows.push({
        starter: starter.id,
        runs: n,
        clearedP50: p50(runs.map((r) => r.cleared)),
        ...(config.mode === 'swarm'
          ? { survived: wins.length }
          : {
              cleared5: runs.filter((r) => r.cleared >= 5).length,
              boss5Sec: p50(runs.flatMap((r) => r.history.filter((h) => h.level === 5).map((h) => h.time))),
              ...(name === 'full'
                ? {
                    cleared25: runs.filter((r) => r.cleared >= 25).length,
                    cleared40: runs.filter((r) => r.cleared >= 40).length,
                  }
                : {}),
              wins: wins.length,
              lastBossSec: p50(wins.map((r) => r.time)),
              winScore: p50(wins.map((r) => r.score)),
            }),
        scoreP50: p50(scores),
        scoreP95: summarize(scores).p95,
      });
    }
    console.log(name, '· scores include early exits, Boss times and winScore are medians of clears.');
    console.table(rows);
  }
} finally {
  await server.close();
}
