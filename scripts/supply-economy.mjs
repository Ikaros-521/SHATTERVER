import { createServer } from 'vite';

// Run with node scripts/supply-economy.mjs. No changes to saves or production gameplay.
const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
  define: { __DOUYIN__: 'false', __XHS__: 'false', __TOY__: 'false', __WECHAT__: 'false' },
});
try {
  const { Session } = await server.ssrLoadModule('/src/game/session.ts');
  const { sensible } = await server.ssrLoadModule('/tests/sim.ts');
  const { RNG } = await server.ssrLoadModule('/src/core/rng.ts');
  const levels = [50, 100, 200, 500];
  const seeds = [1, 2, 3, 4, 5];
  // Spend from actual drops only. Keep enough for one draft refresh, prefer a
  // missing shield, then a boss pulse, otherwise take the short boost.
  for (const mode of ['campaign', 'swarm']) {
    const rows = [];
    for (const seed of seeds) {
      const s = new Session(mode, seed, { bot: true, characterBoss: true });
      const rng = new RNG(seed ^ 0x5eed);
      const row = { seed, first: null, repair: 0, pulse: 0, boost: 0, spent: 0 };
      s.events.on('draft', () => {
        const pick = sensible(s.draft, s.run.upgrades, rng);
        if (pick) s.choose(pick.id);
        else s.skip();
      });
      for (let frame = 0; frame < 60 * 1800 && s.phase === 'playing'; frame++) {
        s.update(1 / 60);
        if (frame % 30 || s.supplyWait || s.world.state !== 'playing') continue;
        const prices = s.supplyPrices;
        for (const item of ['repair', 'pulse', 'boost']) {
          if (item === 'pulse' && !s.supplyBoss) continue;
          if (s.run.crystals < prices[item] + s.rerollCost || !s.exchangeSupply(item)) continue;
          row.first ??= s.supplyLevel;
          row[item]++;
          row.spent += prices[item];
          break;
        }
      }
      rows.push({ ...row, reached: s.run.level, remaining: s.run.crystals, phase: s.phase });
    }
    console.log(mode, 'with supplies');
    console.table(rows);
  }
  for (const strategy of ['standard', 'income', 'bot']) {
    const rows = [];
    for (const seed of seeds) {
      const s = new Session('endless', seed, { bot: true, characterBoss: true });
      const rng = new RNG(seed ^ 0x5eed);
      const row = { seed };
      s.events.on('draft', () => {
        const preferred = strategy === 'income' && s.draft.find((d) => ['lucky', 'recycler'].includes(d.id));
        const pick = preferred || sensible(s.draft, s.run.upgrades, rng);
        if (pick) s.choose(pick.id);
        else s.skip();
      });
      for (let frame = 0; s.phase === 'playing' && frame < 360000; frame++) {
        const level = s.run.level;
        if (levels.includes(level)) row[level] ??= s.run.crystals;
        if (level >= 500) break;
        if (strategy === 'bot') {
          s.update(1 / 60);
          continue;
        }
        // Conditional on clearing every wave. Include initial bricks and sector rewards,
        // excluding summons, temporary buffs and any reroll or exchange spending.
        const w = s.world;
        for (const brick of w.bricks) {
          w.dropLoot(brick);
          for (const p of w.pickups) if (p.kind === 'crystal') s.run.crystals += p.value;
          w.pickups.length = 0;
        }
        w.state = 'cleared';
        s.update(0);
        if (s.run.level === level) throw new Error('No level advance at ' + level);
      }
      rows.push({ ...row, reached: s.run.level, phase: s.phase });
    }
    console.log(strategy);
    console.table(rows);
  }
} finally {
  await server.close();
}
