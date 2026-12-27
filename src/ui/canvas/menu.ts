/**
 * The main menu, as a widget tree.
 *
 * Mirrors the DOM menu (`index.html` `#screen-menu`) in structure — logo block, the eight
 * entries with their numbered indices and English captions, and the footer line of records and
 * 星尘 — and, as far as a canvas can, in its metrics: every size below is the CSS rule it
 * comes from (`styles.css` "main menu"), evaluated for a narrow host, so the two menus land on
 * the same pixels at the same viewport. Pure view: every string arrives ready-formatted (i18n
 * keys resolved, numbers formatted), and every action is a callback the host wires to its own
 * navigation, exactly like `UiActions` on the DOM side.
 *
 * The whole block — footer included — centres in the viewport and scrolls as one unit when the
 * viewport is short, the way the DOM's `.menu` does inside its scrolling `.screen`.
 */

import { t } from '../../core/i18n';
import { APP_VERSION } from '../../core/version';
import { labLink, type LabLinkModel } from './lablink';
import type { TextMeasurer } from './text';
import { uniformMeasurer } from './text';
import { rgba } from './theme';
import {
  BTN_LINE,
  button,
  label,
  layoutWidget,
  panel,
  paragraph,
  row,
  scroll,
  spacer,
  type GlitchFrame,
  type Widget,
} from './widgets';

export interface MenuModel {
  /** The footer records line, ready to show (`menu.recordsEmpty` when nothing yet). */
  recordsText: string;
  /** The formatted 星尘 line; empty on a brand-new player (the DOM hides it too). */
  stardustText: string;
  /** The wishlist nudge line, or null when there is nothing to nudge. */
  wishText: string | null;
  /** The shop entry's trailing badge (first gift, affordable items), or null for none. */
  badgeText: string | null;
  /** The daily entry's trailing badge (today's settled best), or null while the day is due. */
  dailyBadge: string | null;
  /** The season ladder's countdown (plus the settled payout), always present. */
  seasonText: string;
  /**
   * Whether the WeChat game club (游戏圈) entry joins the list: only once its `openlink` is
   * configured (see `src/wechat/gameclub.ts`); the DOM menu never shows one.
   */
  showClub: boolean;
  /** The build lab's launch link under the tagline (the DOM `#menu-research`); null hides the row. */
  research: LabLinkModel | null;
  /** The 融合场 entry's star count (`#arc-count`), shown beside the link. */
  arcadeCount: string | null;
  /** The footer's day-missions shortcut (`#menu-missions`), or null for none. */
  missionsText: string | null;
}

export interface MenuActions {
  campaign(): void;
  endless(): void;
  /** 「每日挑战」: today's seeded endless run (scored once a day, practice afterwards). */
  daily(): void;
  shop(): void;
  tutorial(): void;
  codex(): void;
  history(): void;
  cloud(): void;
  /** The game club entry — WeChat only, and only when `showClub` let it into the list. */
  club(): void;
  settings(): void;
  /** The release notes, from the version link under the footer. */
  changelog(): void;
  /** Into the build lab (流派研究), from the launch link under the tagline. */
  research(): void;
  /** Into the 融合场, from the entry beside the link. */
  arcade(): void;
  /** Today's missions, from the footer's shortcut. */
  missions(): void;
}

/** The entries' English captions; shared by all four languages, same as the DOM build. */
const CAPTIONS = {
  campaign: 'CAMPAIGN · 55 SECTORS',
  endless: 'ENDLESS',
  daily: 'DAILY RUN',
  shop: 'STARDUST SHOP',
  tutorial: 'TUTORIAL',
  codex: 'CODEX',
  history: 'RECORDS',
  cloud: 'CLOUD BOARD',
  club: 'COMMUNITY',
  settings: 'SETTINGS',
} as const;

/** The DOM `max-width: 740px` block: where the launch row tightens to a phone's spacing. */
const LAUNCH_PHONE_MAX = 740;
/**
 * The DOM's phone block (`max-width: 699px and max-height: 900px`), which arrived with the
 * launch row: there the entries give up their captions and close their padding, the room the
 * launch row and the missions shortcut take out of a phone's one screen.
 */
const PHONE_MENU_MAX = 699;
const PHONE_MENU_H = 900;
/**
 * A caption-less entry's touch floor. The DOM's phone rows run 27–34px; the kit's 44 is the
 * floor for a lone button, which a list of ten cannot give back on one screen.
 */
const ENTRY_BARE_MIN_H = 32;
/** The `.arc-entry` beside the link: the gold its title and count wear. */
const ARCADE_GOLD = 0xffd24a;

/** CSS `clamp(min, value, max)`. */
const clamp = (lo: number, value: number, hi: number): number => Math.max(lo, Math.min(hi, value));

/** The screen's own bottom padding under the block (the DOM `.screen`'s 24px). */
const SCREEN_PAD = 24;

/**
 * Builds the menu tree for a surface `width` px wide and `height` px tall (the latter measured
 * below the notch inset, which the caller already subtracts). The returned root is laid out to
 * exactly that frame; hand it straight to `CanvasUi.setTree`. `m` is the measuring text source —
 * pass the surface so the viewport fit uses the real font metrics. `glitch` is the hero's glitch
 * state for this frame (see `widgets` `GlitchFrame`); null or an all-null frame draws the plain
 * hero.
 */
export function menuTree(
  actions: MenuActions,
  model: MenuModel,
  width: number,
  height: number,
  m: TextMeasurer = uniformMeasurer(1),
  glitch: GlitchFrame | null = null,
): Widget {
  // ── the narrow layout's numbers, each its CSS rule evaluated for this viewport ──
  // `.menu-list { width: min(390px, 88vw) }`: the column every piece below is centred in.
  const columnW = Math.min(390, width * 0.88);
  // A phone (the DOM's 699×900 block, over its `max-width: 699px` one): the entries drop their
  // captions and close their padding, the list and its label take the narrow block's smaller
  // clamps, and the hero its 9.5vh one — the room the launch row and the missions shortcut take
  // out of a phone's one screen. A wider or taller host keeps the captions while they fit.
  const phone = width <= PHONE_MENU_MAX && height <= PHONE_MENU_H;
  const logoSize = phone
    ? clamp(42, height * 0.095, 78)
    : clamp(52, Math.min(height * 0.14, width * 0.19), 150); // .logo-cn
  const enSize = clamp(11, height * 0.02, 20); // .logo-en
  const enGap = clamp(4, height * 0.01, 8); // .logo-en margin-top
  const tagSize = clamp(11, height * 0.017, 14); // .logo-tag
  const tagGap = clamp(6, height * 0.012, 12); // .logo-tag margin-top
  const listGap = phone ? clamp(4, height * 0.008, 8) : clamp(5, height * 0.01, 10); // .menu-list gap
  const listTop = phone ? clamp(8, height * 0.016, 18) : clamp(12, height * 0.03, 34); // margin-top
  const padV = clamp(7, height * 0.013, 12); // .menu-item padding
  const padH = clamp(14, width * 0.02, 20);
  const labelSize = phone ? clamp(13, height * 0.02, 18) : clamp(14, height * 0.022, 19); // .menu-label
  const footTop = phone ? clamp(6, height * 0.014, 16) : clamp(10, height * 0.026, 30); // .menu-foot
  // Small phones in portrait (the DOM's `max-height: 760px` rule, read on the height below the
  // status bar): the entries tighten and the list closes up. Between that rule's floor and the
  // phone block's ceiling the captions stay while they fit — the DOM drops them there for a
  // browser's chrome, which this viewport does not carry — and go only on a host too short for
  // them (the DOM's sideways-phone rule).
  const compact = height <= 760;
  const bare = height <= 640;
  const itemPadV = phone ? clamp(4, height * 0.0072, 7) : compact ? 6 : padV;
  const itemPadH = compact ? 12 : padH;
  // The entries' own vertical padding joins the margins as a compressible line: with nine
  // entries (the daily joined the list), a phone that eight fit can only find the ninth's
  // room inside the padding — the DOM's small-screen tightening, made continuous here.
  const PAD_MARGIN: [number, number] = [4, itemPadV];
  const itemLabel = compact ? 13.5 : labelSize;
  const gap = compact ? 4 : listGap;
  const listMargin = compact ? 10 : listTop;
  const footMargin = compact ? 8 : footTop;
  // `.lab-launch { margin-top: clamp(12px, 3.6vh, 32px) }`, 10px on a phone.
  const launchPhone = width <= LAUNCH_PHONE_MAX;
  const launchTop = launchPhone ? 10 : clamp(12, height * 0.036, 32);

  // The margins between the parts, as [min, full]: when the block would overflow a phone by
  // less than their whole range, they give way together before the block is allowed to scroll.
  const MARGINS = {
    en: [4, enGap],
    tag: [4, compact ? 4 : tagGap],
    list: [8, listMargin],
    foot: [6, footMargin],
    pad: PAD_MARGIN,
  } as const;
  type Margins = Record<keyof typeof MARGINS, number>;
  const full: Margins = {
    en: enGap,
    tag: compact ? 4 : tagGap,
    list: listMargin,
    foot: footMargin,
    pad: PAD_MARGIN[1],
  };
  const least: Margins = {
    en: MARGINS.en[0],
    tag: MARGINS.tag[0],
    list: MARGINS.list[0],
    foot: MARGINS.foot[0],
    pad: MARGINS.pad[0],
  };

  const build = (g: Margins): Widget => {
    // The DOM hero: white → accent → blue vertical gradient clipped to its 0.95 line box, wide
    // tracking, and a 30px accent halo (`drop-shadow`); the EN word glows the same way at 18px.
    const head = panel(
      [
        label('碎界', {
          size: logoSize,
          weight: '900',
          align: 'center',
          spacing: logoSize * 0.14,
          gradient: ['#ffffff', '#27e0ff', '#5a86ff'],
          gradientSpan: logoSize * 0.95,
          lineHeight: 0.95,
          glow: 'rgba(39, 224, 255, 0.5)',
          glowBlur: 30,
          glitch: glitch ?? undefined,
        }),
        spacer(g.en),
        label('SHATTERVERSE', {
          size: enSize,
          color: 'accent',
          weight: '700',
          align: 'center',
          spacing: enSize * 0.8,
          lineHeight: 1.5,
          glow: 'rgba(39, 224, 255, 0.7)',
          glowBlur: 18,
        }),
        spacer(g.tag),
        label(t('menu.tagline'), {
          size: tagSize,
          color: 'inkDim',
          align: 'center',
          spacing: tagSize * 0.22,
          lineHeight: 1.5,
        }),
        // The launch row under the tagline (`.lab-launch`): the lab's link stretched to the
        // column, the 融合场 entry at its right — its title over its star count, in the gold.
        ...(model.research
          ? [
              spacer(launchTop),
              row(
                [
                  labLink(model.research, actions.research, { compact: launchPhone }),
                  ...(model.arcadeCount !== null
                    ? [
                        panel(
                          [
                            label(t('arcade.title'), {
                              size: launchPhone ? 13 : 14,
                              weight: '700',
                              colorOverride: rgba(ARCADE_GOLD, 1),
                              align: 'center',
                              lineHeight: 1.35,
                            }),
                            label(model.arcadeCount, {
                              size: 12,
                              colorOverride: rgba(ARCADE_GOLD, 1),
                              align: 'center',
                              lineHeight: 1.35,
                            }),
                          ],
                          {
                            paddingX: launchPhone ? 8 : 10,
                            paddingY: launchPhone ? 5 : 6,
                            gap: 2,
                            fit: true,
                            centre: true,
                            onTap: actions.arcade,
                            box: {
                              gradient: ['#3a2935', '#19192e'],
                              gradientDeg: 135,
                              stroke: 'rgba(255, 207, 104, 0.38)',
                              strokeW: 1,
                              radius: 5,
                            },
                          },
                        ),
                      ]
                    : []),
                ],
                { gap: 7, align: 'start' },
              ),
            ]
          : []),
      ],
      { padding: 0, gap: 0, bg: false, stroke: false },
    );

    // The entries in list order — the club slots in after the cloud board (the online pair)
    // once its openlink exists, so settings keeps the closing slot either way.
    const entries: Widget[] = [
      entry('01', t('menu.campaign'), CAPTIONS.campaign, actions.campaign, null, g.pad),
      entry('02', t('menu.endless'), CAPTIONS.endless, actions.endless, null, g.pad),
      entry('03', t('shop.menuEntry'), CAPTIONS.shop, actions.shop, model.badgeText, g.pad),
      // The daily challenge: the badge reads the settled day's best (due days show none —
      // an empty row is the invitation, the DOM menu's same rule).
      entry('04', t('menu.daily'), CAPTIONS.daily, actions.daily, model.dailyBadge, g.pad),
      entry('05', t('menu.tutorial'), CAPTIONS.tutorial, actions.tutorial, null, g.pad),
      entry('06', t('menu.codex'), CAPTIONS.codex, actions.codex, null, g.pad),
      entry('07', t('menu.history'), CAPTIONS.history, actions.history, null, g.pad),
      entry('08', t('menu.cloud'), CAPTIONS.cloud, actions.cloud, null, g.pad),
    ];
    if (model.showClub)
      entries.push(entry('09', t('menu.club'), CAPTIONS.club, actions.club, null, g.pad));
    entries.push(
      entry(
        model.showClub ? '10' : '09',
        t('menu.settings'),
        CAPTIONS.settings,
        actions.settings,
        null,
        g.pad,
      ),
    );
    const list = panel(entries, { padding: 0, gap, bg: false, stroke: false });

    // The footer (`.menu-foot`, narrow): the records line centred, an optional wishlist nudge,
    // and one closing row — the version link as its corner pill, the season countdown and the
    // 星尘 balance after it. (The DOM pins the link over the footer's corner; a canvas has no
    // fixed pieces inside a scrolling block, and sharing the row keeps every line clear of it.
    // The row wraps, so a long settled-payout line drops under the pill instead of running off.)
    const tail: Widget[] = [versionLink(actions.changelog), spacer(4)];
    tail.push(label(model.seasonText, { size: 12, color: 'inkDim', lineHeight: 1.5 }));
    if (model.stardustText !== '')
      tail.push(label(model.stardustText, { size: 15, color: 'gold', weight: '600' }));
    // `#menu-missions`: today's missions in the gold, a quiet button that opens the shop's
    // progress tab; it leads the footer (the DOM puts it above the records line).
    const footRows: Widget[] = [];
    if (model.missionsText !== null)
      footRows.push(
        row(
          [
            panel([label(model.missionsText, { size: 12.5, weight: '700', color: 'gold', lineHeight: 1.4 })], {
              paddingX: 8,
              paddingY: 4,
              gap: 0,
              fit: true,
              bg: false,
              stroke: false,
              onTap: actions.missions,
            }),
          ],
          { gap: 0, justify: 'center' },
        ),
      );
    footRows.push(paragraph(model.recordsText, { size: 12, color: 'inkDim', align: 'center' }));
    if (model.wishText !== null)
      footRows.push(paragraph(model.wishText, { size: 12.5, color: 'inkDim', align: 'center' }));
    footRows.push(row(tail, { gap: 10, align: 'center', wrap: true, justify: 'center' }));
    const foot = panel(footRows, { padding: 0, gap: 4, bg: false, stroke: false });

    return panel([head, spacer(g.list), list, spacer(g.foot), foot], {
      padding: 0,
      paddingX: (width - columnW) / 2,
      gap: 0,
      bg: false,
      stroke: false,
    });
  };

  // The block centres in the viewport (`.menu`'s `justify-content: center`); taller than the
  // viewport, it scrolls as one unit. Its height is linear in the four margins, so a small
  // overflow is solved for exactly: the margins settle wherever the block just fits, and only a
  // block that overflows even at their least is left to scroll.
  const viewport = Math.max(120, height - SCREEN_PAD);
  const measure = (g: Margins): number => layoutWidget(build(g), 0, 0, width, m);
  const atFull = measure(full);
  const atLeast = measure(least);
  let g: Margins = full;
  if (atFull > viewport) {
    const slack = atFull - atLeast;
    const k = slack > 0 ? Math.max(0, Math.min(1, (viewport - atLeast) / slack)) : 0;
    g = {
      en: MARGINS.en[0] + (full.en - MARGINS.en[0]) * k,
      tag: MARGINS.tag[0] + (full.tag - MARGINS.tag[0]) * k,
      list: MARGINS.list[0] + (full.list - MARGINS.list[0]) * k,
      foot: MARGINS.foot[0] + (full.foot - MARGINS.foot[0]) * k,
      pad: MARGINS.pad[0] + (full.pad - MARGINS.pad[0]) * k,
    };
  }
  const block = build(g);
  layoutWidget(block, 0, 0, width, m);
  const top = Math.max(0, (viewport - block.h) / 2);
  const root = panel([spacer(top), scroll(block, Math.min(viewport, block.h))], {
    padding: 0,
    gap: 0,
    bg: false,
    stroke: false,
  });
  layoutWidget(root, 0, 0, width, m);
  return root;

  function entry(
    index: string,
    text: string,
    caption: string,
    onTap: () => void,
    badge: string | null,
    padV: number,
  ): Widget {
    // `.menu-item`: a hairline of white at 12%, the navy fill at 66%, the full-ink label at 700
    // with 0.06em tracking, and a 10px caption in the faint ink at 0.3em.
    const shown = bare || phone ? undefined : caption;
    return button(text, onTap, {
      size: itemLabel,
      paddingH: itemPadH,
      ...(shown !== undefined
        ? { sub: shown, paddingV: padV }
        : {
            // Without its caption the entry is a single-line `.btn`: its line box between two
            // paddings, the DOM's `.menu-item` with its `em` hidden, floored as a touch row.
            padV: Math.max(padV, (ENTRY_BARE_MIN_H - itemLabel * BTN_LINE) / 2),
          }),
      subSize: 10,
      subColor: 'inkFaint',
      subSpacing: 3,
      letterSpacing: itemLabel * 0.06,
      badge: badge ?? undefined,
      index,
      chamfer: true,
      stretch: true,
      fillOverride: 'rgba(10, 14, 32, 0.66)',
      strokeOverride: 'rgba(255, 255, 255, 0.12)',
      textColor: 'ink',
    });
  }
}

/**
 * The version link (`.menu-version`): a glass pill with the version tag in the accent and the
 * 「更新日志」 label in the faint ink. Its row sizes it to its content.
 */
function versionLink(onTap: () => void): Widget {
  return panel(
    [
      row(
        [
          // The tag is drawn bold (the DOM's 700 mono) but measured at 400; the extra keeps
          // its last glyph clear of the label.
          label(`v${APP_VERSION}`, { size: 12, color: 'accent', weight: '700', lineHeight: 1.5 }),
          spacer(14),
          label(t('changelog.menuLabel'), {
            size: 12,
            color: 'inkFaint',
            spacing: 0.96,
            lineHeight: 1.5,
          }),
        ],
        { gap: 0 },
      ),
    ],
    {
      padding: 8,
      paddingX: 16,
      gap: 0,
      fit: true,
      pill: true,
      fillOverride: 'rgba(5, 6, 15, 0.6)',
      strokeOverride: 'rgba(255, 255, 255, 0.1)',
      onTap,
    },
  );
}

/** A compact identity for a glitch frame: equal strings mean the hero draws the same way. */
export function glitchKey(frame: GlitchFrame | null): string {
  return frame ? `${frame.pink?.top ?? '-'}:${frame.cyan?.top ?? '-'}` : '';
}

/** Seconds in one cycle of the DOM logo's glitch (`.logo-cn::before` / `::after`, 4.4s). */
export const GLITCH_PERIOD = 4.4;

/**
 * The hero's glitch layers at `phase` cycles into the animation (any real number): the DOM
 * keyframes read as `steps(1)`, so each band holds from its keyframe until the next, and the
 * two layers rest for 88% of every cycle. Null while the hero draws plain — which is also the
 * frame a host that honours `prefers-reduced-motion` would show.
 */
export function glitchAt(phase: number): GlitchFrame | null {
  const p = ((phase % 1) + 1) % 1;
  const pink =
    p >= 0.89 && p < 0.91
      ? { top: 0.12, bottom: 0.38, dx: -7, dy: -2 }
      : p >= 0.91 && p < 0.93
        ? { top: 0.58, bottom: 0.86, dx: 6, dy: 2 }
        : p >= 0.93 && p < 0.95
          ? { top: 0.32, bottom: 0.6, dx: -4, dy: 1 }
          : null;
  const cyan =
    p >= 0.9 && p < 0.92
      ? { top: 0.66, bottom: 0.92, dx: 7, dy: 2 }
      : p >= 0.92 && p < 0.94
        ? { top: 0.08, bottom: 0.3, dx: -6, dy: -1 }
        : p >= 0.94 && p < 0.96
          ? { top: 0.42, bottom: 0.7, dx: 4, dy: -2 }
          : null;
  return pink || cyan ? { pink, cyan } : null;
}
