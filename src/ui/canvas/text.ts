/**
 * Text measuring and line-breaking for the canvas UI.
 *
 * Canvas 2D gives measurement (`measureText`) but no layout: line breaking is this module's job.
 * The rules are CJK-aware because the game ships four languages — Latin text breaks at spaces
 * and after hyphens, while CJK text may break after any ideograph, kana or full-width punctuation
 * (the browser does the same for the DOM build). A run longer than the whole line is hard-split
 * rather than left to overflow.
 *
 * Everything is pure and takes the measurer as an argument, so tests run without a canvas.
 */

/**
 * Measures one string at one px size. Backed by `measureText` in production. The weight is
 * optional: a measurer may ignore it (weights barely move most faces), but rich text asks with
 * the run's real weight so a bold run neither overflows its line nor leaves a gap.
 */
export type TextMeasurer = {
  measure: (text: string, size: number, weight?: string) => number;
};

/** A measurer where every character costs half its em — deterministic for tests. */
export function uniformMeasurer(ratio = 0.5): TextMeasurer {
  return {
    measure: (text, size) => [...text].length * size * ratio,
  };
}

/** One styled run of a rich-text paragraph (the DOM `<b>` inside a card's rule text). */
export interface RichRun {
  text: string;
  /** CSS font-weight digits; unset reads the paragraph's own. */
  weight?: string;
}

/** A stretch of one laid-out line: which run it came from, and the characters on this line. */
export interface RichSegment {
  run: number;
  text: string;
}

/**
 * True when a line of text may break *after* this character. CJK ideographs, kana, Hangul
 * syllables, and full-width or CJK punctuation all allow a break at their right edge; Latin
 * script does not (word boundaries are found by scanning for the breakable characters instead).
 */
export function breakableAfter(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  if (char === ' ') return true;
  if (char === '-' || char === ',' || char === '/' || char === ':') return true;
  // Hiragana + Katakana
  if (code >= 0x3040 && code <= 0x30ff) return true;
  // CJK punctuation and full-width forms
  if (code >= 0x3000 && code <= 0x303f) return true;
  if (code >= 0xff00 && code <= 0xffef) return true;
  // CJK Unified Ideographs and extensions most fonts actually carry
  if (code >= 0x3400 && code <= 0x9fff) return true;
  // Compatibility ideographs
  if (code >= 0xf900 && code <= 0xfaff) return true;
  // Hangul syllables
  if (code >= 0xac00 && code <= 0xd7af) return true;
  return false;
}

/**
 * True for the punctuation a CJK line may not open with (the kinsoku rule the DOM's layout
 * keeps): closing brackets, full stops, commas and the like never start a line, so the break
 * before them is refused and they travel with the character in front.
 */
export function noLineStart(char: string | undefined): boolean {
  if (!char) return false;
  return '。，、；：！？）〕］｝》」』】〙〗〟’”％'.includes(char) || char === '　';
}

const HYPHEN_SLOP = 1; // rounding slack so a line exactly at the limit is not split

/**
 * Breaks styled runs into lines that each measure at most `maxWidth` px at `size` — the rules
 * of {@link wrapText} carried across run boundaries. A line may end after any breakable
 * character wherever the runs meet, and a boundary inside a Latin word never splits it; each
 * run measures at its own weight. A line comes back as the segments its characters came from
 * (consecutive characters of one run merged), trailing spaces dropped. Returns at least one
 * line. All offsets are code-point based, so astral-plane characters never corrupt a breakpoint.
 */
export function wrapRich(runs: RichRun[], size: number, maxWidth: number, m: TextMeasurer): RichSegment[][] {
  // The paragraph flattened: every character with the run it came from and its own width.
  const chars: string[] = [];
  const owner: number[] = [];
  const widths: number[] = [];
  runs.forEach((run, index) => {
    for (const ch of [...run.text]) {
      chars.push(ch);
      owner.push(index);
      widths.push(m.measure(ch, size, run.weight));
    }
  });
  /** The characters [from, to) as merged segments, a trailing space left off the line. */
  const segments = (from: number, to: number): RichSegment[] => {
    let end = to;
    while (end > from && chars[end - 1] === ' ') end--;
    const out: RichSegment[] = [];
    for (let k = from; k < end; k++) {
      const last = out[out.length - 1];
      const run = owner[k] as number;
      if (last !== undefined && last.run === run) last.text += chars[k];
      else out.push({ run, text: chars[k] as string });
    }
    return out;
  };

  const lines: RichSegment[][] = [];
  let start = 0; // index of the current line's first character
  let lineW = 0; // summed width of the characters on the current line
  let breakAt = -1; // index just past the last breakpoint on the current line; -1 when none

  let i = 0;
  while (i < chars.length) {
    const w = widths[i] as number;
    if (lineW + w <= maxWidth + HYPHEN_SLOP) {
      lineW += w;
      if (breakableAfter(chars[i] as string) && !noLineStart(chars[i + 1])) breakAt = i + 1;
      i++;
      continue;
    }
    // The character overflows the line. Break at the last opportunity if there is one.
    if (breakAt > start) {
      lines.push(segments(start, breakAt));
      start = breakAt;
      // Re-scan the carried-over remainder for its own breakpoints.
      lineW = 0;
      breakAt = -1;
      for (let k = start; k < i; k++) {
        lineW += widths[k] as number;
        if (breakableAfter(chars[k] as string) && !noLineStart(chars[k + 1])) breakAt = k + 1;
      }
      // The overflowing character may still not fit the new line; it is handled next loop.
      continue;
    }
    // No opportunity on this line: hard-break here rather than overflow.
    lines.push(segments(start, i));
    start = i;
    lineW = 0;
    breakAt = breakableAfter(chars[i] as string) && !noLineStart(chars[i + 1]) ? i + 1 : -1;
    i++;
  }
  lines.push(segments(start, chars.length));
  return lines;
}

/**
 * Breaks `text` into lines that each measure at most `maxWidth` px at `size`.
 *
 * Break opportunities sit after breakable characters and inside spaces; a single unbreakable run
 * wider than the line is split at whatever character crosses the edge. Trailing spaces never
 * survive onto a line. Returns at least one line (an empty input yields one empty line). All
 * offsets are code-point based, so astral-plane characters never corrupt a breakpoint.
 */
export function wrapText(text: string, size: number, maxWidth: number, m: TextMeasurer): string[] {
  return wrapRich([{ text }], size, maxWidth, m).map((line) => line.map((segment) => segment.text).join(''));
}

/**
 * Shortens `text` to fit `maxWidth` px at `size`, ending with `mark` when characters were cut.
 * Already-fitting text is returned untouched; a `maxWidth` narrower than the mark alone returns
 * just the mark.
 */
export function truncate(text: string, size: number, maxWidth: number, m: TextMeasurer, mark = '…'): string {
  if (m.measure(text, size) <= maxWidth) return text;
  const markWidth = m.measure(mark, size);
  let out = '';
  for (const char of text) {
    if (m.measure(out + char + mark, size) > maxWidth) break;
    out += char;
  }
  if (markWidth > maxWidth) return '';
  return out + mark;
}
