/** Recipes use actual cards, never collection ownership or temporary capsule effects. */
export const FUSIONS = [
  { id: 'network', pair: ['shock', 'split'], color: 0x63e3ff },
  { id: 'twins', pair: ['mirror', 'bigball'], color: 0xff96db },
  { id: 'crystal', pair: ['frost', 'laser'], color: 0x86ffdd },
  { id: 'delay', pair: ['timestop', 'explosive'], color: 0xffcf72 },
  { id: 'fireworks', pair: ['recursion', 'supernova'], color: 0xff9263 },
  { id: 'collapse', pair: ['eventhorizon', 'supernova'], color: 0xbb98ff },
] as const;

export type Fusion = (typeof FUSIONS)[number];
export type FusionId = Fusion['id'];

export function matchingFusions(levels: Record<string, number>): Fusion[] {
  return FUSIONS.filter((f) => f.pair.every((id) => levels[id] > 0));
}

export function completesFusion(levels: Record<string, number>, id: string): Fusion | undefined {
  if (levels[id]) return;
  return FUSIONS.find(({ pair: [a, b] }) => (id === a && levels[b] > 0) || (id === b && levels[a] > 0));
}

export const TRICK_COLORS = { pierce: 0xffd267, fan: 0x56ffe0, spin: 0xfe88db } as const;
export type TrickKind = keyof typeof TRICK_COLORS;
export const TRICK_CENTER = 0.34;
export const FAN_STEP = 0.18;

/** Share the preview and the simulation's exact thresholds. */
export function trickKind(offset: number, paddleVx: number): TrickKind {
  if (Math.abs(paddleVx) >= 900) return 'spin';
  return Math.abs(offset) <= TRICK_CENTER ? 'pierce' : 'fan';
}

export function trickAngle(kind: TrickKind, offset: number, paddleVx: number): number {
  if (kind === 'spin') return Math.sign(paddleVx) * 0.36;
  if (kind === 'fan') return Math.sign(offset) * (0.22 + 0.54 * Math.abs(offset));
  return 0;
}
