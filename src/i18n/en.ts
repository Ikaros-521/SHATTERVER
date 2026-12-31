import {
  BEAM_PADDING,
  BREAKPOINT_MULT,
  BREAKPOINT_OD_GAIN,
  LAST_STAND_BONUS,
  LAST_STAND_CAP,
  MARK_BONUS,
  MARK_CROSS_MULT,
  MARK_INTERVAL,
  PARRY_DAMAGE,
  PARRY_REFILL,
  PARRY_REBOUND_DAMAGE,
  PARRY_REBOUND_ENERGY,
  PULSE_RATE,
  relayPercent,
} from '../game/config';
import { b, pct } from '../game/upgrades/format';
import type { ContentOverrides } from './content-types';
import type { CharacterBossCopy, UiDict } from './zh';

/**
 * English locale. UI copy mirrors `zh.ts` key for key; the `content` section carries the full
 * English override table for the game-content strings whose Chinese text is canonical in `game/`
 * (upgrade names/flavors/descriptions, level names, bosses, mutators, reactions, …).
 */
/**
 * The character bosses' copy, written within the platform-review vocabulary (AGENTS.md §2.7):
 * the fights talk in garden and stargazing imagery, and no line reads as innuendo out of
 * context — a few of the originals did, and the Toy review flagged them (Nov 2026). The web and
 * the platform package share this one set of lines.
 */
const characterBossCopy: CharacterBossCopy = {
  fox: {
    name: 'Emberfox · Shakka',
    title: 'The lanternkeeper of the moonlit trail',
    code: 'EMBER',
    armor: 'Regalia integrity',
    shieldUp: 'Flames still burning',
    lines: {
      intro: 'The moon is up. Stay a while — the flames will light your way.',
      phase2: 'Interesting. Then brighter still.',
      phase3: 'The mask is on. From here, I carry the lanterns myself.',
      phase4: 'Every tail is lit. Watch where each one falls.',
      partDown: 'A sleeve is dusty… no matter. The flames still burn.',
      defeated: 'The fires are out. The rest of the path is yours.',
    },
  },
  knight: {
    name: 'Nova the Silver Knight',
    title: 'Keeper of the grey ridge',
    code: 'NOA',
    armor: 'Armour integrity',
    shieldUp: 'The oath stands',
    lines: {
      intro: 'Stop there. What lies behind this gate is mine to keep.',
      phase2: 'You have weight to you. Then I shall meet you properly.',
      phase3: 'Armour may break. An oath does not.',
      phase4: 'The wall still stands. One last push, then.',
      partDown: 'Still standing — so still not beaten.',
      defeated: 'My oath… is in your hands now.',
    },
  },
  hiyou: {
    name: 'Vow of Sakura · Hiyou',
    title: 'The vow that blooms through the fall',
    code: 'HIYOU',
    armor: 'Armour integrity',
    shieldUp: 'Shield up',
    lines: {
      intro: 'Another visitor to my garden of sakura. Come — let the petals light your way.',
      phase2: 'Interesting. Do keep going.',
      phase3: 'The shield is down. Look closely: this is my full strength.',
      phase4: 'When the next strike falls, the sky will bloom.',
      partDown: 'A plate… cracked. No matter.',
      defeated: 'The petals fall. This round is yours.',
    },
  },
  vesper: {
    name: 'Vesper the Stargazer',
    title: 'Keeper of the molten core',
    code: 'VESPER',
    armor: 'Star-gear integrity',
    shieldUp: 'Cauldron intact',
    lines: {
      intro: 'The star-furnace is boiling. Please sit — let me read the sky for you.',
      phase2: 'Interesting. But the star-tracks never bend for anyone.',
      phase3: 'The lid is off — mind you, the stardust is hot.',
      partDown: 'A piece has come away. No matter: it only shines another way.',
      phase4: 'Very well. Let me show you how heavy a whole sky is.',
      defeated: 'This reading… is yours. The night is long; we shall meet again.',
    },
  },
  flore: {
    name: 'Blossom Keeper · Su Tang',
    title: 'The gardenkeeper of the bloom court',
    code: 'FLORA',
    armor: 'Bloom-gear integrity',
    shieldUp: 'Still in bloom',
    lines: {
      intro: 'The garden is open. A guest from afar — would you care for a flower?',
      phase2: 'Interesting. Then let the garden bloom brighter still.',
      phase3: 'The heart of the garden is lit — from here, every flower turns toward you.',
      phase4: 'The whole garden has come into bloom.',
      partDown: 'A few petals have come away… no matter. The garden stands.',
      defeated: 'The petals fall. The garden goes with you now.',
    },
  },
  ikaros: {
    name: 'Ikaros, Queen of the Sky',
    title: 'The one who fell into the Starfall Field',
    code: 'ALPHA',
    armor: 'Wing integrity',
    shieldUp: 'Wings holding',
    lines: {
      intro: 'Descent complete. Type Alpha, Ikaros, landing here. …You, then — are you my opponent?',
      phase2: 'Analysis complete. Raising output.',
      phase3: 'Wings deployed. Here, this is the sky.',
      phase4: 'Sky Queen System, online.',
      partDown: 'Wing gear scuffed… logged. Flight is unaffected.',
      defeated: 'Battle over… my watermelon dropped. It is fine — still round.',
      skillUranus: 'Rain down — the Sky Queen System!',
      skillApollo: 'Target locked — Apollon!',
    },
  },
  nymph: {
    name: 'Nymph of the Signal Wings',
    title: 'The intruder on the Cloud Course',
    code: 'BETA',
    armor: 'Wing integrity',
    shieldUp: 'Signal live',
    lines: {
      intro: 'Another little bug. …Hmph. If you want past, you go through me first.',
      phase2: '…Not bad. Then I’ll take this seriously.',
      phase3: 'So the wings are gone. The song is not.',
      phase4: 'Can you hear it — the sound of wings growing back.',
      partDown: 'I-it’s nothing. The signal dropped, that’s all.',
      defeated: 'I lost… hmph, it’s not as if I wanted to help. One candy apple — half each?',
      skillSong: 'Time to sing — Paradise Song!',
    },
  },
  astraea: {
    name: 'Astraea of the Golden Wings',
    title: 'The pursuer from the Sky Gate',
    code: 'DELTA',
    armor: 'Gold-gear integrity',
    shieldUp: 'The barrier holds',
    lines: {
      intro: 'Found you! By order of Synapse… uh, what was the order again? Never mind — fight first!',
      phase2: 'Huh, a crack in the shield? No big deal — it still holds!',
      phase3: 'The shield— it broke! …It’s fine, it’s fine! I’ve still got my light slash!',
      phase4: 'Getting serious now — no holding back!',
      partDown: 'A plate came off… no matter. Still good to fight.',
      defeated: 'I’m hungry… the mission can wait! Food first — and the gate’s open, come back any time.',
      skillPlunge: 'Watch this — the Super-Vibrating Photon Sword!',
    },
  },
  chaos: {
    name: 'Chaos of the Jet Wings',
    title: 'The visitor risen from the Deep Black Sea',
    code: 'EPSILON',
    armor: 'Steel-wing integrity',
    shieldUp: 'The deep sea sleeps',
    lines: {
      intro: '…Found you. A new opponent, floated up from the deep black sea. …Play with me. Keep playing.',
      phase2: 'Evolve — more wings now. This time, stronger.',
      phase3: 'Not enough yet… a little more, and I can be a good child…',
      phase4: 'I understand now. No more taking — the rest, I will show you all of it.',
      partDown: 'A wing came off… it is fine. It grows back.',
      defeated: 'Thank you… so you can play together without getting stronger. Next time… you come find me.',
      skillMedusa: 'Watch this — Medusa!',
      skillChimera: 'Burn — Chimera!',
      skillPandora: 'Evolve — Pandora System!',
      skillInferno: 'Gather — and fall.',
    },
  },
  hiyori: {
    name: 'Hiyori of the Clock Winds',
    title: 'The dreamer come awake in the Clockwork Tower',
    code: 'ZETA',
    armor: 'Plume integrity',
    shieldUp: 'The pendulum holds',
    lines: {
      intro:
        '“The wind is up… and here you are. I am Hiyori. I will play this one with you, all the way — please, have a good match.”',
      phase2: 'The tower has counted one bell. …The wind is picking up.',
      phase3: 'Both devices are open now. …Please, do not hold back.',
      phase4: 'A little further — this time, I want to stand to the end.',
      partDown: 'A plume has slipped a little… it is all right. The wind is still here.',
      defeated:
        'The clock has stopped… so losing can feel this easy to sit with. Um… please play with me again next time.',
      skillGale: 'Rise — Demeter!',
      skillBolt: 'Ring the hour — Clockbolt!',
      skillTempest: 'Wind and bolt together — Tempest!',
      skillCube: 'This space stays closed.',
      skillRewind: 'Let me… dream the same dream, one more time.',
    },
  },
};

export const en: UiDict & { content: ContentOverrides } = {
  common: {
    back: 'Back',
    /** Joins a list of names inside a sentence. */
    listSep: ', ',
  },
  meta: {
    title: 'SHATTERVERSE 碎界',
    description: 'SHATTERVERSE — a roguelite brick-breaker built around absurd builds and maximum game feel.',
    htmlLang: 'en',
  },
  boot: {
    temporary: __XHS__ ? 'Saving unavailable. Progress lasts until you close this page.' : '',
    canvasLabel: 'Game view',
    noscript: 'SHATTERVERSE needs JavaScript to run.',
    fatalTitle: 'SHATTERVERSE',
    fatalCannotStart: 'Cannot start',
    fatalErrored: 'Something broke on start-up',
    fatalNoWebgl:
      'This browser or device does not support WebGL2. Please use an up-to-date Chrome, Edge or Firefox and make sure hardware acceleration is on.',
    fatalGeneric:
      'Please refresh the page and try again. If the problem persists, send the details below to the developer.',
  },
  rally: {
    bank: 'Catch gold to charge a trick',
    crossing: 'Follow both marks in order',
    orbit: 'Follow three marks, out and back',
    bonus: 'Finish for a trick · No shield loss',
    fork: 'Choose gold for a trick or blue for three returns',
    triple: 'Triple Return',
    title: 'Boss rings',
    rules:
      'Move the paddle under the bright brackets. Missing the first ring costs one shield. A later miss just ends the set. Each gold ring sends a ball back. Catch the whole set to charge a trick. When both colors land together, choose gold for a trick or blue for three return balls.',
    tip: 'Catch the bright ring with the paddle. When both colors land, choose either side.',
  },
  drive: {
    primaries: 'Primary drives',
    classic: 'Classic protocols',
    combos: 'Fusions',
    try: 'Try each drive with both of its upgrades active.',
    jet: 'Each spray clears up to one regular light. Catch glowing rings with the paddle.',
    starcore: {
      bigball: 'Main ball hits also charge a larger star that blocks one regular light',
      split: 'Launch two extra small stars',
    },
    crescent: {
      calibration: 'Perfect catches also send two arcs',
      shock: 'Each arc can trigger chain lightning once',
    },
    flarejet: { wide: 'Wider flame fan', fire: 'Flames inflict burn' },
    tidejet: { frost: 'Freeze bricks in the stream', shock: 'Trigger chain lightning at intervals' },
    coalesce: { multiball: 'Merge up to three main balls', explosive: 'Burst on separation' },
  },
  arcade: {
    title: 'Fusion Lab',
    intro: 'Collect both upgrades in a run to fuse them. Try all six presets here.',
    local: 'Star skills only work here. Times stay on this device, outside run records and rankings.',
    ready: 'Trick ready',
    aim: 'Center pierces · Sides fan · Swipe spins',
    move: 'Move, then catch in the center',
    charge:
      'Catch a main ball in the center, move the paddle and land another perfect catch. The next main ball triggers a trick.',
    how: 'Your first return is charged. Move between two perfect catches to recharge. A cluster counts once.',
    pierce: 'Piercing return',
    fan: 'Fan return',
    spin: 'Spin return',
    pierceTip: 'Center · Pierce',
    fanTip: 'Side · Five extra balls',
    spinTip: 'Swipe or hold an arrow key · Wall burst',
    fused: 'Fusion · {name}',
    slots: 'Star skills {n}/{max}',
    unlocks: '1★ Equip · 3★ Pair · 6★ Challenge',
    earn: 'Earn a star to unlock {name} in Fusion Lab',
    use: 'Equip {name} in Fusion Lab',
    recursion: 'Kaleidoscope',
    recursionDesc: 'First trick hit sends out a ring of balls.',
    supernova: 'Starburst',
    supernovaDesc: 'First trick hit sets off three blasts.',
    rebound: 'Full return',
    reboundDesc: 'Return every blocked light for 2.5s after a trick.',
    eventhorizon: 'Gravity ball',
    eventhorizonDesc: 'Trick balls collect shards and open a bursting black hole on hit.',
    perpetuum: 'Energy loop',
    perpetuumDesc: 'Main ball catches extend Overdrive by 0.5s, up to 3s.',
    pinpoint: 'Focus',
    pinpointDesc: 'Tricks mark a target for other rising balls.',
    network: 'Lightning net',
    networkDesc: 'Lightning links flying balls and hits bricks between them.',
    twins: 'Twin stars',
    twinsDesc: 'Two spheres orbit a main ball and sweep nearby bricks.',
    crystal: 'Crystal prism',
    crystalDesc: 'Lasers hitting a frozen brick refract into up to four beams.',
    delay: 'Delayed burst',
    delayDesc: 'Store up to 18 normal blasts during Time Stop. They burst together on resume.',
    fireworks: 'Fireworks',
    fireworksDesc: 'Expiring split balls set off blasts.',
    collapse: 'Star collapse',
    collapseDesc: 'Black holes trigger an extra wide blast as they close.',
    master: 'Trick trio',
    masterDesc: 'Use Pierce, Fan and Spin in one stage and clear it.',
    six: 'Unlock with 6 stars',
    target: 'Clear {name}',
    results: '{n} tricks · {k}/3 styles',
    play: 'Play',
    retry: 'Retry',
    won: 'Cleared',
    lost: 'Try again',
  },
  research: {
    today: 'Today’s trial',
    tomorrow: 'Tomorrow',
    ring: 'Clear featured trials on {n}/{total} days for a halo',
    lit: 'Halo earned · {n} days',
    gained: 'Progress +{n}',
    keep: 'Finish a run with {name} for permanent access.',
    title: 'Build Lab',
    track: 'Track build',
    untrack: 'Stop tracking',
    tracking: 'Tracking',
    library: 'Build record',
    peaks: 'Each card shows its best level at the end of a run. Meet all requirements in one run.',
    hint: 'Tracking highlights needed upgrades during drafts.',
    next: 'Next · {name} Lv{n}',
    ready: 'Build complete',
    unlocked: 'Trial available',
    unlock: 'Finish a run with {name} to open this trial.',
    trial: 'Build trial',
    start: 'Start trial',
    again: 'Retry trial',
    choose: 'Choose protocol',
    rule: 'Clear {name} with the preset build. Meet the bonus goal to earn a star.',
    local: 'Trial progress stays on this device and is separate from records and rankings.',
    best: 'Best {time}s',
    newBest: 'New best',
    won: 'Trial cleared',
    failed: 'Trial incomplete',
    star: 'Star earned',
    clearCount: 'Cleared {n}/{total}',
    swarm: 'Best wave {n}',
    recursion: 'Balls incl. splits',
    supernova: 'Time limit (s)',
    rebound: 'Parries',
    eventhorizon: 'Peak combo',
    perpetuum: 'Overdrives',
    pinpoint: 'Perfect catches',
  },
  menu: {
    tagline: 'The roguelite breakout that gets more absurd the longer you play',
    daily: 'Daily Run',
    dailyBest: 'Best today: {score}',

    play: 'Play',
    campaign: 'Campaign',
    endless: 'Endless',
    swarm: 'Swarm',
    tutorial: 'How to play',
    codex: 'Codex',
    collection: 'Gallery',
    history: 'Records',
    cloud: __XHS__ ? 'Xiaohongshu rankings' : 'Cloud board',
    club: 'Game club',
    settings: 'Settings',
    help: __XHS__ ? 'Drag to steer · Tap the prompt for Overdrive · Tap top right to pause' : 'Move the mouse to steer · <kbd>Space</kbd>/click for Overdrive · <kbd>P</kbd> to pause',
    recordsEmpty: 'No records yet. Your first run starts here.',
    recordCampaignDepth: 'Campaign best: sector {n}',
    recordBossNote: ' (bosses down ×{n})',
    recordEndlessDepth: 'Endless best: level {n}',
    recordBestScore: 'Best score {n}',
    recordFrenzy: 'Frenzy best wave {n}',
    recordWins: '{n} campaigns cleared',
    recordRuns: '{n} runs played',
    season: 'Season {tag} · {d}d left',
    seasonSettled: 'Last season #{rank} · ✦{n}',
    seasonSettledPlain: 'Last season played · ✦{n}',
  },
  hud: {
    shield: 'Shield',
    build: 'Build',
    buildEmpty: 'Clear a level, draft one of three.',
    keySpace: 'Space',
    odReady: 'Overdrive ready · click',

    keyCompanion: 'E',
    companionReady: 'Companion ready · E or tap the badge',
    companionSelf: 'Half effect against herself',
    phase: 'PHASE {n}',
    enraged: 'ENRAGED',
    statDamage: 'Total damage',
    statBalls: 'Balls',
    statComboBonus: 'Combo bonus',
    statCrit: 'Crit chance',
    statAttack: 'Attack',
    statCritMult: 'Crit damage',
    statLuck: 'Luck',
    statCrystal: 'Crystal bonus',
    statsToggle: 'Stats',
    buffs: 'Power-ups',
    pauseAria: 'Pause',
    wave: 'Wave {n}/{total}',
    waveShort: 'Wave {n}',
    xp: 'XP {pct}%',
  },
  // The shield-loss log and its wording: source labels, coping tips and the colour legend
  // (`ui/causeText.ts` assembles, the HUD and the results screen show).
  log: {
    title: 'Shield log',
    taken: '{n} hits',
    // `debug` never reaches visible copy; it names the test hook's placeholder only.
    kinds: { bullet: 'Barrage', beam: 'Beam', strike: 'Ground strike', breach: 'Sank', debug: 'Debug' },
    bossTurret: 'Turret',
    breachLabel: 'A brick sank past the line',
    from: '{boss} · {move}',
    // Move names: the pattern registry's keys, in the words the codex and rules pages use.
    moves: {
      bank: 'Bank Shot',
      crossing: 'Cross Lights',
      orbit: 'Star Orbit',
      fork: 'Split Path',
      aimed: 'Aimed volley',
      volley: 'Volley',
      orb: 'Heavy orb',
      rain: 'Rain',
      ring: 'Ring',
      sweep: 'Curtain',
      lanterns: 'Hanging lights',
      fan: 'Fan',
      arc: 'Arc',
      spiral: 'Spiral',
      bloom: 'Bloom',
      laser: 'Beam lane',
      stream: 'Stream',
      song: 'Ground strike',
      plunge: 'Great blade',
      arrow: 'Light arrow',
      jam: 'Jamming',
      steal: 'Theft',
      lance: 'Wing-thrust lane',
      inferno: 'Gathered fireball',
      gale: 'Gale',
      bolt: 'Clockbolt',
      tempest: 'Tempest',
    },
    // A cried skill shows its own name, as the codex spells it.
    skills: {
      skillUranus: 'Uranus System',
      skillApollo: 'Apollo',
      skillSong: 'Paradise Song',
      skillPlunge: 'Photon Sword',
      skillMedusa: 'Medusa',
      skillChimera: 'Chimera',
      skillPandora: 'Pandora System',
      skillInferno: 'Gathered fireball',
      skillGale: 'Gale',
      skillBolt: 'Clockbolt',
      skillTempest: 'Tempest',
      skillCube: 'Clockwork cube',
      skillRewind: 'Rewind',
    },
    dealt: { ball: 'Ball hits', trigger: 'Procs', dot: 'Damage over time', area: 'Zones' },
    // Each channel's first coping tip, shown once per run.
    tips: {
      bullet:
        'Shots cost shield only when they slip past. Block them with the paddle, or clear them with balls and lasers.',
      beam: 'Hold any one lit lane before the first strike and the whole volley is met; hold none, and the first lane to fall costs a shield.',
      strike:
        'Her lit ground strikes again and again: hold the light with the paddle to catch every blow; stand away and every blow costs.',
      breach: 'Bricks below the red warning line cost shield. Clear the lowest row first.',
    },
    legendTitle: 'Colour guide',
    legendDealt: 'Damage dealt',
    legendTaken: 'Damage taken',
    legend: {
      ball: 'Direct ball hits',
      proc: 'Procs · blasts, lightning, lasers, shards',
      zone: 'Zones · black holes, fire pools',
      dot: 'Corrosion (green) / burn (ember)',
      crit: 'Critical hits',
      execute: 'Executes',
      bullet: 'A shot past the paddle',
      beamTaken: 'A beam strike',
      strikeTaken: 'Struck in a lit zone',
      breach: 'A brick past the line',
    },
  },
  // A character boss, each by the name her fight knows her by (`game/character.ts`).
  characterBoss: characterBossCopy,
  // What each companion throws on the player's side (`game/companions.ts`), by boss id. She
  // herself keeps the name her fight knows her by (`characterBoss.<id>.name`).
  companion: {
    fox: {
      skills: {
        lanterns: {
          name: 'Hanging Lanterns',
          desc: 'Hangs six azure lantern flames in an arc over the paddle for a beat before dashing one by one towards the lowest bricks or parts, dealing 230% attack power each and clearing enemy shots they hit.',
        },
      },
    },
    vesper: {
      skills: {
        fan: {
          name: 'Star Lamps',
          desc: 'Eight star lamps fan up from over the paddle, dealing 170% attack power each and clearing enemy shots in their path.',
        },
      },
    },
    hiyou: {
      skills: {
        burst: {
          name: 'Petal Burst',
          desc: "A core light climbs the paddle's column and bursts where it lands into eight petals, dealing 130% attack power per hit while clearing enemy shots in reach.",
        },
      },
    },
    knight: {
      skills: {
        beam: {
          name: 'Oath Ribbon',
          desc: 'For 2.5 seconds a narrow ribbon of light follows the paddle, striking the lowest target in its lane every 0.5 seconds for 300% attack power and clearing shots it crosses.',
        },
      },
    },
    flore: {
      skills: {
        bloom: {
          name: 'Bloom',
          desc: 'Five marks are laid across the densest parts of the field and bloom one after another, dealing 100% attack power per strike (up to 10 hits) and clearing enemy shots within.',
        },
      },
    },
    ikaros: {
      skills: {
        arrow: {
          name: 'Apollon',
          desc: 'One giant violet arrow from over the paddle, bursting where enemy shots crowd: every shot in reach is swept away, the mark and its neighbour are struck for 350% attack power each, and the rest of the burst wears 175% splash.',
        },
        aegis: {
          name: 'Aegis',
          desc: 'Unfolds the Aegis, a strip of joined panels, across the whole line at the paddle for 8 seconds: enemy shots falling on it are cleared on the spot, and every other blow is taken by a panel instead of the shield. Each block spends one panel, up to six. 8 with Momentum, 9 when thrown by hand with it. By hand it may be unfolded at any time; on auto she unfolds it at once when a shot is on its way down.',
        },
      },
    },
    nymph: {
      skills: {
        song: {
          name: 'Paradise Song',
          desc: 'Pours a green cone of light from over the paddle to a patch on the field, sweeping away enemy shots inside it and striking targets within on the beat for 125% attack power up to 8 times.',
        },
        hack: {
          name: 'Hack Field',
          desc: 'Opens a hack field across the middle of the field for 8 seconds: every enemy shot that comes under it is rewritten into a return light, which turns back to the lowest target in its own column for 120% attack power and sweeps the enemy shots it passes. Up to 6 shots; 8 with Momentum, 9 when thrown by hand with it. By hand it may be thrown at any time; on auto it opens at once when a shot is on its way down.',
        },
      },
    },
    astraea: {
      skills: {
        plunge: {
          name: 'Super-Vibrating Photon Sword',
          desc: 'Raises a broad blue-white photon beam straight through bricks and the boss, clearing enemy shots in its lane and striking targets along it on the beat for 150% attack power up to 8 times.',
        },
      },
    },
    chaos: {
      skills: {
        inferno: {
          name: 'Gathered Fireball',
          desc: 'A black-violet fireball gathers over the paddle, hangs for a beat, then races to the densest part of the field and bursts: every enemy shot in reach is swept away, the mark and its neighbour are struck for 300% attack power each, and the rest of the burst wears 120% splash.',
        },
        chimera: {
          name: 'Chimera',
          desc: 'Throws a chimera fireball to where the falling shots crowd thickest; it hangs for a beat, then blooms into burning embers: for 2.6 seconds the embers keep sweeping the enemy shots about them, and the lowest target in reach takes a strike every beat, 120% attack power each, up to 4 times. 5 times with Momentum, 6 when thrown by hand with it.',
        },
      },
    },
    hiyori: {
      skills: {
        rewind: {
          name: 'Rewind',
          desc: 'Turns the clock back: the shield returns to what it stood six seconds ago, giving back up to 2 points (a longer reach and up to 3 with Momentum). With nothing lost in that time she holds her cast, and turns the clock only once the shield has taken a hit.',
        },
        ward: {
          name: 'Clockwork Cube',
          desc: 'Raises a wall of six faces across the whole line at the paddle for 8 seconds: enemy shots falling on it are cleared on the spot, and every other blow is taken by a face instead of the shield. Each block spends one face, and the wall folds when the faces are spent or its time is up. 8 faces with Momentum, 9 when thrown by hand with it. By hand it may be thrown at any time; on auto she raises it at once when a shot is on its way down.',
        },
        bolt: {
          name: 'Clockbolt',
          desc: 'Lightning falls on the three lanes where the most of the field stands: each lane is told of for 0.45 seconds, then struck twice, the highest target in it taking 160% attack power a bolt, and the enemy shots falling above the strike cleared. 8 bolts with Momentum, 9 when thrown by hand with it.',
        },
      },
    },
    skillTip: 'Tap to switch the skill she is carried with',
    boost: 'Momentum',
    boostNote:
      'By hand: +50% within 2 seconds of a perfect catch, block or parry. On auto: +25% after a perfect catch or parry only.',
  },
  starter: {
    modeCampaign: 'Campaign',
    modeEndless: 'Endless',
    modeSwarm: 'Swarm',
    title: 'Pick a starting protocol',

    partyTitle: 'Companions',
    sub: 'The protocol is where your build begins. Every three-way draft after that is yours to call.',
    campaignEyebrow: 'CAMPAIGN · 55 SECTORS · 11 BOSSES',
    endlessEyebrow: 'ENDLESS · NO FINAL SECTOR',
    swarmEyebrow: 'SWARM · WAVES NEVER STOP · DAMAGE TRADES FOR PROTOCOLS',
    crystals: '+{n} crystals',
    diffRowLabel: 'Difficulty',
    optionsRowLabel: 'Run options',
    speedNormal: 'Standard',
    speedDouble: 'Double Speed',
    speedTriple: 'Triple Speed',
    speedHint:
      'The clock for endless and swarm runs; tap to cycle standard, double and triple pace: everything on the field scales, score and rewards unchanged',
    autoOd: 'Auto Overdrive',
    autoOdOn: 'On',
    autoOdOff: 'Off',
    autoOdHint:
      'A full overdrive meter fires itself the moment it fills — no Space, no tap; off, and the burst is yours to time',
    frenzy: 'Frenzy',
    frenzyOn: 'On',
    frenzyOff: 'Off',
    frenzyHint:
      'A variant of Swarm: walls pour in faster and denser and can be broken as they land, and higher-rarity protocols show up earlier. Ranks apart from the Swarm ladder',
    frenzyEyebrow: 'SWARM · FRENZY · WALLS POUR FAST · BREAK AS THEY LAND',
    sort: {
      label: 'SORT',
      default: 'Default',
      frequent: 'Frequent',
      name: 'Name',
    },
  },
  draft: {
    title: 'Pick one upgrade',
    eyebrow: 'SECTOR {code} CLEAR',
    swarmEyebrow: 'SWARM · WAVE {n}',
    frenzyEyebrow: 'FRENZY · WAVE {n}',
    amplifiers: 'Amplifiers',
    amplifierHint: 'Choosing an amplifier uses this pick.',
    reroll: 'Reroll',
    skip: 'Skip',
    newUpgrade: 'NEW',
    maxed: 'MAX',
    // A wave sector's clear bonus, shown on each of the drafts it granted.
    rewardEyebrow: 'SECTOR {code} CLEAR · REWARD {n}/{total}',
    rewardTitle: 'Sector clear bonus',
    rewardCrystals: 'Crystals +{n}',
    rewardShield: 'Shield +{n}',
    rewardPicks: 'Picks ×{n}',
    // The build strip under the cards: every owned upgrade, each one a discard away.
    build: 'Current build',
    buildHint: 'Click an icon to discard it',
    buildToggle: 'Discard',
    discardAsk: 'Remove "{name}"? It is gone for the rest of this run.',
    discardAskLower: 'Discard "{name}" Lv{lv}? It drops to Lv{next}.',
    discardAskDeps: '"{deps}" needs it and leaves this draft too.',
    discardConfirm: 'Discard',
    discardCancel: 'Cancel',
    discardLocked: 'Discard "{deps}" first: it needs "{name}".',
    discardBack: 'Got it',
    // The ban corner over an offered card: pay crystals and it never deals again this run.
    pin: __TOY__ ? '' : 'Pin',
    ban: 'Ban',
    banHint: 'Will not be offered again this run',
    banConfirm: 'Confirm ban',
    banCancel: 'Cancel',
  },
  pause: {
    supplyLevel: 'Level {n}',
    supplyResume: 'On resume',
    supplyDone: 'Exchanged',
    guide: 'Play guide',
    supplyHint: 'Shield restores now. Other effects start at launch. Your pick stays available.',
    supplyShort: 'Need {n} more',
    supplyLeft: '{n} left after exchange',
    supplyFull: 'Shield full',
    exchange: 'Exchange',
    levels: 'Once per 2 levels',
    waves: 'Once per 5 waves',
    waitLevels: 'Ready in {n} levels',
    waitWaves: 'Ready in {n} waves',
    repair: 'Shield +1',
    boost: 'Damage +25% · 6s',
    stop: 'Time stop · 2s',
    pulse: 'Clear bricks · no drops',
    weaken: 'Exposed parts −12% current HP',
    launch: 'Launch to unlock',
    title: 'Paused',
    resume: 'Resume',
    settings: 'Settings',
    abandon: 'Abandon run',
  },
  // The resume ask when the game comes back after an accidental close.
  resume: {
    title: 'Continue your run',
    body: 'Your last run stopped at level {n} and never finished. Pick it back up?',
    continue: 'Continue',
    discard: 'Discard run',
  },
  over: {
    titleWon: 'The rift has been shattered',
    titleLost: 'Shield breached',
    subWon: 'Ten bosses, fifty sectors, one completely absurd build.',
    diffSuffix: '{name} · ',
    speedSuffix: 'Double Speed · ',
    speedTripleSuffix: 'Triple Speed · ',
    frenzySuffix: 'Frenzy · ',
    campaignMode: 'Campaign',
    endlessMode: 'Endless',
    swarmMode: 'Swarm',
    stopAt: 'stopped at {code}{name}',
    tileScore: 'Final score',
    tileLevel: 'Sector reached',
    tileDamage: 'Total damage',
    tileCombo: 'Best combo',
    tileBricks: 'Bricks shattered',
    tileTime: 'Time survived',
    endlessLevel: 'Level {n}',
    newRecord: 'New record',
    rankNote: '#{rank} of {total} runs',
    timelineTip: '{level} {name} · {time}s · hits taken {n}',
    causeTitle: 'How it ended',
    causeLast: 'Final hit',
    causeTimeline: 'Last 10 seconds',
    causeTaken: 'Damage taken',
    causeDealt: 'Damage dealt',
    causeTip: 'Next time: {tip}',
    causeClean: 'Shield untouched',
    copyDiag: __XHS__ ? 'View diagnostics' : 'Copy diagnostics',
    diagCopied: 'Diagnostics copied ✓',
    diagManual: __XHS__ ? 'Select the text below. Tap outside the box to close.' : 'Copy failed — select the text below and copy it by hand',
    quotes: [
      'The shield broke. The board remains. Catch the next one from a firm stance.',
      'Some light you catch, some you step around — tell the colours apart and pick your spot.',
      'Only the shield broke; your build is intact. Catch the next one all the same.',
      'Every missed ball was counted — now you know which line to guard.',
      'A brick past the warning line cuts the shield — clear the lowest row first.',
      'One more run. This run is saved in the record.',
      'Only one ball missed. Check the cause of the loss and run it again.',
      'See whose move it was — next time, stand out of its reach.',
      'The deeper it gets, the more you catch one at a time — this run was practice.',
      'Read the log once more — every attack announces itself first.',
      'Slower, steadier. Catch the lowest bricks first.',
      'Every run goes into the record.',
    ],
    retry: 'Run it back',
    saveShot: 'Save score card',
    shotSaved: 'Save requested ✓',
    shotFailed: 'Render failed',
    viewHistory: 'Records',
    cloudBoard: __XHS__ ? 'Xiaohongshu rankings' : 'Cloud board',
    backToMenu: 'Main menu',
  },
  history: {
    title: 'Records',
    summary: '{runs} local runs · {wins} campaigns cleared · {bricks} bricks shattered in total',
    tabCampaign: 'Campaign',
    tabEndless: 'Endless',
    tabSwarm: 'Swarm',
    tabFrenzy: 'Frenzy',
    emptyCampaign: 'No campaign runs yet. Your first one starts at the main menu.',
    emptyEndless: 'No endless runs yet.',
    emptySwarm: 'No swarm runs yet.',
    emptyFrenzy: 'No frenzy runs yet.',
    whereWon: 'cleared {code} {name}',
    whereLost: 'stopped at {code} {name}',
    whereEndless: 'Level {level}',
    whereSwarm: 'Swarm, wave {level}',
    whereFrenzy: 'Frenzy Swarm, wave {level}',
    chipLatest: 'NEW',
    metaRow: '{where} · combo {combo} · damage {damage} · {time} · {date}',
    stats: 'combo {combo} · damage {damage} · {time} · {date}',
  },
  cloud: {
    xhsAnonymous: __XHS__ ? 'Unnamed player' : '',
    xhsUnavailable: __XHS__ ? 'Rankings unavailable. Local records are still available.' : '',
    xhsReadFailed: __XHS__ ? 'Could not load the board. Try again later.' : '',
    xhsRankFailed: __XHS__ ? 'Rank unavailable' : '',
    xhsOverLimit: __XHS__ ? 'Your rank · 500+' : '',
    xhsNoScore: __XHS__ ? 'No score this period' : '',
    xhsNotPlaying: __XHS__ ? 'Not participating yet' : '',
    xhsFailed: __XHS__ ? 'Score upload failed.' : '',
    xhsPending: __XHS__ ? 'Score pending confirmation.' : '',
    xhsPartial: __XHS__ ? 'Some boards updated.' : '',
    title: __XHS__ ? 'Xiaohongshu rankings' : 'Cloud board',
    sub: __XHS__ ? 'Scored runs upload automatically. Top 100 with nicknames from Xiaohongshu.' : 'Scores upload automatically. The all-time board mixes every difficulty; per-difficulty and per-mode boards appear once created in the service console.',
    nicknameLabel: 'Nickname',
    nicknamePlaceholder: '3–16 letters, digits or underscores',
    saveName: 'Save name',
    noteRule: 'Cloud nicknames take {min}–{max} letters, digits or underscores.',
    noteOk: '"{name}" works.',
    toyEyebrow: __XHS__ || __WECHAT__ ? '' : 'CLOUD · BILIBILI TOY',
    toySub: __XHS__ || __WECHAT__ ? '' :
      'Scores upload to the Bilibili Toy boards automatically: all-time / weekly / daily, plus the endless, campaign and abyss boards.',
    toyNote: __XHS__ || __WECHAT__ ? '' : 'The cloud board shows your Bilibili nickname — nothing to set up.',
    toyNoteNamed: __XHS__ || __WECHAT__ ? '' : 'The cloud board shows your Bilibili nickname: {name}',
    askEyebrow: 'CLOUD · NICKNAME',
    askTitle: 'Choose a leaderboard name',
    askSub:
      'Your runs upload to the online leaderboard. Pick a nickname so your scores are recorded under it.',
    askSkip: 'Maybe later',
    askSaved: 'Saved — scores will be recorded as "{name}".',
    noNickname:
      'No nickname yet. Without one the board shows a server-assigned Player_ number. {min}–{max} letters, digits or underscores only.',
    pendingNickname: '"{name}" will appear on the cloud board once your first score is uploaded.',
    currentNickname: 'Current nickname: {name}',
    saving: 'Saving…',
    loading: 'Loading…',
    offline:
      'The cloud board is unreachable. Scores and nicknames stay on this device; try again from here once the network is back.',
    emptyBoard: 'No scores on this board yet. Play one run and the first entry is yours.',
    you: 'You',
    streak: 'Best combo {n}',
    totalEntries: '{n} entries',
    myRank: 'You rank #{rank}',
    seasonRewards:
      'Settled monthly: Overall ✦{overallTop}/{overallHigh} · Endless ✦{endlessTop}/{endlessHigh} · Abyss ✦{abyssTop}/{abyssHigh} · Campaign ✦{campaignTop}/{campaignHigh} · Swarm ✦{swarmTop}/{swarmHigh} (top 10/top 100) · playing pays ✦{play}',
    myRankOf: 'You rank #{rank} / {total}',
  },
  codex: {
    title: 'Codex',
    tabUpgrades: 'Upgrades',
    tabReactions: 'Reactions',
    tabBuffs: 'Power-ups',
    tabBosses: 'Bosses',
    tabRules: 'Basics',
    progressUpgrades:
      'Encountered {n} of {total} upgrades. Upgrades from the same school show up together more often.',
    progressReactions:
      'Unlocks automatically once your build owns both elements. Reactions fire on a fixed rhythm — not every single hit.',
    progressBuffs:
      'Bricks drop capsules now and then; a capsule falls straight down and must be caught on the paddle (a magnet pulls it in). Its power-up lasts a few seconds — for the current level only.',
    buffTimed: '{n}s',
    buffInstant: 'Instant',
    progressBosses: 'Stand under a landing mark and most shots meet your paddle.',
    progressRules: 'Thirty seconds to learn, a lifetime to escalate.',
    tabRelics: 'Echoes',
    progressRelics: '{n}/{total} echoes recovered.',
    relicLocked: 'Not yet recovered. Play a few runs — it will slip in quietly at settlement.',
    relicLine: {
      shatter: 'The Shattering',
      keepers: 'Keepers of the Shards',
      regions: 'Four Regions',
      ferry: 'The Lamplighter',
      wings: 'Fallen Wings',
      notes: 'Notes of Light',
    },
    relic: {
      sh1: 'The First Crack｜The first crack appeared in a sky no one was watching. No great sound — the world simply split, quietly, like an old porcelain bowl.',
      sh2: 'The Held Breath｜On the night the crack spread, every light in the world dimmed at once. Later generations named that one moment the Held Breath.',
      sh3: 'The Suspended Bricks｜The broken pieces never landed. They hang where they came loose — the silent bricks of today’s arena. Shatter one, and its dust of light drifts back into place.',
      'kp-vesper':
        'Keeper of the Lanterns｜The star-lantern keeper. Her lanterns light no road; they shine only on the suspended shards — where, the story goes, an old world’s dusk still sleeps.',
      'kp-knight':
        'The Silver Oath｜The silver watcher keeps the grey stone city. His oath is one line long: while the stone city stands, the watch goes on.',
      'kp-fox':
        'Ember on the Old Steps｜The ember fox guards a nameless flight of steps. Her flames do not light the way — they keep time for a promise: before the last lamp fades, someone will come to take the shift.',
      'kp-astraea':
        'The Hardest Card｜The pink-haired guardian holds the hardest punch in the shard-world, and keeps the softest heart for the people beside her. Not one thing she means to protect gets left behind.',
      'kp-nymph':
        'The Contrary Current｜Her mouth sends everyone away; her fingertips keep reconnecting the line, one more time, every time. She learned it at last: caring about someone needs no program’s permission.',
      'kp-ikaros':
        'The Wing She Meant to Be｜She once knew only obedience. Then she learned one thing better — carrying the one she means to protect wherever they wish to go. That, it is said, is what wings are for.',
      'rg-sakura':
        'The Endless Bloom｜On the sakura highlands, blossom season never ends. Open the folding fan, it is said, and fallen petals will cover the cracks for one more season.',
      'rg-sea':
        'The Ebbing Lantern｜In the deep-sea ruins the tide lanterns still burn. Each time one flares, the water retreats another inch toward the old world.',
      'rg-forest':
        'The Carrying Roots｜No wind moves the verdant forest, yet its shadows never stop swaying. The keepers say it is the roots below, carrying the shards down into the deep.',
      'rg-rust':
        'The Dustless Gear｜The rust highland is the quietest of all. Its windmills have turned beyond counting, yet no dust settles on the gears — someone, somewhere, tends this plain.',
      lm1: 'The Narrow Board｜After the shattering, the story goes, someone built a narrow board and chased a single light. Not to cross any sea — only to carry the dust of light home, one catch at a time.',
      lm2: 'The Worn Marks｜The lamplighter never speaks. The marks on the board run layer upon layer — one light, then another, each the place where it landed.',
      lm3: 'The Lamp Is Lit｜What happens when enough dust of light is gathered? The lamplighter does not know, and does not ask. The road is long, the lamp is lit — that is enough to keep walking.',
      w1: 'The Machine That Cried｜When the world broke, the finest wings fell too. She knew nothing of pain — yet at the sight of where her companion had fallen, she stopped for the first time. No program contained that.',
      w2: 'The Unwritable Program｜A wish is a strange program: no one can write it, yet it carries people farther than any engine. The ones who stayed say it never once broke down.',
      w3: 'A Sky of Her Own｜The day the chains came off, no one pointed a direction. She wheeled three times among the shards, then flew down toward the sky she had chosen.',
      n1: 'One More Light｜Coming up empty a hundred times is fine. Light does not laugh at anyone; it simply comes back once more. Stand ready, and catch it.',
      n2: 'The First One｜Nobody is born on a thousand-streak. Every thousand began somewhere — with one wobbly light, caught.',
      n3: 'Lamps Rest at Night｜Stopping is nothing to be ashamed of. Even a lamp rests through the night, and lights up again come morning.',
      n4: 'Your Own Marks｜Someone else’s score is someone else’s road. The marks on your board are yours — one light at a time, each one you caught.',
    },
    bossGroupCharacter: 'Character bosses · campaign',
    bossGroupLattice: 'Lattice bosses',
    bossLevel: 'Level {n}',
    bossEndless: 'Endless, from level {n}',
    maxLevel: 'Max Lv {n}',
    unique: 'Unique',
    undiscovered: 'Not yet seen',
    requiresAny: 'Requires one of {list}',
    requires: 'Requires {list}',
    maxedDesc: 'At max: {desc}',
    nextLevel: 'Next level: {desc}',
    notOwned: 'Not owned',
    ruleTarget: 'The goal',
    ruleTargetBody:
      'Clear every level of bricks. The brick wall keeps sinking, and bricks that sink past the <b>red warning line</b> shatter and cost one shield; at zero shields the run ends.',
    ruleCatch: 'Catching and aiming',
    ruleCatchBody:
      'A ball that reaches the bottom is <b>never lost</b> — it relaunches from the paddle shortly after. Where the paddle catches it steers the return angle: the edges send it wide, the center sends it straight up. A dead-center catch is a <b>perfect catch</b> and charges the most.',
    ruleBullets: 'Barrages',
    ruleBulletsBody:
      'Turrets and bosses fire barrages at the paddle. <b>Intercept them with the paddle</b>; only the ones that slip past the bottom cost shield. Balls and lasers can destroy barrages too.',
    ruleOverdrive: 'Overdrive',
    ruleOverdriveBody:
      'Hits and catches charge the paddle. When full, press <b>Space</b> or click for seconds of boosted damage and speed.',
    ruleBuild: 'Builds',
    ruleBuildBody:
      'Each cleared level offers a three-way draft — {n} upgrades across 5 rarities. Upgrades from the same school appear together more often; legendaries and mythics presuppose their school. Owning two elements unlocks <b>elemental reactions</b>.',
    ruleBuffs: 'Power-ups',
    ruleBuffsBody:
      'Shattering bricks drops <b>capsules</b> from time to time — ball splits, giant balls, a longer paddle, time stop… A capsule falls straight down from where it dropped: catch it on the paddle or it is gone for good; a <b>magnet</b> pulls it in. A caught power-up lasts a few seconds, with the time left shown on screen. Power-ups last for the current level only; the <b>Resonance</b> school makes them come sooner and last longer.',
    bossDesc: {
      warden:
        'The first lesson in barrages: curtains drop a column at a time with gaps to stand in, turrets keep up their plinking, and a ring of shots bursts out all round on its last stretch. It has no parts to tear off — the whole fight is rhythm. Follow the landing marks: stand under a gap and every shot is met.',
      fox: 'One whole drawing that changes three times through the fight — standing, leaning, masked. Every shot of hers is a wandering flame: rows that sway, a sheaf that closes as it drifts, hung lanterns that wait out a beat and dash down one after another. The shots bend, and the landing marks have the bend priced in; her tails are small and brittle — take them and she goes quiet for most of the fight.',
      vesper:
        'Lamp rows and slow heavy orbs alternate, her star-curtain presses down a column at a time from her second phase, rings of stars open all round, and on her last stretch the lamp pours out eight at once. An orb that is blocked never bursts, and taking the lamp first silences her rows. Her skirt takes the most blows and her head the fewest — aiming pays.',
      hiyou:
        'Her fan opens into a closing cross, lights hang then dash, and her last stretch winds a three-armed spiral in with guiding lights and a curtain all round. Her core wears a shield that only falls for good in her third phase — tear parts off early, and the more that goes, the quieter she gets.',
      solar:
        'The overloaded furnace that never rests: rings of sparks let go all round from its second phase, deeper in with arcs that curl back into a cross. Its sparks rebound once off a wall and break on the next, and the one thrown straight up comes back off the ceiling — never stand directly below for long. The furnace body is thick; grind it with steady output.',
      sovereign:
        'The throne at the bottom is the final exam: curtains with two gaps, a slow three-armed spiral, lights that hang then dash, and a pair that steer towards you, all at once. Every landing is marked — read the marks faster than you react. The throne is armoured in layers; grind it down with steady output.',
      moon: 'Met deep in the endless mode: rows of hung lantern-flames dash down one after another, and the curtain presses through its gaps. The same school as the tenth level’s fox at a denser pace — everything that worked there works here, only faster.',
      knight:
        'The Silver Knight behind her lowered visor: nine pictures worn through in order — the weaker she stands, the deeper the tone. Her signature is the light stream, a chain that re-aims with every wave: standing still is how you catch it. The weight hangs, then drops; a cross of beams curls back in; her last stand is nine aimed beams, one chasing chain. Her skirt takes the most blows and her visor the fewest — aiming pays.',
      bastion:
        'The watcher of the grey ridge: curtains drop a column at a time with gaps to stand in, the turrets keep up their plinking, and deeper in a stream that re-aims with every shot. Follow the landing marks and stand under a gap; the walls are layered — grind it down.',
      isles: __TOY__
        ? ''
        : 'The three pillars of the Stardust Isles: open gaps run between them, and splash reach cannot cross a gap — take them one pillar at a time. The chain still crosses, at one extra jump a crossing. A gap stops a ball flying straight, so follow the landing marks; now and then stardust fills the gaps and the pillars stand joined for a moment, and that is when the splash builds work best.',
      flore:
        'One whole drawing that steps through five expressions — awake, serene, crying out, wincing, dizzy. Her signature is the bloom: marks of light low over the field, each bursting into a small shower of petals — step off a mark and it cannot touch you. The hung bud bursts into its scatter mid-air, and her petal fans sway home as they close; from her third phase a three-armed spiral and the foretold lanes of light, and her last stand re-aims a chain of nine. Her skirt takes the most blows and her head the fewest — aiming pays.',
      ikaros:
        'One whole drawing that steps through six states — still, braced, at full span, wings broken, wings guttering, wings furled. Her signature is Artemis, the scatter volley: light-feathers that fly straight once thrown, fanned about where the paddle stands, so holding the seam catches them all. Herakles is the heavy pod: it hangs a beat, drops, and bursts into a swarm of bolts that steer after the paddle. The foretold lanes of light — hold a lane and it is blocked; standing clear of the lanes, it costs a shield. From her third phase a ring, the pod fans and a three-armed spiral join in; her last stand looses three rings at once, then a chain that re-aims with every feather. Her legs take the most blows and her head the fewest — aiming pays.',
      nymph:
        'One whole drawing that steps through six states — arms crossed, the intrusion, the song, wings lost, one grown back, the truce. She casts a field of interference: told of first, then standing as a dome of light — balls that fly through it come out with their course rewritten, spun and dragged down, so route around it. Her signature is Paradise Song: a green light, white at its core, poured from her mouth onto a patch of ground where the paddle stands, where it stays and strikes again and again. It is met like any attack — a paddle holding the light catches every beat and loses nothing, while a beat that lands where no paddle stands costs a shield. A ball that flies into the light is swallowed for a beat before it is back off the paddle. Aphrodite is the foretold lanes of light — hold a lane and it is blocked; standing clear of the lanes, it costs a shield. Everything of hers weaves on its course (the landing marks have the curve reckoned), and her drone terminals hang a breath before dashing down one after another. Her last stand lights six marks at once, each bursting where it stood, and takes the balls themselves: a few marked where they fly, falling again as shots of hers — block one and the ball comes straight back. Her skirt takes the most blows and her head the fewest — aiming pays.',
      astraea:
        'One whole drawing that steps through six states — arrival, stance, the shield cracking, the shield gone, the kneel, the rice ball. Hers is the quickest hand and the wildest aim: the Chrysaor light weaves as it falls, and her lunges hang a breath before they dart. Her signature is the leap: marks of light where the paddle stood, each falling there a beat later — step off a mark and it cannot touch you. From her third phase comes her great move: the ground where the paddle stands is lit first, blue-white, and hangs a breath; then a broad blue-white edge of light falls the whole lane and stands there, striking on the beat. It is no shot — nothing shreds or bats it back — and it is met like any attack: a paddle holding the light catches every beat and loses nothing, while a beat that lands where no paddle stands costs a shield. A ball that touches it is swallowed too, and is back from the paddle a beat later. Her light shield is a breakable part, a hard one, and it breaks for sure as her third phase opens, into one ring of shards; from then her cleave and her shield throw are gone from her rounds. Her skirt takes the most blows and her head the fewest — aiming pays.',
      chaos:
        'One whole drawing that steps through six states — adrift, planted, shattered, reborn, kneeling with her arms open. Her phases land on her picture changes: each of the first three changes opens a new phase, and what she kept for it is the first thing she throws in it. Her steady attack is the wing lane: a lane lit where the paddle stood, then her steel wings coming down it in one stroke — hold the lane and the stroke is blocked. Her signature is Medusa — a volley fired from her head, her body and her dress at once, two waves running, as if there were suddenly more of her than one; Chimera is a fireball that hangs a beat and bursts into burning embers over the open field; her steel wing-edges weave on their course and curl back into a cross. From her third phase her wings fold together into the gathered fireball: a black-violet ball nearly a paddle’s width across, rolling down to where the paddle stood and going off across the whole of the field when it reaches the shield line, the blast sending the balls it touches back to the paddle — two always left in the air. Meet it with the paddle and it breaks on the paddle for nothing; standing beside where it lands is not standing clear. Her last stand is the Pandora System: three rings thrown one after another, then a chain of edges, each aimed anew as it leaves her. She also floats the deep sea’s pieces back into the wall where it had come down. All of her motes snake as they fall — the landing markers have the curve figured in. The dress takes the most breaking, the head the least — aim pays.',
      hiyori:
        'One whole drawing that steps through six states — calm, braced, leaning in, thrown back, on her staff, eyes closed. She swings her staff and a gale crosses the whole field: every ball in the air bends slowly with the wind — not an attack, nothing to block and nothing it costs, only a wind to read. The clock on her back throws lightning: a lane told of, then one bolt down it, blocked by holding the lane. The clock also raises a blue cube about her — six faces, one blow each, the sixth breaking it, raised again after a while. Her bells hang a beat, then drop and break into chimes. From her third phase comes the tempest — a gale under three lanes of lightning, and holding the middle lane meets the whole volley. The first time her last picture shows, the clock turns back once: what was worn grows back by degrees and the pictures go back with it, once a run. Her plumes and wind crescents weave on their course; the landing marks have the arc counted in. The skirt is the toughest and the head the frailest — aim pays.',
    },
    ruleRiposte: __TOY__ ? '' : 'Riposte and perfect blocks',
    ruleRiposteBody: __TOY__
      ? ''
      : 'With the <b>Riposte protocol</b> owned, a shot stopped square by the paddle flies back on its own. Stopping one dead centre is a <b>perfect block</b> — the same window as the perfect catch, and the fullest charge. The pills above the paddle are the riposte charges left; they refill over time.',
    rulePins: __TOY__ ? '' : 'Pins and bans',
    rulePinsBody: __TOY__
      ? ''
      : 'In a draft you may spend crystals to <b>pin</b> a card you want: a pinned card is kept when you reroll, at most two at a time, and every pin is released when the draft ends. A pin that kept nothing is refunded. You may also spend crystals to <b>ban</b> a card you do not want — gone for the rest of the run.',
    ruleMechanisms: __TOY__ ? '' : 'Mechanism bricks',
    ruleMechanismsBody: __TOY__
      ? ''
      : 'The deeper walls hold more of them: <b>clockwork bricks</b> sway aside; <b>portal bricks</b> come in pairs and pass the ball to their twin; <b>generator bricks</b> take the blows for their neighbours and lose the shields when they break; <b>splitter bricks</b> come apart in halves.',
    ruleCompanions: __TOY__ ? '' : 'Companions',
    ruleCompanionsBody: __TOY__
      ? ''
      : 'The shop unlocks companions; up to three travel with you, each charging on her own clock of about 90 seconds. Tap her badge to cast by hand — casting right after a perfect catch or a parry pays the bigger share.',
    ruleSwarm: __TOY__ ? '' : 'Swarm',
    ruleSwarmBody: __TOY__
      ? ''
      : 'The fourth mode on the menu: walls pour in wave after wave, the damage you deal drafts your cards, and the deeper you stand the higher the rank.',
    ruleCrystals: 'Crystals',
    ruleCrystalsBody:
      'Shattered bricks drop crystals ◆ — spend them to <b>reroll</b> a draft, or <b>skip</b> the draft to bank more.',
  },
  collection: {
    title: __TOY__ ? '' : 'Gallery',
    tabCards: 'Foil cards',
    groupBoss: 'BOSS FOIL CARDS · LIT BY VICTORY',
    groupRelics: 'RELIC MANUSCRIPTS',
    progressRelics: __TOY__ ? '' : '{n} / {total} found',
    relicLocked: __TOY__ ? '' : 'Not found yet',
    tabAchievements: __TOY__ ? '' : 'Achievements',
    progressCards: '{n} / {total} cards lit',
    cardLocked: 'Not defeated yet',
    cardObtained: 'New card lit',
    relicObtained: 'Manuscript found',
    revealHint: 'Tap anywhere to continue',
    badgeNew: 'NEW',
    cardSkill: {
      fox: 'Lantern Flames',
      hiyou: 'Cross Fan Arc',
      vesper: 'Star Lantern Pour',
      knight: 'Nine Beam Volley',
      flore: 'Set Bloom',
      ikaros: 'Uranus System',
      nymph: 'Paradise Song',
      astraea: 'Photon Sword',
      chaos: 'Pandora System',
      hiyori: 'Clockwork Storm',
    },
  },
  settings: {
    title: 'Settings',
    language: 'Language',
    music: 'Music volume',
    sfx: 'Sound volume',
    shake: 'Screen shake',
    flashes: 'Flash effects',
    paddleFx: 'Catch effects',
    glow: 'Glow effects',
    quality: 'Quality',
    qualityLow: 'Low · smoothness first',
    qualityMedium: 'Medium',
    qualityHigh: 'High · full effects',
    seed: 'Fixed seed',
    seedPlaceholder: 'Leave empty for a random seed each run',
    perfHead: 'Diagnostics',
    perfButton: 'Measure render times',
    perfCollecting: 'Collecting…',
    perfLine: 'avg {fps} fps · worst 5% {low} fps · late frames {jank}%',
    perfAdjusted:
      'In effect: {tier}. When the frame rate falls short the game steps quality down and remembers; pick a quality by hand and it tries yours again.',
    perfGaveUp:
      'The frame rate is low, but lowering quality does not help — most likely the system power saver is capping the frame rate, which has nothing to do with quality.',
    perfFail: 'Could not measure render times.',
    gpuLine: 'GPU ≈ {ms} ms per frame — {parts} (each pass includes ~0.1ms of measuring overhead)',
    gpuComposite: 'composite',
    gpuBackdrop: 'backdrop',
    gpuLights: 'lights',
    gpuSurfaces: 'bricks & balls',
    gpuBloom: 'bloom',
    gpuNebula: 'nebula',
    gpuText: 'numbers',
    done: 'Done',
  },
  callouts: {
    perfectSub: 'Perfect catch',
    blockSub: 'Perfect block',
    bossDownSub: 'Boss down',
    enragedSub: 'The boss is furious',
    phaseSub: 'Phase {n}',
    overdriveSub: 'Overdrive',
    timeStopSub: 'Time stop',
    sectorClearSub: 'Sector clear',
    waveClearSub: 'Next wave coming up',
    waveCount: '{n} waves',
    buffSub: '{name} · {n}s',
    buffTwinSub: '{name} · twin · {n}s',
    dodgeSub: 'Shield intact',
    reactionToast: 'Elemental reaction · {name}',
    reactionDetail: '{recipe}: {desc}',
    difficultyToast: '{en} · {name}',
    speedToast: 'Double Speed · 2×',
    speedToastBody: 'Everything on the field runs twice as fast this run. Score and rewards unchanged.',
    speedTripleToast: 'Triple Speed · 3×',
    speedTripleToastBody: 'Everything on the field runs three times as fast this run. Score and rewards unchanged.',
    frenzyToast: 'Frenzy · FRENZY',
    frenzyToastBody:
      'Walls pour in faster and denser and break as they land; higher-rarity protocols show up earlier.',
    firstToastTitle: __XHS__ ? 'Drag left or right to steer' : 'Move the mouse to steer',
    firstToastBody:
      'Balls that fall off the bottom are never lost. Edge catches send the ball wide; dead-center catches charge the most.',
    bannerMutator: 'MUTATOR · {name} — {desc}',
    qualityAdjustedTitle: 'Quality adjusted automatically',
    qualityAdjustedBody:
      'The frame rate fell short, so the game is now at "{tier}" and will remember it for this device. Change it any time in settings.',
    qualityGaveUpTitle: 'Settled on the most sustainable quality',
    qualityGaveUpBody:
      'Lowering quality did not raise the frame rate — the stutter has another cause (often a system power saver capping the frame rate).',
    contextLostTitle: 'Graphics driver disconnected',
    contextLostBody: 'The WebGL context was lost and the run was paused. Reload the page to continue.',
  },
  governor: {
    qualityHigh: 'High',
    qualityMedium: 'Medium',
    qualityLow: 'Low',
    scaled: '{name} ({pct}% render resolution)',
  },
  tutorial: {
    sub: 'One minute on the rules, the shield, upgrades and mutators.',
    skip: 'Skip',
    prev: 'Back',
    next: 'Next',
    start: 'Play',
    dotsLabel: 'Tutorial pages',
    pageAria: 'Page {n}',
    pages: [
      {
        eyebrow: 'TUTORIAL · 01',
        title: 'Welcome to the rift',
        html: `
      <p>SHATTERVERSE is a <b>roguelite brick-breaker that gets more absurd the longer you play</b>: shatter every level's bricks and grow the paddle and the balls into your own ridiculous school of thought.</p>
      <p>The campaign runs 55 sectors and 11 bosses; Endless has no final sector — the deeper you go, the harder it gets.</p>
      <p>The next few pages take a minute. In a hurry? <b>Skip</b> at any time — you can always come back via "How to play" in the main menu.</p>`,
      },
      {
        eyebrow: 'TUTORIAL · 02',
        title: 'The paddle and the balls',
        art: 'paddle',
        html: `
      <p>Steer the paddle with your <b>mouse or finger</b>. A ball that reaches the bottom is <b>never lost</b> — it relaunches from the paddle shortly after.</p>
      <p>Where you catch the ball steers its return angle: the <b>edges</b> send it wide, the <b>center</b> sends it straight up. A dead-center catch is a <b>perfect catch</b> and charges the most.</p>
      <p><b>Overdrive</b>: hits and catches charge the paddle. When full, press <kbd>Space</kbd> or tap the on-screen prompt button (top-left on touch screens) for {overdrive} seconds of boosted damage and speed.</p>
      <p>On desktop, <kbd>P</kbd> or <kbd>Esc</kbd> pauses at any time.</p>`,
      },
      {
        eyebrow: 'TUTORIAL · 03',
        title: 'The shield and taking hits',
        art: 'danger',
        html: __TOY__
          ? `
      <p>The row of glowing cells in the top-left corner is your <b>shield</b> (your life): it starts at {maxHp}, and some upgrades raise the cap.</p>
      <p>The shield only drops in two ways:</p>
      <ul>
        <li><b>The warning line</b> — the brick wall keeps sinking; a brick that sinks past the red line at the bottom shatters and costs −1 shield.</li>
        <li><b>Barrages</b> — turrets and bosses fire at the paddle. Intercept them with the paddle; one that slips past the bottom costs −1 shield.</li>
      </ul>
      <p>After each hit you get about a second of grace before the next one can land, and lose some Overdrive charge. Your combo resets unless Relay preserves a portion.</p>
      <p>Recovery: clearing a boss restores +1; hearts occasionally drop in a level — catch one for +1. <b>At zero shields, the run ends.</b></p>`
          : `
      <p>The row of glowing cells in the top-left corner is your <b>shield</b> (your life): it starts at {maxHp}, and some upgrades raise the cap.</p>
      <p>The shield only drops in three ways:</p>
      <ul>
        <li><b>The warning line</b> — the brick wall keeps sinking; a brick that sinks past the red line at the bottom shatters and costs −1 shield.</li>
        <li><b>Barrages</b> — turrets and bosses fire at the paddle. Intercept them with the paddle; one that slips past the bottom costs −1 shield.</li>
        <li><b>Beams and ground moves</b> — a beam cannot be blocked; stand anywhere else and it cannot touch you. A ground move lands on its lit marker, beat after beat — leave the marker and it misses.</li>
      </ul>
      <p>After each hit you get about a second of grace before the next one can land, and lose some Overdrive charge. Your combo resets unless Relay preserves a portion.</p>
      <p>Recovery: clearing a boss restores +1; hearts occasionally drop in a level — catch one for +1. <b>At zero shields, the run ends.</b></p>`,
      },
      {
        eyebrow: 'TUTORIAL · 04',
        title: 'Three-way drafts',
        html: `
      <p>Every cleared level offers a <b>choice of one of three</b> upgrades; they last for the run and stack into your school of thought. There are {upgrades} upgrades across 5 rarities: common → rare → epic → legendary → mythic.</p>
      <p>Upgrades belong to schools — Ball / Paddle / Damage / Flame / Frost / Shock / Corrode / Void / Blast / Laser / Time / Greed / Survival / Overdrive / Resonance. <b>Upgrades from the same school appear together more often</b>.</p>
      <p><b>Elemental reactions</b>: owning two of the elements (frost, flame, shock, corrode) unlocks combo effects automatically — like Melt from frost + flame.</p>
      <p><b>Power-ups</b>: shattered bricks now and then drop <b>capsules</b> — ball splits, giant balls, a longer paddle, time stop… A capsule falls straight down: catch it on the paddle or it is gone; a magnet pulls it in. A caught one lasts a few seconds, for the current level only. The <b>Resonance</b> school is built around them.</p>
      <p><b>Crystals</b>: shattered bricks drop crystals ◆. Spend them to <b>reroll</b> a draft, or <b>skip</b> the draft to bank them for later.</p>`,
      },
      {
        eyebrow: 'TUTORIAL · 05',
        title: 'Mutators and hazards',
        art: 'threats',
        mutators: true,
        html: `
      <p>Some levels open with a <b>mutator</b> announcement: the whole level plays by altered rules — some make trouble, some pay out.</p>
      <p>Higher difficulties also field <b>ball-swallowing eraser bricks</b>; on Abyss a surplus ball is erased every 16 seconds. The longer a boss fight drags, the more dangerous it gets — past its timer the boss goes <b>enraged</b> and its wall starts pressing down faster.</p>`,
      },
      ...(__TOY__
        ? []
        : [
            {
              eyebrow: 'TUTORIAL · 06',
              title: 'The deeper layers',
              html: `
      <p><b>Riposte</b>: with the Riposte protocol owned, a shot stopped square by the paddle flies back on its own. Stopping one <b>dead centre</b> is a perfect block — the same window as the perfect catch, and the fullest charge. The pills above the paddle are the riposte charges left; they refill over time.</p>
      <p><b>Pins and bans</b>: in a draft you may spend crystals to <b>pin</b> a card you want (it is kept when you reroll), or spend crystals to <b>ban</b> one you do not — gone for the rest of the run.</p>
      <p><b>Companions</b>: the shop unlocks companions; up to three travel with you, each on her own clock. Tap her badge to cast by hand — casting right after a perfect catch or a parry pays the bigger share.</p>
      <p><b>Mechanism bricks</b>: the deeper walls hold more of them — clockwork bricks sway aside, portal bricks pass the ball to their twin, generator bricks shield their neighbours, splitter bricks come apart in halves.</p>
      <p><b>Swarm</b>: the fourth mode on the menu — walls pour in wave after wave, your damage drafts the cards, and the deeper you stand the higher the rank.</p>`,
            },
          ]),
      {
        eyebrow: __TOY__ ? 'TUTORIAL · 06' : 'TUTORIAL · 07',
        title: 'Ready',
        html: `
      <p>The first few sectors keep an easy pace — find your catch first. Once the build comes together, the screen gets busy.</p>
      <p>For upgrade details and reactions: main menu → <b>Codex</b>; the Basics tab holds the same rules recap.</p>
      <p>Settings covers volume, quality and screen shake; when a device cannot keep the frame rate, the game steps quality down on its own to stay smooth.</p>
      <p>Ready? Bottom-right corner — start a run.</p>`,
      },
    ],
  },
  changelog: {
    eyebrow: 'CHANGELOG · v{version}',
    title: 'Release notes',
    sub: 'These are the most recent updates. The version number in the main menu’s bottom-left corner brings this page back any time.',
    latest: 'LATEST',
    close: 'Got it',
    menuLabel: 'Release notes',
    menuAria: 'Release notes',
    versions: [
      {
        version: '0.25.0',
        date: '2026-12-31',
        title: 'Crystal exchange',
        notes: [
          'Exchange crystals on the pause and upgrade screens.',
          'Restore a shield, boost damage, stop time or clear bricks. On boss stages, clearing reduces part durability.',
          'Updated the pause layout.',
        ],
      },
      {
        version: '0.24.0',
        date: '2026-12-30',
        title: 'Swarm Frenzy',
        notes: [
          'Added Frenzy, a variant of Swarm, switched on under the Swarm tab of the starter screen.',
          'In Frenzy, walls pour in faster and denser, and bricks can be broken as they land.',
          'In Frenzy, higher-rarity protocols show up earlier.',
          'Frenzy scores stay off the Swarm ladder.',
        ],
      },
      {
        version: '0.23.0',
        date: '2026-12-30',
        title: 'Auto Overdrive and combo amplifiers',
        notes: [
          'Added an Auto Overdrive switch to the starter screen.',
          'Added four draft amplifiers: Relay, Wide Beam, Pulse Clock and Parallel Beams.',
        ],
      },
      {
        version: '0.22.0',
        date: '2026-12-27',
        title: 'Primary drives',
        notes: ['Added five starting protocols.', 'Added drive presets to the Fusion Lab.'],
      },
      {
        version: '0.21.0',
        date: '2026-12-27',
        title: 'Boss rings',
        notes: ['Added four boss patterns.', 'Added ring landing markers and return balls.'],
      },
      {
        version: '0.20.0',
        date: '2026-12-27',
        title: 'Trick shots and Fusion Lab',
        notes: [
          'Added trick shots and trajectory previews.',
          'Added six upgrade combinations and star skills.',
          'Added Fusion Lab and the Trick Trio challenge.',
        ],
      },
      {
        version: '0.19.0',
        date: '2026-12-26',
        title: 'Build Lab and trials',
        notes: [
          'Added a rotating daily trial and a halo badge.',
          'Added six build paths and preset trials.',
          'Added draft highlights for tracked builds and a daily mission shortcut.',
        ],
      },
      {
        version: '0.18.2',
        date: '2026-12-25',
        title: 'Triple speed',
        notes: [
          '<b>New pace</b>: the clock toggle before endless and swarm runs gains a triple-speed step. Tap to cycle standard, double and triple; everything on the field scales, score and rewards unchanged.',
        ],
      },
      {
        version: '0.18.1',
        date: '2026-12-22',
        title: 'Community entry',
        notes: [
          '<b>New entry</b>: the main menu gains a community page — open it in-game to see what players share, talk strategy, and leave feedback.',
        ],
      },
      {
        version: '0.18.0',
        date: '2026-12-12',
        title: 'Chapter Eleven, the Clockwork Tower, and a new opponent',
        notes: [
          '<b>New chapter</b>: the campaign grows to 55 sectors, with Chapter Eleven, the Clockwork Tower.',
          '<b>New opponent</b>: a new opponent stands on the fifty-fifth level, her whole portrait changing with the fight.',
          '<b>New mechanics</b>: she raises winds that bend every ball in the air; her clock throws lightning down a told-of lane the paddle can block; a blue cube takes six blows for her; and once a run, when her last picture first shows, the clock turns back and what was worn grows back by degrees.',
          '<b>Endless</b>: the endless opponent rotation gains a new member, one every five levels.',
          '<b>Codex</b>: the codex gains her barrage notes.',
        ],
      },
      {
        version: '0.17.0',
        date: '2026-12-12',
        title: 'Chapter Ten, the Deep Black Sea, and a new opponent',
        notes: [
          '<b>New chapter</b>: the campaign grows to 50 sectors, with Chapter Ten, the Deep Black Sea.',
          '<b>New opponent</b>: a new opponent stands on the fiftieth level, her whole portrait changing with the fight.',
          '<b>New mechanic</b>: her portrait changes as she wears, and her phase changes land on those picture changes.',
          '<b>New skill</b>: the wing lane — a lane lights up first, then her wings come down it. Hold the lane to block it.',
          '<b>New skill</b>: the gathered fireball — a large fireball goes off across the whole field at the shield line, and the balls it touches go back to the paddle (two always stay out). Catch it with the paddle to block it.',
          '<b>Endless</b>: the endless opponent rotation gains a new member, one every five levels.',
          '<b>Codex</b>: the codex gains her barrage notes.',
        ],
      },
      {
        version: '0.16.0',
        date: '2026-12-07',
        title: 'Mechanism bricks',
        notes: [
          '<b>Mechanism bricks</b>: from campaign level 8 on, walls mix in four kinds of mechanism bricks, each one changing how the ball travels and what to strike first.',
          '<b>Clockwork brick</b>: a geared brick that patrols back and forth across its row.',
          '<b>Portal brick</b>: linked in pairs — a ball that strikes one continues from the other; break either and the route is gone.',
          '<b>Shield generator</b>: grants each neighbouring brick one absorbed blow. Burns and corrosion bite straight through, and felling the generator pops every shield at once.',
          '<b>Splitter brick</b>: breaks apart into two half-size splinters.',
        ],
      },
      {
        version: '0.15.0',
        date: '2026-12-03',
        title: 'Tracing the shield: the hit log and how it ended',
        notes: [
          '<b>Shield log</b>: a new in-run record — every shield loss names who threw it and what it was, opens for a beat after each loss, then folds back to one line out of the play.',
          '<b>Hit feedback</b>: a shield loss now shows its count above the paddle in the source\u2019s colour — barrage, beam, ground strike and sunken bricks each wear one hue, and the shield pips flash the same one.',
          '<b>Damage colours</b>: damage the build deals on its own — blasts, lightning, lasers, shards — now reads teal, and lingering zones read violet-blue, apart from white ball hits, gold crits, green corrosion and ember burns.',
          '<b>How it ended</b>: the results screen names the cause of a loss — the final hit, the ten seconds before it, the run\u2019s damage taken and dealt, and one coping tip.',
          '<b>Diagnostics</b>: a new results button copies the seed, the level, the build and the full hit record, so a loss can be replayed and reported.',
          '<b>Colour guide</b>: the pause screen gained a folded guide to every hue the numbers wear.',
          '<b>Correction</b>: the light of Paradise Song can be held with the paddle to catch every beat (the 0.14.0 notes were wrong); balls flying into it are still swallowed.',
        ],
      },
      {
        version: '0.14.0',
        date: '2026-12-02',
        title: 'Checkpoint resume, seasons and the training ground',
        notes: [
          '<b>Resume</b>: a run saves itself at level and card-pick boundaries; after an unexpected close, the title screen offers to pick it back up or discard it.',
          '<b>Training ground</b>: pick a boss, build an opening loadout, and grind the same fight — training runs set no records and reach no leaderboard.',
          '<b>Season</b>: every board opens a fresh season each calendar month; at rollover, rewards are issued automatically in tiers by each board’s ranking.',
          '<b>Achievements</b>: sixteen tiered achievements arrive, granted automatically as they are met — see the shop’s progress tab.',
          '<b>Echoes</b>: story fragments join the codex — six lines, twenty-three pieces; find one in a run and it stays in the codex.',
          '<b>New move</b>: the level-35 boss gains Apollon — block her purple-flame arrow and it bursts, clearing the barrage around it; Ikaros’s companion skill becomes Apollon too.',
          '<b>Moves reworked</b>: the level-40 boss gains an interference field, and Paradise Song now pins one patch of ground, striking on and on — it cannot be blocked, and a ball that flies in is swallowed.',
          '<b>New move</b>: the level-45 boss gains the Super-Vibrating Photon Sword — a blue-white mark first, then a broad edge of light falls the whole lane and strikes on the beat.',
          '<b>Heads-up</b>: a boss calls a new move’s name before she casts it.',
          '<b>Tuning</b>: the abyss difficulty steps up — harder, but clearable.',
        ],
      },
      {
        version: '0.13.0',
        date: '2026-12-01',
        title: 'Companions charge independently, with a cast portrait',
        notes: [
          '<b>Companions</b>: every companion charges on her own clock and casts the moment she is ready — no more waiting for a shared meter.',
          '<b>Presentation</b>: a companion’s portrait flashes as she casts.',
          '<b>Tuning</b>: each charge now takes longer; a full party’s overall pace stays close to before.',
        ],
      },
      {
        version: '0.12.0',
        date: '2026-12-01',
        title: 'Chapter Nine, the Sky Gate, and a new boss',
        notes: [
          '<b>New chapter</b>: the campaign grows to 45 sectors, with Chapter Nine, the Sky Gate.',
          '<b>New boss</b>: the forty-fifth brings a new boss, whose whole picture changes as the fight goes.',
          '<b>New mechanic</b>: her light shield is a breakable part, and it breaks for sure as the third phase opens.',
          '<b>Endless</b>: the endless boss rotation gains the new boss, one of hers every five levels.',
          '<b>Codex</b>: her barrage page joins the codex.',
        ],
      },
      {
        version: '0.11.0',
        date: '2026-12-01',
        title: 'Companions',
        notes: [
          '<b>New</b>: companions. Clear a boss’s level to carry her into a run, or exchange Stardust for her in the shop.',
          '<b>Carrying</b>: up to three before a run; seats open with the companions met and with a campaign clear.',
          '<b>Casting</b>: the party shares one cooldown of about 30 seconds. Set a companion to throw on her own, or press the key or tap her badge to cast by hand.',
          '<b>Momentum</b>: cast within 2 seconds of a perfect catch or a parry for +25% effect.',
        ],
      },
      {
        version: '0.10.0',
        date: '2026-12-01',
        title: 'Chapter Eight, the Cloud Course, and a new boss',
        notes: [
          '<b>New chapter</b>: the campaign grows to 40 sectors, with Chapter Eight, the Cloud Course.',
          '<b>New boss</b>: the fortieth brings a new boss, whose whole picture changes as the fight goes.',
          '<b>New look</b>: a squared-chip style joins the shots — her whole barrage flies as chips.',
          '<b>Endless</b>: the endless boss rotation gains the new boss, one of hers every five levels.',
          '<b>Codex</b>: her barrage page joins the codex.',
        ],
      },
      {
        version: '0.9.0',
        date: '2026-11-30',
        title: 'Chapter Seven, the Starfall Field, and a new boss',
        notes: [
          '<b>New chapter</b>: the campaign grows to 35 sectors, with Chapter Seven, the Starfall Field.',
          '<b>New boss</b>: the thirty-fifth brings a new boss, whose whole picture changes as the fight goes.',
          '<b>New look</b>: a feather style joins the shots — her whole barrage flies as feathers.',
          '<b>Endless</b>: the endless boss rotation gains the new boss, one of hers every five levels.',
          '<b>Codex</b>: her barrage page joins the codex.',
        ],
      },
      {
        version: '0.8.0',
        date: '2026-11-30',
        title: 'Chapter Six, the Bloom Garden, and a new boss',
        notes: [
          '<b>New chapter</b>: the campaign grows to 30 sectors, with Chapter Six, the Bloom Garden.',
          '<b>New boss</b>: the thirtieth brings a new boss, whose whole picture changes as the fight goes.',
          '<b>New look</b>: a petal style joins the shots — her whole barrage drifts as petals.',
          '<b>Endless</b>: the endless boss rotation gains the new boss, one of hers every five levels.',
          '<b>Codex</b>: her barrage page joins the codex.',
          '<b>Guidance fix</b>: a guided ball gone without a touch for a while now spends a charge on each wall rebound as well; fixed guided balls holding to the top wall and never coming down against a character boss.',
          '<b>Difficulty tuning</b>: the bosses of the fifteenth, twenty-fifth and thirtieth stand harder, back at the pacing the fights were tuned at.',
        ],
      },
      {
        version: '0.7.0',
        date: '2026-11-29',
        title: 'Chapter Five, the Grey Ridge, and 25 sectors',
        notes: [
          '<b>New chapter</b>: the campaign grows to 25 sectors, with Chapter Five, the Grey Ridge.',
          '<b>New level</b>: the twenty-fifth is tougher than the twentieth, and the ladder keeps climbing every five levels.',
          '<b>New barrage</b>: light streams join the game; every landing is marked, so stand in a gap and every shot is met.',
          '<b>Codex</b>: the codex grows a Bosses page with how each barrage plays.',
        ],
      },
      {
        version: '0.6.0',
        date: '2026-11-29',
        title: 'Chapter Four, the Moonlit Trail',
        notes: [
          '<b>New chapter</b>: the campaign grows to 20 sectors, with Chapter Four, the Moonlit Trail.',
          '<b>New levels</b>: the tenth and fifteenth gain opponents of their own.',
          '<b>Level moves</b>: later opponents move to deeper sectors.',
          '<b>New barrage</b>: hung lights that wait, then dash down one by one, with landing marks.',
          '<b>Codex</b>: the codex grows a Bosses page.',
          '<b>Guidance</b>: guided balls now prefer the opponent of the level.',
          '<b>Rebound</b>: shots rebound once off a wall and break on the second.',
        ],
      },
      // Earlier releases describe other platforms' online services.
      ...(__XHS__ || __WECHAT__ ? [] : [{
        version: '0.5.0',
        date: '2026-11-26',
        title: 'Daily loops, skins, the Wildcard, and Stardust across devices',
        notes: [
          '<b>Daily loop</b>: the first run of each day earns double Stardust, and three daily missions settle themselves — new ones every day, visible on the shop\u2019s progress tab.',
          '<b>Skins</b>: a new shop shelf — four ball skins (Startrail, Molten, Aurora, Deep Space) and one background theme, Neon Arcade, all generated procedurally; switch between them and the classic look any time.',
          '<b>The Wildcard</b>: the shop\u2019s headline protocol — choose two Common or Rare upgrades yourself and write your own opening.',
          '<b>Supply trials</b>: try any supply you do not own for one free run before exchanging for it.',
          '<b>Stardust across devices</b>: inside the B站 Toy, your Stardust mirrors itself through the platform\u2019s cloud storage, so a new device picks up where you left off (Toy environment only; everywhere else is unchanged).',
        ],
      },
      {
        version: '0.4.0',
        date: '2026-11-26',
        title: 'Stardust Shop: earn Stardust by playing, exchange it for protocols and supplies',
        notes: [
          '<b>Stardust Shop</b>: a new main-menu entry. Every finished run earns Stardust for time played and performance, plus a bonus for clearing the campaign. Stardust comes only from runs and stays on this device.',
          '<b>14 opening protocols</b>: Bulwark, Glacier, Chrono, Critical, Overdrive, Stasis, Melt, Void, Orbital, Thunderhead, Voltage, Mirror, Superconduct, Corrosion Blast — each a different build to start from, and three of them can trigger a reaction from the very first hits.',
          '<b>6 carried supplies</b>: Crystal Cache, Pre-Charge, Spare Shield, Free Reroll, Head Start, Second Wind. Supplies are owned forever and carried into runs through loadout slots; the slots are earned by playing (10 runs finished, campaign cleared).',
          '<b>31 milestones</b>: first perfect catch, first reaction, clears on every difficulty, endless depth, combo peaks… everything settles automatically — nothing to claim — and the first time you take each upgrade grants extra Stardust.',
          '<b>Wishlist</b>: pin one item and the menu keeps a running "how much to go" counter.',
          '<b>First-run gift</b>: your first finished run pays 250 Stardust on top of its own earnings — enough to exchange for the first supply right away.',
        ],
      },
      {
        version: '0.3.1',
        date: '2026-11-26',
        title: 'Leaderboard & control fixes',
        notes: [
          '<b>Leaner board reads</b>: opening the cloud leaderboard no longer re-requests data it already has — the shared B站 Toy read budget per open drops by about half.',
          '<b>True deep-run scores</b>: scores above 16 million now show on the Toy board as the score that was actually played, not a compressed look-alike.',
          '<b>Automatic re-upload</b>: a score whose upload was cut off retries in the background; it tries at once when the board opens or the network returns.',
          '<b>Keyboard fixes</b>: with the tutorial or release notes open, Tab no longer reaches the menu buttons behind them.',
          '<b>Draft guard</b>: a rapid double-click on the reroll button is counted once.',
          '<b>Launch & nickname fixes</b>: the B站 Toy nickname prefetch no longer errors at startup, and longer suffixed nicknames survive a restart.',
        ],
      },
      {
        version: '0.3.0',
        date: '2026-11-26',
        title: 'Guidance rework, scoring fix and phone fixes',
        notes: [
          '<b>Guidance reworked</b>: the Guidance upgrade and the Seeker capsule now steer in locked strikes. Each return to the paddle loads a set of charges, and a ball spends one per brick it bends onto; the set reloads on its next trip to the paddle. Guidance loads more with its level (3 / 4 / 5). A ball locks onto the brick it can reach sooner — a rebound off a wall counts as a way there — and leaves lone bricks for later.',
          '<b>Vertical launches</b>: new balls launch straight up from where the paddle sits, and they dock centred on it — where you see them is where they leave, so parking the paddle under a brick hits it precisely. Guided balls are the exception: their volley still fans out to find targets.',
          '<b>Capsules fall straight down</b>: a capsule drops from where the brick broke and has to be caught on the paddle; it is lost when it reaches the floor. Only a magnet pulls it in.',
          '<b>Scoring fix (Endless)</b>: what a single brick can score is now capped, so the score grows with the bricks you clear instead of exploding with the strength of deep-level bricks. On Standard it starts to apply around level 18. Campaign scores are exactly what they were, on every difficulty.',
          '<b>Bilibili leaderboard fix</b>: very deep endless runs no longer pile up on one shared ceiling when their score passes the board’s limit. Up to 16 million a score is listed exactly as scored; above that it is log-compressed, so such runs still rank apart.',
          '<b>Phones in portrait</b>: the combo readout is bare text over the arena now instead of a panel, so it no longer covers play, and it fades out at zero. On touch screens the Overdrive button moved to the arena’s top-left corner, clear of the thumb steering the paddle — tapping it no longer drags the paddle along.',
          '<b>Power-up bar fix</b>: every temporary power-up is recalled the moment a run ends, so no icon from the previous run lingers.',
          '<b>Release notes</b>: this page is new. After each update it opens once over the main menu and then stays out of the way; tap the version number in the menu’s bottom-left corner to read it again.',
        ],
      },
      {
        version: '0.2.0',
        date: '2026-11-25',
        title: 'A bigger card pool: power-ups and the Resonance school',
        notes: [
          '<b>Upgrades 39 → 56</b>: a new Resonance school of five — Resonance Coil, Surge Antenna, Adrenaline, Twin Resonance and Perpetuum — plus Trampoline, Evade, Slow Field, Calibration, Capacitor, Recycler, Afterglow, Critical Mass, Thunderhead, Corrosion Bloom, Wildfire and Prism.',
          '<b>17 power-ups</b>: bricks drop capsules from time to time. Caught on the paddle, one lasts a few seconds — for the current level only: Ball Split, Giant, Wide, Time Stop, Barrier… They follow the situation, with more offense as the wall nears the warning line and more repair when the shield runs low. The Codex gained a Power-ups tab.',
          '<b>Difficulty tiers</b>: five to choose from before a run — Standard, Advanced, Hard, Nightmare and Abyss — with a higher score multiplier at each step. Higher tiers field ball-swallowing eraser bricks, and Abyss erases one surplus ball every 16 seconds.',
          '<b>Online leaderboard</b>: finished runs upload by themselves and a nickname can be set. Fixed enormous scores crowding out the nickname, and numbers folding in mid-digit.',
          '<b>How to play</b>: a six-page illustrated guide opens by itself on first launch and stays available from the main menu.',
          '<b>Interface language</b>: Chinese, English, Japanese and Korean, Chinese by default, switchable in Settings.',
          '<b>Phone polish</b>: a portrait layout with compact cards that respects notches and safe areas; quality steps down by itself when the frame rate dips, and still screens refresh less to keep the phone cool. Fixed sound effects going almost silent on some devices. Settings gained a performance readout.',
        ],
      },
      {
        version: '0.1.0',
        date: '2026-11-25',
        title: 'Launch',
        notes: [
          'The roguelite breakout that gets more absurd the longer you play: a 55-sector campaign and an endless mode, 62 upgrades, elemental reactions, 11 multi-part bosses and a local leaderboard.',
        ],
      }]),
    ],
  },
  scorecard: {
    report: 'RUN REPORT',
    finalScore: 'FINAL SCORE',
    newRecord: 'NEW RECORD',
    rank: 'RANK #{rank}',
    localCount: '{n} local runs',
    clearedAll: 'cleared every sector',
    stoppedAt: 'stopped at {code} {name}',
    modeCampaign: 'CAMPAIGN',
    modeEndless: 'ENDLESS',
    modeCampaignShort: 'Campaign',
    modeEndlessShort: 'Endless',
    tileLevel: 'Sector reached',
    tileDamage: 'Total damage',
    tileCombo: 'Best combo',
    tileBricks: 'Bricks shattered',
    tileTime: 'Time survived',
    tileRank: 'Local rank',
    endlessLevel: 'Level {n}',
    rankOf: '#{rank} of {total} runs',
    firstRun: 'First run',
    build: 'FINAL BUILD',
    noBuild: 'A blank slate — no upgrades carried',
    tagline: 'ROGUELITE BREAKOUT',
  },
  net: {
    boardAllTime: 'All-time',
    boardWeekly: 'Weekly',
    boardDaily: 'Today',
    boardSeason: 'Season',
    boardEndless: 'Endless',
    boardSwarm: 'Swarm',
    boardFrenzy: 'Frenzy',
    boardCampaign: 'Campaign',
    boardAbyss: 'Abyss',
    boardDiffStandard: 'Standard',
    boardDiffAdvanced: 'Advanced',
    boardDiffHard: 'Hard',
    boardDiffNightmare: 'Nightmare',
    boardGlobal: 'Global',
    renamePending: 'Saved "{name}" — it will appear on the cloud board once your first score is uploaded.',
    renameApplied: 'Nickname updated to "{name}".',
    renameRejected: 'Nickname rejected: {error}',
    renameRateLimited: 'Too many attempts — try again shortly.',
    renameOffline: 'The cloud board is unreachable; the nickname is saved on this device only.',
    renameFailed: 'Nickname not saved: {error}',
    scoreZero: 'This run scored nothing — nothing to upload.',
    uploadedRank: 'Uploaded · global #{rank} / {total}',
    uploaded: 'Uploaded to the cloud board',
    scoreRejected: 'The score failed validation; it is saved locally.',
    scoreRateLimited: 'Too many submissions — this run was not uploaded.',
    scoreOffline: 'The cloud board is unreachable; the score is saved locally.',
    scoreFailed: 'The score was not uploaded; it is saved locally.',
    toyNotLoggedIn: __XHS__ || __WECHAT__ ? '' : 'Not signed in to Bilibili; the score is saved locally.',
    toyFailed: __XHS__ || __WECHAT__ ? '' : 'The score was not uploaded to Bilibili; it is saved locally.',
    toyUnavailable: __XHS__ || __WECHAT__ ? '' : 'The Bilibili component is unavailable; the score was kept locally.',
    nickEmpty: 'The nickname cannot be empty',
    nickLength: 'Nicknames take {min}–{max} characters',
    nickCharset:
      'Nicknames accept letters, digits and underscores only (the cloud board does not take Chinese, spaces or emoji)',
    nickBlocked: 'That nickname is not available — pick another',
    nickReserved: 'That nickname is reserved — pick another',
    toyApiFailed: __XHS__ || __WECHAT__ ? '' : 'Bilibili API call failed',
  },
  content: {
    upgrades: {
      multiball: {
        name: 'Multiball',
        flavor: 'One is not enough? Then have another.',
        describe: (lv) => `Ball count ${b('+' + lv)}.`,
      },
      power: {
        name: 'Power Core',
        flavor: 'A whole power plant, packed into one ball.',
        describe: (lv) => `Base damage ${b('+' + pct(0.3 * lv))}.`,
      },
      wide: {
        name: 'Wide Field',
        flavor: 'Surface area is justice.',
        describe: (lv) => `Paddle width ${b('+' + pct(0.22 * lv))}.`,
      },
      bigball: {
        name: 'Bulwark',
        flavor: "Physics' letter of apology.",
        describe: (lv) => `Ball radius ${b('+' + pct(0.28 * lv))}, base damage ${b('+' + pct(0.15 * lv))}.`,
      },
      speed: {
        name: 'Supersonic',
        flavor: 'The sonic boom is the only braking sound.',
        describe: (lv) => `Ball speed ${b('+' + pct(0.14 * lv))}, base damage ${b('+' + pct(0.12 * lv))}.`,
      },
      lucky: {
        name: 'Lucky Charm',
        flavor: 'Now and then the universe takes your side.',
        describe: (lv) =>
          `Luck ${b('+' + lv)} (higher-rarity roll rates), crystal gain ${b('+' + pct(0.25 * lv))}.`,
      },
      growth: {
        name: 'Growth Protocol',
        flavor: 'Compound interest, the eighth wonder of the world.',
        describe: (lv) =>
          `Every cleared level grants base damage ${b('+' + pct(0.15 * lv))} (stacks permanently).`,
      },
      shield: {
        name: 'Phase Shield',
        flavor: 'One more life, one more chance to be absurd.',
        describe: (lv) => `Max shield ${b('+' + lv)}, and restores ${b(lv)} right away.`,
      },
      crit: {
        name: 'Crit Matrix',
        flavor: 'Weak points? Everywhere is a weak point.',
        describe: (lv) => `Crit chance ${b('+' + pct(0.12 * lv))}, crit damage ${b('+' + pct(0.3 * lv))}.`,
      },
      pierce: {
        name: 'Phase Pierce',
        flavor: 'A wall? What wall?',
        describe: (lv) =>
          `Balls have a ${b(pct(0.22 * lv))} chance to ${b('pierce')} bricks without bouncing.`,
      },
      homing: {
        name: 'Guidance',
        flavor: 'They know where they need to go.',
        describe: (lv) =>
          `Each paddle return loads ${b(String(2 + lv))} guidance charges: a ball locks onto a brick — or onto a character boss, before any brick — and bends to hit it; gone without a touch for a while, a wall rebound spends a charge too. Steering force ${b('+' + lv)} grade.`,
      },
      split: {
        name: 'Mitosis',
        flavor: 'Cell division, exponential growth.',
        describe: (lv) =>
          `A shattered brick or boss part has a ${b(pct(0.16 * lv))} chance to split off a child ball (45% damage, lives 4s).`,
      },
      fire: {
        name: 'Ignition',
        flavor: 'Set everything alight.',
        describe: (lv) =>
          `Hits apply ${b('burn')}: ${b(pct(0.45 * lv))} attack damage per second for 3s. Boss parts ignite too.`,
      },
      frost: {
        name: 'Cryo',
        flavor: 'Absolutely calm.',
        describe: (lv) =>
          `Hits have a ${b(pct(Math.min(1, 0.22 * lv)))} chance to ${b('freeze')} for 1.6s; frozen bricks take ${b('+30%')} damage. A character boss never freezes, but the bonus reaches her all the same.`,
      },
      shock: {
        name: 'Tesla',
        flavor: 'High voltage — do not touch.',
        describe: (lv) =>
          `Hits release a ${b('lightning chain')} that jumps to ${b(2 * lv)} targets for ${b('45%')} damage each.`,
      },
      laser: {
        name: 'Laser Array',
        flavor: 'The paddle declines to remain a mere paddle.',
        describe: (lv) =>
          `The paddle fires ${b(lv)} laser(s) every 0.9s, each dealing ${b(pct(0.6 * lv))} attack damage.`,
      },
      magnet: {
        name: 'Magnet Anchor',
        flavor: 'You can miss, but the ball will not.',
        describe: (lv) =>
          `A ${b('magnetic field')} forms above the paddle (range ${b(110 * lv)}), pulling falling balls and power-up capsules in.`,
      },
      empower: {
        name: 'Charged Return',
        flavor: 'Charged a little on the way back, no big deal.',
        describe: (lv) =>
          `Balls bounced back by the paddle gain a ${b('charge')}: damage ${b('+' + pct(0.6 * lv))} for 3s.`,
      },
      echo: {
        name: 'Echo',
        flavor: 'The first hit is a greeting; the second is the answer.',
        describe: (lv) =>
          `Hits have a ${b(pct(0.18 * lv))} chance to trigger an ${b('echo')}: 60% damage again after 0.25s.`,
      },
      shatter: {
        name: 'Shrapnel',
        flavor: 'The splinters are more dangerous than the brick.',
        describe: (lv) =>
          `A breaking brick or boss part flings ${b(3 * lv)} splinters, each dealing 30% attack damage.`,
      },
      explosive: {
        name: 'Blast Core',
        flavor: 'Every brick is a firework.',
        describe: (lv) =>
          `Shattered bricks and boss parts ${b('explode')}: radius ${b(72 + 12 * (lv - 1))}, dealing ${b(pct(0.5 * lv))} attack damage.`,
      },
      combo: {
        name: 'Combo Flow',
        flavor: 'Do not stop.',
        describe: (lv) => `Every 10 combo, damage ${b('+' + pct(0.05 * lv))}. ${b('No cap')}.`,
      },
      relay: {
        name: 'Relay',
        flavor: 'Catch the next ball to keep building.',
        describe: (lv) =>
          `Each timeout or shield hit keeps ${b(relayPercent(lv) + '%')} of your combo, rounded down, and restarts the timer.`,
      },
      widebeam: {
        name: 'Wide Beam',
        flavor: 'Aim between two columns.',
        describe: (lv) =>
          `Laser Array and Orbital Lance beams reach ${b(BEAM_PADDING * lv)} farther on each side. Lasers also clear light orbs across the wider lane.`,
      },
      pulseclock: {
        name: 'Pulse Clock',
        flavor: 'Less time between pulses.',
        describe: (lv) =>
          `Laser Array, Orbital Lance and Thunderhead trigger ${b(pct(PULSE_RATE * lv))} more often.`,
      },
      parallel: {
        name: 'Parallel Beams',
        flavor: 'Cover another lane.',
        describe: () =>
          `Laser Array and Orbital Lance each add ${b('1 beam')} per activation. Damage per beam stays the same.`,
      },
      chainreaction: {
        name: 'Chain Reaction',
        flavor: 'One brick falls, a whole wall goes with it.',
        describe: __TOY__
          ? () =>
              `Bricks shattered by an explosion ${b('explode again')} at full damage. One chain is all it takes.`
          : () =>
              `Bricks shattered by an explosion ${b('explode again')}, each hop landing ${b('60%')} of the one before. One chain is all it takes.`,
      },
      meltdown: {
        name: 'Meltdown',
        flavor: 'Cooling system? Removed.',
        describe: () =>
          `Explosion radius ${b('+60%')}, and each blast leaves a ${b('fire pool')} for 2s (70% attack damage per second).`,
      },
      void: {
        name: 'Void Touch',
        flavor: 'Space is a little unstable here.',
        describe: (lv) =>
          `Shattered bricks or boss parts have a ${b(pct(0.07 * lv))} chance to tear open a ${b('black hole')}: it bends ball paths, grinds nearby bricks and the boss alike, and bursts at the end.`,
      },
      reaper: {
        name: 'Decree',
        flavor: 'Numbers are merely a suggestion.',
        describe: (lv) =>
          `Bricks below ${b(pct(0.06 * lv))} health are ${b('cleared')} outright (boss cores are unaffected).`,
      },
      poison: {
        name: 'Corrosive',
        flavor: 'Percentage damage ignores every defense.',
        describe: (lv) =>
          `Hits have a ${b(pct(0.3 + 0.15 * lv))} chance to apply ${b('corrosion')}: damage per second equal to ${b(pct(0.04 * lv))} of the target's max health (reduced to 10% on bosses), for 3s.`,
      },
      solar: {
        name: 'Prominence',
        flavor: 'Every ball is a tiny sun.',
        describe: (lv) =>
          `A ${b('corona')} surrounds each ball (range 80), dealing ${b(pct(0.45 * lv))} attack damage per second.`,
      },
      orbital: {
        name: 'Orbital Lance',
        flavor: 'Orbital support is on station.',
        describe: (lv) =>
          `Every 4s, ${b(lv)} ${b('orbital beam(s)')} sweep a full column; every enemy in the column — bricks and the boss alike — takes 300% attack damage.`,
      },
      timestop: {
        name: 'Temporal Stasis',
        flavor: 'World, stop.',
        describe: (lv) =>
          `An automatic ${b('time stop')} of ${b((2.5 + 0.5 * lv).toFixed(1))}s: everything hostile freezes and ball damage ${b('×2')}; it recharges for 20s after each stop ends.`,
      },
      mirror: {
        name: 'Mirror Verse',
        flavor: 'Someone is playing in the mirror too.',
        describe: (lv) => `Each ball carries a ${b('mirror ghost ball')} dealing ${b(pct(0.4 * lv))} damage.`,
      },
      singularity: {
        name: 'Singularity',
        flavor: 'It is not a picky eater.',
        describe: () =>
          `A ${b('singularity')} roams the field, continuously grinding up everything it passes — bricks and the boss alike; the small circle at its core also swallows incoming shots.`,
      },
      phantom: {
        name: 'Phantom Lance',
        flavor: 'Whatever stands in the way is decoration.',
        describe: () =>
          `Pierce chance raised to ${b('100%')}; each pierce grants that ball ${b('+25%')} damage (resets on paddle touch, up to +300%).`,
      },
      recursion: {
        name: 'Recursion',
        flavor: 'Splits of splits of splits…',
        describe: () => `Split chance ${b('+30%')}, and ${b('child balls split too')}. In theory, no end.`,
      },
      overclock: {
        name: 'Overclock',
        flavor: 'Warranty? What warranty?',
        describe: () =>
          `${b('Overdrive')} lasts ${b('×2')} longer and deals ${b('×2')} damage on top while active.`,
      },
      momentum: {
        name: 'Momentum',
        flavor: 'It carries more force with every bounce.',
        describe: () =>
          `Each brick a ball strikes grants ${b('+12%')} damage (resets on paddle touch, up to ${b('+300%')}).`,
      },
      supernova: {
        name: 'Supernova',
        flavor: 'A star’s final encore.',
        describe: () =>
          `Explosion radius ${b('×2.6')} (Meltdown's radius bonus included); each explosion has a ${b('25%')} chance to bloom into a ${b('supernova')} — radius ×3.5, damage ×3, lights up the whole screen.`,
      },
      eventhorizon: {
        name: 'Event Horizon',
        flavor: 'Not even light escapes.',
        describe: () =>
          `Black hole radius and duration ${b('×2')}, burst damage ${b('×3')}; singularity damage ${b('×2')}.`,
      },
      absolutezero: {
        name: 'Absolute Zero',
        flavor: 'Even the molecules stopped thinking.',
        describe: () =>
          `Freeze ${b('always triggers')}; a frozen brick that shatters sets off an ${b('ice burst')} (radius 130, 120% attack damage).`,
      },
      resonator: {
        name: 'Resonance Coil',
        flavor: 'Let every gift linger a little.',
        describe: (lv) => `Power-up duration ${b('+' + pct(0.35 * lv))}.`,
      },
      capacitor: {
        name: 'Capacitor',
        flavor: 'One more charge. Just one more.',
        describe: (lv) => `Overdrive energy gained ${b('+' + pct(0.3 * lv))}.`,
      },
      recycler: {
        name: 'Recycler',
        flavor: 'There is no such thing as scrap.',
        describe: (lv) => `Crystal gain ${b('+' + pct(0.4 * lv))}.`,
      },
      calibration: {
        name: 'Calibration',
        flavor: "A hair's breadth, a world of difference.",
        describe: (lv) =>
          `The perfect-catch zone grows ${b('+' + pct(0.6 * lv))}, and a perfect catch charges ${b('+' + pct(0.25 * lv))} more.`,
      },
      antenna: {
        name: 'Surge Antenna',
        flavor: 'Good things find you first.',
        describe: (lv) =>
          `Power-up capsules come sooner: the gap between them shrinks by ${b(pct(1 - 1 / (1 + 0.5 * lv)))}.`,
      },
      adrenaline: {
        name: 'Adrenaline',
        flavor: 'Heart rate: one-eighty.',
        describe: (lv) =>
          `While any power-up is running, damage ${b('+' + pct(0.4 * lv))} and ball speed ${b('+' + pct(0.2 * lv))}.`,
      },
      trampoline: {
        name: 'Trampoline',
        flavor: 'The floor says: once more.',
        describe: (lv) =>
          `A ball that reaches the bottom ${b('bounces off the floor ' + lv + '×')} before it counts as lost.`,
      },
      evade: {
        name: 'Evade',
        flavor: 'A near miss.',
        describe: (lv) =>
          `A hit has a ${b(pct(0.2 * lv))} chance to be ${b('dodged')}: no shield lost, combo intact.`,
      },
      slowfield: {
        name: 'Slow Field',
        flavor: 'Let the world run half a beat late.',
        describe: (lv) => `The wall's descent and the bullets' speed ${b('−' + pct(0.15 * lv))}.`,
      },
      riposte: {
        name: 'Riposte',
        flavor: 'A gift returned in kind.',
        describe: (lv) =>
          `Blocking a shot at the paddle spends one ${b('riposte charge')} and bounces it back as a ${b('return ball')} (${b(pct(PARRY_DAMAGE))} attack damage). Charges cap at ${b(lv)}; one refills every ${PARRY_REFILL}s.`,
      },
      weakline: {
        name: 'Weak Line',
        flavor: 'Read the line first.',
        describe: (lv) =>
          `Every ${MARK_INTERVAL}s the densest brick row is marked ${b('vulnerable')} for 3s: damage to that row ${b('+' + pct(MARK_BONUS * lv))}. Where no wall stands, the line marks a character boss's lowest part instead.`,
      },
      laststand: {
        name: 'Last Stand',
        flavor: 'Less shield, more force.',
        describe: (lv) =>
          `Damage ${b('+' + pct(LAST_STAND_BONUS * lv))} per point of lost shield, counted for up to ${b(LAST_STAND_CAP)} points.`,
      },
      afterglow: {
        name: 'Afterglow',
        flavor: 'The embers still burn.',
        describe: () =>
          `When Overdrive runs out it releases a ${b('screen-wide shockwave')}: ${b('200%')} attack damage to every enemy — bricks and the boss alike.`,
      },
      thunderhead: {
        name: 'Thunderhead',
        flavor: 'There is always a cloud overhead.',
        describe: (lv) =>
          `Every 2.5s, lightning strikes the target nearest the warning line — brick or boss — for ${b(pct(3 * lv))} attack damage and sets off a ${b('lightning chain')} (${b(2 * lv)} jumps).`,
      },
      plague: {
        name: 'Corrosion Bloom',
        flavor: 'One corrodes, the row follows.',
        describe: () =>
          `A brick that shatters while ${b('corroded')} spreads its corrosion to every brick and boss part within ${b(110)}.`,
      },
      wildfire: {
        name: 'Wildfire',
        flavor: 'Once it catches, it does not stop.',
        describe: () =>
          `A brick that shatters while ${b('burning')} sets every brick and boss part within ${b(100)} alight.`,
      },
      prism: {
        name: 'Prism',
        flavor: 'One beam in, three out.',
        describe: () =>
          `A laser hit ${b('refracts')} sideways into the next target on each side — brick or boss (${b('50%')} attack damage).`,
      },
      rebound: {
        name: 'Rebound',
        flavor: 'Borrowed force charges the battery.',
        describe: () =>
          `Parried balls strike for ${b(pct(PARRY_REBOUND_DAMAGE))} attack damage, and each parry refunds ${b(pct(PARRY_REBOUND_ENERGY))} overdrive energy.`,
      },
      pinpoint: {
        name: 'Pinpoint',
        flavor: 'Where the wall broke, it breaks again.',
        describe: () =>
          `Mark refreshes also pin the ${b('column of the most recently shattered brick')} (half the row's bonus); bricks at the crossing take ${b('×' + MARK_CROSS_MULT)}.`,
      },
      twinresonance: {
        name: 'Twin Resonance',
        flavor: 'One capsule, twice the fun.',
        describe: () => `Every power-up also triggers ${b('a second, random power-up')} at 50% duration.`,
      },
      criticalmass: {
        name: 'Critical Mass',
        flavor: 'A chain that will not stop.',
        describe: () =>
          `Overdrive lasts ${b('0.5s')} longer for every ${b(5)} bricks shattered while it runs (at most ${b('6s')} longer).`,
      },
      breakpoint: {
        name: 'Breakpoint',
        flavor: 'One left is all it takes.',
        describe: () =>
          `At exactly one shield: damage ${b('×' + BREAKPOINT_MULT)}, overdrive gain ${b('×' + BREAKPOINT_OD_GAIN)}.`,
      },
      perpetuum: {
        name: 'Perpetuum',
        flavor: 'Conservation of energy? Never heard of it.',
        describe: () =>
          `While Overdrive runs, ${b('power-up countdowns pause')} (each power-up can be stretched to at most ${b('twice')} its length); while a power-up runs, Overdrive energy gained ${b('×3')}.`,
      },
      sync: {
        name: 'In Step',
        flavor: 'Let the companions move a little faster.',
        describe: (lv) => `Companion skill cooldown ${b('−' + pct(0.12 * lv))}.`,
      },
      syncsurge: {
        name: 'Join In',
        flavor: 'They are waiting for the word to go.',
        describe: (lv) => `Companion skill damage ${b('+' + pct(0.25 * lv))}.`,
      },
      syncfield: {
        name: 'Shared Stage',
        flavor: 'A bigger stage, a brighter light.',
        describe: (lv) =>
          `Companion skill area ${b('+' + pct(0.18 * lv))}: bursts, blooms, the arrow wave, and the song and blade widths all widen.`,
      },
    },
    buffs: {
      split: {
        name: 'Ball Split',
        desc: 'Every real ball in flight forks into two twins (70% damage). The twins leave when the power-up does.',
      },
      giant: {
        name: 'Giant',
        desc: 'Ball radius ×2.2, damage +60%.',
      },
      wide: {
        name: 'Wide',
        desc: 'Paddle width ×1.8.',
      },
      laser: {
        name: 'Laser Burst',
        desc: 'The paddle fires 3 extra lasers.',
      },
      magnet: {
        name: 'Super Magnet',
        desc: 'A strong field pulls falling balls and power-up capsules onto the paddle.',
      },
      ghost: {
        name: 'Phase',
        desc: 'Balls pass through bricks without bouncing; each pass banks +20% damage (resets on paddle touch).',
      },
      homing: {
        name: 'Seeker',
        desc: 'Balls steer hard: six locked strikes loaded each paddle return.',
      },
      rage: {
        name: 'Rage',
        desc: 'Damage ×2.',
      },
      aegis: {
        name: 'Barrier',
        desc: 'A barrier opens under the paddle and swallows every bullet.',
      },
      gold: {
        name: 'Crystal Rain',
        desc: 'Every brick drops crystals, at double value.',
      },
      deadeye: {
        name: 'Weak Point',
        desc: 'Crit chance 100%.',
      },
      blast: {
        name: 'Demolition',
        desc: 'Every brick shattered sets off an explosion.',
      },
      storm: {
        name: 'Elemental Storm',
        desc: 'Hits apply burn, corrosion and lightning, with a 35% chance of frost, setting off every elemental reaction.',
      },
      timestop: {
        name: 'Time Stop',
        desc: 'Everything hostile stands still; ball damage ×2.',
      },
      turbo: {
        name: 'Turbo',
        desc: 'Ball speed +40%, damage +40%.',
      },
      overcharge: {
        name: 'Overcharge',
        desc: 'Fills the Overdrive meter at once.',
        short: 'Meter full',
      },
      repair: {
        name: 'Repair',
        desc: 'Restores 1 shield at once.',
        short: 'Shield +1',
      },
    },
    difficulty: {
      standard: {
        name: 'Standard',
        detail: ['Sectors as designed'],
      },
      advanced: {
        name: 'Advanced',
        detail: ['Brick durability +15%', 'Descent speed +20%', '+1 row of bricks'],
      },
      hard: {
        name: 'Hard',
        detail: [
          'Brick durability +22%',
          'Descent speed +25%',
          '+2 rows of bricks',
          'Paddle −5%',
          'Barrages +10%',
          '4% eraser bricks',
        ],
      },
      nightmare: {
        name: 'Nightmare',
        detail: [
          'Brick durability +30%',
          'Descent speed +45%',
          '+3 rows of bricks',
          'Paddle −10%',
          'Ball speed −4%',
          'Barrages +10%',
          '7% eraser bricks',
        ],
      },
      abyss: {
        name: 'Abyss',
        detail: [
          'Brick durability +50%',
          'Descent speed +60%',
          '+4 rows of bricks',
          'Paddle −15%',
          'Ball speed −8%',
          'Barrages +40%',
          '10% eraser bricks',
          'Erases one surplus ball every 16s',
        ],
      },
    },
    starters: {
      starcore: {
        name: 'Star Core',
        desc: 'Breaking bricks speeds up charging. A full star travels straight up through bricks.',
      },
      crescent: {
        name: 'Crescent',
        desc: 'When both ends glow, catch a main ball for an arc. Slide as you catch for twin arcs.',
      },
      flarejet: {
        name: 'Flare Jet',
        desc: 'Sweep the flame fan across bricks. Catch main balls to recharge sooner.',
      },
      tidejet: {
        name: 'Tidal Jet',
        desc: 'Move the pulsing water jet to hit bricks and boost main balls upward.',
      },
      coalesce: {
        name: 'Coalesce',
        desc: 'Nearby main balls merge. After three hits or a short delay, they separate and scatter extra balls.',
      },
      blank: {
        name: 'Blank Slate',
        desc: 'Depart with no upgrades but 60 crystals in your pocket — the road you take is decided by every choice after this one.',
      },
      barrage: {
        name: 'Barrage',
        desc: 'Multiball Lv1 + Mitosis Lv1. The balls on screen will keep multiplying.',
      },
      battery: {
        name: 'Battery',
        desc: 'Laser Array Lv1 + Power Core Lv1. The paddle opens fire on its own.',
      },
      element: {
        name: 'Elemental',
        desc: 'Ignition Lv1 + Tesla Lv1. The reaction "Overload" is live from level one.',
      },
      bulwark: {
        name: 'Bulwark',
        desc: 'Phase Shield Lv1 + Wide Field Lv1. A wider paddle, one more chance.',
      },
      glacier: {
        name: 'Glacier',
        desc: 'Cryo Lv1 + Phase Pierce Lv1. Freeze it, then go straight through.',
      },
      chrono: {
        name: 'Chrono',
        desc: 'Slow Field Lv1 + Calibration Lv1. Let the world run half a beat slow.',
      },
      critical: {
        name: 'Critical',
        desc: 'Crit Matrix Lv1 + Calibration Lv1. Every bounce hunts for a weak spot.',
      },
      overdrive: {
        name: 'Overdrive',
        desc: 'Capacitor Lv1 + Charged Return Lv1. Raise Overdrive into your main engine.',
      },
      stasis: {
        name: 'Stasis',
        desc: __TOY__
          ? 'Temporal Stasis Lv1. The instant you press Space, the world holds still.'
          : 'Temporal Stasis Lv1. Every so often the world holds still on its own — and everything dealt while it does is doubled.',
      },
      melt: {
        name: 'Melt',
        desc: 'Ignition Lv1 + Cryo Lv1. The reaction "Melt" is live from level one.',
      },
      void: {
        name: 'Void',
        desc: 'Void Touch Lv1, plus 30 crystals. Space is unstable — that is your edge.',
      },
      orbital: {
        name: 'Orbital',
        desc: 'Orbital Lance Lv1. Orbital support pierces a column every 4 seconds.',
      },
      thunderhead: {
        name: 'Thunderhead',
        desc: 'Thunderhead Lv1. The cloud overhead fires for you.',
      },
      volt: {
        name: 'Voltage',
        desc: 'Tesla Lv1 + Capacitor Lv1. Lightning and Overdrive arrive together.',
      },
      mirror: {
        name: 'Mirror',
        desc: 'Mirror Verse Lv1. Every ball brings a shadow of itself.',
      },
      superconduct: {
        name: 'Superconduct',
        desc: 'Cryo Lv1 + Tesla Lv1. The reaction "Superconduct" is live from level one.',
      },
      venom: {
        name: 'Corrosion Blast',
        desc: 'Corrosive Lv1 + Ignition Lv1. The reaction "Corrosion Blast" is live from level one.',
      },
      wildcard: {
        name: 'Wildcard',
        desc: 'Hand-pick two of the common or rare upgrades before the first sector — you write your own opening.',
      },
    },
    chapters: [
      {
        places: [
          'Neon Blocks',
          'Data Speedway',
          'Holo Plaza',
          'Pulse Tower',
          'Quantum Station',
          'Mirror Tower',
          'Grid Hub',
          'Midnight Arcade',
        ],
      },
      {
        places: [
          'Lava Pipelines',
          'Corona Well',
          'Overload Furnace',
          'Hematite Belt',
          'Scorching Gallery',
          'Eruption Vent',
          'Ash Storage',
        ],
      },
      {
        places: [
          'Void Gallery',
          'Singularity Edge',
          'The Silent Sea',
          'Rift Depths',
          'Annihilation Fields',
          'Zero Space',
          'Dream Wreckage',
        ],
      },
      {
        places: [
          'Lantern Slope',
          'Moonlit Steps',
          'Maple Mountain Path',
          'Windchime Ferry',
          'Mossy Stone Path',
          'Deep Old Trail',
          'Night Maple Hill',
        ],
      },
      {
        places: [
          'Stone Stairway',
          'Chalk Tower',
          'Wind-worn Terrace',
          'Stone Bridge Way',
          'The Quiet Gallery',
          'Deep in the Stone City',
          'Overlook Platform',
        ],
      },
      {
        places: [
          'Blossom Path',
          'Vine Gallery',
          'Honeydew Terrace',
          'Windchime Trellis',
          'Petal Stair',
          'The Glasshouse',
          'Heart of the Bloom',
        ],
      },
      {
        places: [
          'Star-scar Hollow',
          'Wheat Margin',
          'Windmill Slope',
          'Fallen-star Path',
          'Nightfield Waystation',
          'Firefall Ramp',
          'Where She Fell',
        ],
      },
      {
        places: [
          'Fogbridge Walk',
          'Signal Beacon',
          'Thundercloud Belt',
          'Floating Pier',
          'Windway Glide',
          'Static Plain',
          'End of the Course',
        ],
      },
      {
        places: [
          'Cloudtop Stair',
          'Golden Forecourt',
          'Gate Colonnade',
          'Still-air Terrace',
          'Stair of Light',
          'Light Beyond the Gate',
          'The Sky Gate',
        ],
      },
      {
        places: [
          'Sunken-light Trench',
          'Still-water Corridor',
          'Abyss Stair',
          'Deep-sea Spring',
          'Current Belt',
          'Lantern Shoal',
          'Heart of the Sea',
        ],
      },
      {
        places: [
          'Tower Grounds',
          'Gear Gallery',
          'Windy Platform',
          'Pendulum Shaft',
          'Lightning-rod Deck',
          'Stilled Works',
          'Heart of the Clock',
        ],
      },
    ],
    mutators: {
      gravity: {
        name: 'Gravity Well',
        desc: 'Balls feel a downward pull; trajectories bend into arcs.',
      },
      rush: {
        name: 'Overpressure',
        desc: 'The wall sinks +50%. Ball speed +25%, damage +25%.',
      },
      regen: {
        name: 'Regenerating',
        desc: 'Bricks restore 2.5% health per second; status ailments suppress the regeneration.',
      },
      stealth: {
        name: 'Cloaked',
        desc: '40% of bricks are invisible until struck.',
      },
      flak: {
        name: 'Flak Zone',
        desc: 'Turrets fire barrages at the paddle. Intercept them; one past the bottom costs shield.',
      },
      gold: {
        name: 'Gold Rush',
        desc: 'Crystal drops ×2, and gold bricks everywhere.',
      },
    },
    bosses: {
      warden: {
        name: 'Warden-0',
        title: 'The watcher of Neon City',
      },
      solar: {
        name: 'Solar Heart',
        title: 'The furnace that never idles',
      },
      sovereign: {
        name: 'Void Sovereign',
        title: 'The throne at the bottom of the rift',
      },
      moon: {
        name: 'Moon Lantern',
        title: 'The night-light of the moonlit trail',
      },
      bastion: {
        name: 'Grey Watch',
        title: 'The watcher of the grey ridge',
      },
      isles: {
        name: 'Stardust Isles',
        title: 'The pillars adrift in the deep',
      },
    },
    reactions: {
      melt: {
        name: 'Melt',
        recipe: 'Frost + Flame',
        desc: 'The instant frost meets flame, deal 120% attack damage and melt the freeze.',
      },
      overload: {
        name: 'Overload',
        recipe: 'Flame + Shock',
        desc: 'Shock striking a burning brick sets off an explosion.',
      },
      superconduct: {
        name: 'Superconduct',
        recipe: 'Frost + Shock',
        desc: 'Shock striking a frozen brick: the chain jumps 2 extra times at 90% damage and spreads the freeze.',
      },
      venom: {
        name: 'Corrosion Blast',
        recipe: 'Corrode + Flame',
        desc: 'Flame detonates corroding bricks in a wide blast.',
      },
    },
    comboTiers: [
      'Running hot',
      'Blazing',
      'Radiant',
      'Ferocious',
      'Godlike',
      'Transcendent',
      'Cosmic',
      'Singular',
      'Beyond',
    ],
    rarity: {
      common: 'Common',
      rare: 'Rare',
      epic: 'Epic',
      legendary: 'Legendary',
      mythic: 'Mythic',
    },
    tags: {
      ball: 'Ball',
      paddle: 'Paddle',
      damage: 'Damage',
      fire: 'Flame',
      frost: 'Frost',
      shock: 'Shock',
      poison: 'Corrode',
      void: 'Void',
      explosion: 'Blast',
      laser: 'Laser',
      time: 'Time',
      greed: 'Greed',
      defense: 'Survival',
      overdrive: 'Overdrive',
      resonance: 'Resonance',
      companion: 'Companion',
    },
  },
  shop: {
    title: 'Stardust Shop',
    sub: 'Stardust is earned only by playing. Exchange it for protocols, supplies and skins, and make the next run start differently.',
    menuEntry: 'Stardust Shop',
    menuBadge: 'Affordable',
    giftBadge: 'First-run gift +250',
    stardustLine: '✦ {n}',
    wishLine: 'Wishlist · {name}: {n} to go',
    tabProtocols: 'Protocols',
    tabSupplies: 'Supplies',

    tabCompanions: 'Companions',
    tabSkins: 'Skins',
    tabProgress: 'Progress',
    buy: 'Exchange',
    owned: 'Owned',
    carried: 'Carried',
    carry: 'Carry',
    equip: 'Equip',
    equipped: 'Equipped',
    unequip: 'Remove',
    preview: 'Preview',
    previewTitle: 'Effect preview',
    previewClose: 'Close',
    wish: 'Add to wishlist',
    wished: 'Remove wish',
    slots: 'Carried {used}/{limit}',
    slotCost: 'Takes {n} loadout slots',
    gateRuns: 'Unlocks after {n} runs',
    gateClear: 'Unlocks after clearing the campaign',
    loadoutTitle: 'Supplies',

    companion: {
      seats: 'Companion seats {used}/{limit}',
      gateCompanions: 'Seat 2 opens with the third companion',
      unlockNote: 'Clear level {n} to carry her, or exchange for her here.',
      cleared: 'Joined on clear',
      auto: 'Auto',
      manual: 'Manual',
      autoTip: 'Throws on her own once charged, waiting a moment for a perfect catch or a parry.',
      manualTip:
        'Waits for you once charged: press E or tap her badge in play, and aim with where the paddle stands.',
      moveLeft: 'One turn earlier',
      moveRight: 'One turn later',
      rule: 'Each companion charges on her own, about 90 seconds to a cast; one ready never holds the others back.',
      self: 'Half effect against herself',
    },
    headstartEyebrow: 'HEAD START · OPENING SUPPLY',
    wildcardEyebrow: 'WILDCARD · YOUR OPENING',
    secondWindSub: 'Second Wind · shield restored by 2',
    earnedLine: 'Stardust +{n}',
    earnedRun: 'Run +{n}',
    earnedGift: 'First-run gift +{n}',
    earnedFirstUse: 'First use +{n}',
    earnedMilestone: 'Milestone +{n}',
    earnedDaily: 'Daily missions +{n}',
    earnedAchievements: 'Achievements +{n}',
    relicFound: 'Echo recovered: “{name}”',
    earnedHalved: 'Today\u2019s run stardust hit the cap; the rest pays half',
    progressLine: '{n} / {total} reached',
    progressNote:
      'Milestones settle on their own; first-use rewards pay the first time you take an upgrade. Stardust comes only from runs and stays on this device.',
    supply: {
      cache: { name: 'Crystal Cache', desc: 'Start with 40 more crystals.' },
      precharge: { name: 'Pre-Charge', desc: 'Every sector opens with half the Overdrive meter.' },
      spare: { name: 'Spare Shield', desc: 'Maximum shield +1.' },
      reroll: { name: 'Free Reroll', desc: 'The first reroll of every draft is free.' },
      headstart: { name: 'Head Start', desc: 'Take one extra upgrade before the first sector.' },
      secondwind: {
        name: 'Second Wind',
        desc: 'The first time the shield breaks, restore 2 shield (once per run).',
      },
      trial: 'Trial',
      trialOn: 'On trial',
    },
    skinGroup: { themes: 'Theme sets', ball: 'Ball skins', paddle: 'Paddle skins', bg: 'Backdrop theme' },
    skin: {
      classic: { name: 'Classic', desc: 'The stock white ball, untouched.' },
      startrail: { name: 'Startrail', desc: 'A cold cyan-white comet tail, like a star crossing the night.' },
      molten: { name: 'Molten', desc: 'Golden-orange radiance wrapped around the ball.' },
      aurora: { name: 'Aurora', desc: 'A cyan-violet gradient of glow and trail.' },
      deepspace: { name: 'Deepspace', desc: 'Deep-blue glow beneath a bright silver core.' },
      classicPaddle: { name: 'Classic paddle', desc: 'The stock cold-white paddle, untouched.' },
      emberfall: { name: 'Emberfall', desc: 'Paddle skin: a carbon-orange body still holding its warmth.' },
      frostline: { name: 'Frostline', desc: 'Paddle skin: an ice-blue steel body, cold as frost.' },
      duskveil: { name: 'Duskveil', desc: 'Paddle skin: dusk purple settling onto one paddle.' },
      neon: { name: 'Neon Arcade', desc: 'Backdrop theme: shifts every chapter\u2019s colours into neon.' },
      sakura_paddle: {
        name: 'Sakura Fan',
        desc: 'Paddle theme: a fan of pink light with blossom ribs at each end, shedding petals as it moves.',
      },
      sakura_ball: {
        name: 'Sakura Core',
        desc: 'Ball theme: a pink-white core in a pale halo, its trail turning to falling petals.',
      },
      sakura_bg: {
        name: 'Sakura Night Garden',
        desc: 'Backdrop theme: a garden under the moon, with far hills, stone lanterns, a small bridge and blossom coming down.',
      },
      ocean_paddle: {
        name: 'Tide Flow',
        desc: 'Paddle theme: water gathered into a bar of light, curling up at both ends and trailing bubbles.',
      },
      ocean_ball: {
        name: 'Abyss Crystal',
        desc: 'Ball theme: a glowing blue crystal inside a skin of water, leaving a trail of bubbles.',
      },
      ocean_bg: {
        name: 'Sunken Ruins',
        desc: 'Backdrop theme: ancient ruins asleep in shafts of daylight, with coral and weed.',
      },
      forest_paddle: {
        name: 'Verdant Bough',
        desc: 'Paddle theme: a bending bough with leaves along its sides and a life gem at its heart.',
      },
      forest_ball: {
        name: 'Life Gem',
        desc: 'Ball theme: a green gem with energy flowing inside, fireflies in its wake.',
      },
      forest_bg: {
        name: 'Verdant Forest',
        desc: 'Backdrop theme: old trees, vines and a waterfall, sun through the leaves, fireflies adrift.',
      },
      wasteland_paddle: {
        name: 'Rust Girder',
        desc: 'Paddle theme: a rust-streaked steel beam with hex nuts at both ends and a gear that rolls as you move, kicking up dust.',
      },
      wasteland_ball: {
        name: 'Gear Core',
        desc: 'Ball theme: a toothed steel ring around a white-hot core, shedding sparks.',
      },
      wasteland_bg: {
        name: 'Dusk Badlands',
        desc: 'Backdrop theme: cracked earth and mesas under a setting sun, poles running to the horizon, a wind pump still turning.',
      },
      cloudsea_paddle: {
        name: 'Prism Wings',
        desc: 'Paddle theme: thin wings of shifting light spread from both sides of the paddle, fanning out on a catch and shedding little rainbow bubbles.',
      },
      cloudsea_ball: {
        name: 'Gold-Ringed Orb',
        desc: 'Ball theme: a gold-white orb with a thin blue ring, three small beads of light going round it, rainbow bubbles in its wake.',
      },
      cloudsea_bg: {
        name: 'Cloud Sea Ruins',
        desc: 'Backdrop theme: clear sky over a sea of cloud, white stone columns among the clouds and a great tree reaching for the light, gold leaves drifting down.',
      },
      plume_paddle: {
        name: 'White Wings',
        desc: 'Paddle theme: a pair of white wings spread from the middle, feather tips blushed pink. A landing fans them out and sheds a few feathers.',
      },
      plume_ball: {
        name: 'Round Melon',
        desc: 'Ball theme: a round melon in dark green stripes, glowing softly, with small feathers behind it.',
      },
      plume_bg: {
        name: 'Summer Sky',
        desc: 'Backdrop theme: a summer sky over a little town. White clouds drift by, a great tree on a hill and a melon patch stand to either side, and white feathers keep coming down.',
      },

      valor_paddle: {
        name: 'Cut-Corner Plate',
        desc: 'Paddle theme: an ivory plate with all four corners cut, edged in red, and a mint diamond at its heart that lights and grows when a ball lands.',
      },
      valor_ball: {
        name: 'Diamond Ring Core',
        desc: 'Ball theme: a red diamond ring turning slowly about a white-hot core, shedding red motes behind it.',
      },
      valor_bg: {
        name: 'Deep Blue Stage',
        desc: 'Backdrop theme: a deep blue stage with slanted red plates. Stand lights come and go, a floor grid runs back to a red line far off, and streaks cross both sides.',
      },
      gilded_paddle: {
        name: 'Gilded Obsidian',
        desc: 'Paddle theme: an obsidian plate edged in gold, two corners cut on the diagonal, a crimson gem at its heart that breaks into gold light when a ball lands.',
      },
      gilded_ball: {
        name: 'Gilded Gem Core',
        desc: 'Ball theme: a gold gem turning slowly about a white-hot core, with a thin crimson ring turning the other way outside it.',
      },
      gilded_bg: {
        name: 'Gilded Gala',
        desc: 'Backdrop theme: gold rays turn slowly from high overhead in a black and gold night. Laurel branches rise on the left, a gold medallion stands on the right, and a gold grid runs back over the crimson carpet.',
      },
      neon_paddle: {
        name: 'Split-Frame Plate',
        desc: 'Paddle theme: a black plate, cyan along its left edge and pink along its right, each side set a little off as a picture out of frame is, with a lemon zigzag through it.',
      },
      neon_ball: {
        name: 'Pixel Core',
        desc: 'Ball theme: clusters of pink and cyan squares turning out of step about a white-hot core, shedding pink motes behind it.',
      },
      neon_bg: {
        name: 'Neon Night City',
        desc: 'Backdrop theme: a neon night city of blocks and lit windows. A banded sun sets behind the skyline, a cyan grid runs back to a pink line, and bars slip out of place now and then.',
      },
      twinfall_paddle: {
        name: 'Gilded Bough',
        desc: 'Paddle theme: a dark moss bough edged in green, a thread of gold running along inside it. Leaf buds light as the flow passes, and the whole vein flares on a catch.',
      },
      twinfall_ball: {
        name: 'Azure World',
        desc: 'Ball theme: cloud drifting over a deep blue sea, its land and its rim of air plainly seen, turning slowly.',
      },
      twinfall_bg: {
        name: 'Two Worlds at Dusk',
        desc: 'Backdrop theme: two planets close in from either horizon and touch in a burst of starlight, the seam runs gold-red, and the joined world settles into violet cracks. A great tree and a white tower stand in the columns.',
      },
      snowlight_paddle: {
        name: 'Peppermint Cane',
        desc: 'Paddle theme: a stick of peppermint in red and white stripes with a ridge of snow along its top. The stripes slide a little on a catch, and a sparkle lights at either end.',
      },
      snowlight_ball: {
        name: 'Peppermint Swirl',
        desc: 'Ball theme: a round white mint with arms of red winding out from its middle, turning slowly as it flies.',
      },
      snowlight_bg: {
        name: 'Aurora Snowfall',
        desc: 'Backdrop theme: an aurora and the stars drift across the night. Below snowy peaks a few warm lamps show along the woods, a spruce strung with lights stands in the left column, and a wreath with bells swings gently in the right.',
      },
    },
    theme: {
      buySet: 'Exchange set',
      complete: 'Finish the set',
      wear: 'Wear the set',
      worn: 'Set worn',
      part: { paddle: 'Paddle', ball: 'Ball', bg: 'Backdrop' },
      sakura: {
        name: 'Sakura Fantasy',
        desc: 'A garden of night blossom in pink and violet: the Sakura Fan, the Sakura Core and a full moon.',
      },
      ocean: {
        name: 'Ocean Fantasy',
        desc: 'A dream of the sea floor in blue and teal: Tide Flow, the Abyss Crystal and a sunken ruin.',
      },
      forest: {
        name: 'Forest Fantasy',
        desc: 'A healing wood in green: the Verdant Bough, the Life Gem and a glade full of light.',
      },
      wasteland: {
        name: 'Rust Wasteland',
        desc: 'An orange-red dusk over the badlands: a rusted girder, a gear core and mesas in the last light.',
      },
      cloudsea: {
        name: 'Skyborne Ruins',
        desc: 'A clear sky in blue and gold above the clouds: Prism Wings, the Gold-Ringed Orb and white stone ruins on the cloud sea.',
      },
      plume: {
        name: 'Feathered Sky',
        desc: 'A blue and white summer sky: white wings, a round melon and a great tree on a hill, with white feathers drifting down.',
      },

      valor: {
        name: 'Crimson Arena',
        desc: 'Deep blue stands with slanted red plates and fine ivory lines: the Cut-Corner Plate, the Diamond Ring Core, and stand lights coming and going.',
      },
      gilded: {
        name: 'Gilded Night',
        desc: 'A night of celebration in black, gold and crimson: the Gilded Obsidian, the Gilded Gem Core, and gold dust drifting in the light.',
      },
      neon: {
        name: 'Glitch Neon',
        desc: 'A neon night that has dropped a frame: pink and cyan outlines set apart, a pixel core, city windows and a banded sun.',
      },
      twinfall: {
        name: 'Duskfall',
        desc: 'A dusk of twin worlds: a great tree and a white tower stand in the columns, two azure planets touch in a burst of starlight, and the joined land cracks with gold-red light.',
      },
      snowlight: {
        name: 'Snowlight Eve',
        desc: 'A night of snow under an aurora: a spruce strung with coloured lamps glows warm, a wreath of pine hangs with bells, and a few lights burn along the woods under the snowy range as the snow comes down.',
      },
    },
    ms: {
      perfect: 'First perfect catch｜Return a ball dead-centre on the paddle',
      capsule: 'First capsule caught｜Capsules are caught with the paddle',
      overdrive: 'First Overdrive released｜Press Space or click when the meter is full',
      reaction: 'First reaction triggered｜Own two elements and it unlocks itself',
      boss: 'First BOSS down｜The chapter-ending boss',
      flawless: 'Flawless sector｜Clear a whole sector without taking a hit',
      swift: 'Swift clear｜Clear a sector within 20 seconds',
      styles: 'Try a different build｜Finish a campaign with each of the four starting protocols',
      win1: 'First win｜Win any run',
      win5: 'Finding the groove｜Win 5 runs in total',
      win15: 'Seasoned｜Win 15 runs in total',
      'diff-standard': 'Standard clear｜Finish the campaign on Standard',
      'diff-advanced': 'Advanced clear｜Finish the campaign on Advanced',
      'diff-hard': 'Hard clear｜Finish the campaign on Hard',
      'diff-nightmare': 'Nightmare clear｜Finish the campaign on Nightmare',
      'diff-abyss': 'Abyss clear｜Finish the campaign on Abyss',
      end10: 'Endless · sector 10｜Reach sector 10 in Endless',
      end15: 'Endless · sector 15｜Reach sector 15 in Endless',
      end20: 'Endless · sector 20｜Reach sector 20 in Endless',
      end30: 'Endless · sector 30｜Reach sector 30 in Endless',
      end50: 'Endless · sector 50｜Reach sector 50 in Endless',
      sw10: 'Swarm · Wave 10｜Reach wave 10 in the swarm',
      sw20: 'Swarm · Wave 20｜Reach wave 20 in the swarm',
      sw30: 'Swarm · Wave 30｜Reach wave 30 in the swarm',
      combo100: 'Combo 100｜Reach a 100 combo in one run',
      combo300: 'Combo 300｜Reach a 300 combo in one run',
      combo1000: 'Combo 1000｜Reach a 1000 combo in one run',
      runs10: '10 runs｜Finish 10 runs in total',
      runs30: '30 runs｜Finish 30 runs in total',
      runs100: '100 runs｜Finish 100 runs in total',
      runs300: '300 runs｜Finish 300 runs in total',
      bricks1k: '1,000 shattered｜Shatter 1,000 bricks in total',
      bricks10k: '10,000 shattered｜Shatter 10,000 bricks in total',
      bricks100k: '100,000 shattered｜Shatter 100,000 bricks in total',
    },
    daily: {
      kills: 'Shatter {n} bricks',
      perfects: 'Land {n} perfect catches',
      overdrives: 'Release {n} Overdrives',
      reactions: 'Trigger {n} elemental reactions',
      bosses: 'Defeat {n} BOSS',
      flawless: 'Clear {n} sectors without a scratch',
      swift: 'Make {n} swift clears',
      runs: 'Finish {n} runs',
      win: 'Win {n} campaign runs',
      combo: 'Reach a combo of {n} in one run',
      casts: 'Cast companion skills {n} times',
    },
    achTitle: 'Achievements',
    achMaxed: 'Every tier done',
    achNext: '{v} now · next tier at {at}',
    ach: {
      parryRun: 'Swift Return｜Balls parried back in a single run',
      blockRun: 'Firm Ground｜Perfect blocks in a single run',
      overdriveRun: 'Overdrive Pulse｜Overdrives released in a single run',
      perfectRun: 'Sure Hands｜Perfect catches in a single run',
      flawlessRun: 'Spotless｜Sectors cleared unhit in a single run',
      bossRun: 'Unbroken Streak｜Bosses beaten in a single run',
      bricks: 'Shatterbound｜Bricks shattered, lifetime total',
      reactions: 'Element Scholar｜Elemental reactions triggered, lifetime total',
      perfects: 'Practice of Light｜Perfect catches, lifetime total',
      bosses: 'The Ledger｜Bosses beaten, lifetime total',
      runs: 'Old Ferryman｜Runs completed, lifetime total',
      depth: 'Far Descent｜Deepest endless run reached',
      swarmRun: 'Holding the Line｜Waves reached in a single swarm run',
      codex: 'Naturalist｜Upgrade kinds discovered in the codex',
      collection: 'The Shelf｜Skins, supplies and protocols owned',
      companions: 'Fellow Travelers｜Companions owned',
      alltier: 'Five Tiers Conquered｜A campaign clear on every difficulty tier',
    },
    dailyTitle: 'Daily missions',
    dailyNote: 'Three missions a day: they settle as you finish them and reset tomorrow.',
  },
};
