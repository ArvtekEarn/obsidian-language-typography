// As-you-type substitutions. Pure: given the text of the line before the cursor and the
// character being typed, returns what to replace. The Obsidian glue applies it.
import { Lang, NBSP, NNBSP } from './langs';

export interface Options {
  quotes: boolean;
  apostrophe: boolean;
  dashes: boolean;
  ellipsis: boolean;
  arrows: boolean;
  frenchSpacing: boolean;
  /** space before ; ! ? and inside « » in French: narrow no-break (default) or regular no-break */
  frenchNarrow: boolean;
  plusMinus: boolean;
}

export const DEFAULT_OPTIONS: Options = {
  quotes: true, apostrophe: true, dashes: true, ellipsis: true, arrows: true,
  frenchSpacing: true, frenchNarrow: true, plusMinus: false,
};

/** Replace the last `del` characters before the cursor with `insert`. */
export interface Edit { del: number; insert: string }

const WORD = /[\p{L}\p{N}]/u;
const SPACE = /[\s\u00A0\u202F]/;
const HARD = /[\u00A0\u202F]/;
/** characters after which a quote opens */
const OPENERS = '([{<>—–-/«“„‘‚‹';

export function isOpening(before: string): boolean {
  const b = before.replace(/[*_~=]+$/, ''); // look past markdown emphasis markers
  if (b.length === 0) return true;
  const p = b[b.length - 1];
  return SPACE.test(p) || OPENERS.includes(p);
}

function count(s: string, ch: string): number {
  let n = 0;
  for (const c of s) if (c === ch) n++;
  return n;
}

/** Open quotes of a pair on this line (always 0 when both glyphs are the same, e.g. Swedish). */
function openDepth(before: string, pair: [string, string]): number {
  if (pair[0] === pair[1]) return 0;
  return Math.max(0, count(before, pair[0]) - count(before, pair[1]));
}

/** The non-space run at the end of `before`. */
function lastToken(before: string): string {
  const m = /[^\s\u00A0\u202F]*$/.exec(before);
  return m ? m[0] : '';
}

export function onType(before: string, ch: string, after: string, lang: Lang, o: Options): Edit | null {
  const fr = !!lang.frenchSpacing && o.frenchSpacing;
  const thin = fr && o.frenchNarrow ? NNBSP : NBSP;
  const last = before[before.length - 1] ?? '';

  // --- reverts: what looked like prose turned out to be syntax ------------------------------
  if (fr) {
    // "https :" + "/" → "https:/"
    if (ch === '/' && /(^|[\s(<\[])[a-z][a-z0-9+.-]*[\u00A0\u202F]:$/i.test(before)) return { del: 2, insert: ':/' };
    // dataview "key :" + ":" → "key::"
    if (ch === ':' && /[\u00A0\u202F]:$/.test(before)) return { del: 2, insert: '::' };
    // "voir !" + "[" → "voir ![" (embed)
    if (ch === '[' && /[\u00A0\u202F]!$/.test(before)) return { del: 2, insert: ' ![' };
  }
  // "« Il a dit »" + "o": a letter right after » means the quote was a nested opening one
  if (fr && WORD.test(ch) && /[\u00A0\u202F]»$/.test(before)) return { del: 2, insert: ' ' + lang.nested[0] + ch };
  // " –" + "f": a letter right after a spaced dash means a command-line flag (--force)
  if (o.dashes && WORD.test(ch) && /(^|\s)–$/.test(before)) return { del: 1, insert: '--' + ch };
  // "<!-- … –" + ">"→ "-->" (HTML comment close)
  if (ch === '>' && last === '–' && before.includes('<!--')) return { del: 1, insert: '-->' };

  // --- quotes ---------------------------------------------------------------------------------
  if (ch === '"' && o.quotes) {
    // French writers put a space before the closing quote: close an open « rather than nest
    const frClose = fr && last === ' ' && openDepth(before, ['«', '»']) > 0 && openDepth(before, lang.nested) === 0 && !WORD.test(after[0] ?? '');
    if (isOpening(before) && !frClose) {
      const nested = openDepth(before, lang.dq) > 0;
      const q = nested ? lang.nested[0] : lang.dq[0];
      return { del: 0, insert: q + (fr && q === '«' ? thin : '') };
    }
    const closeNested = openDepth(before, lang.dq) > 0 && openDepth(before, lang.nested) > 0;
    const q = closeNested ? lang.nested[1] : lang.dq[1];
    if (fr && q === '»') {
      if (last === ' ') return { del: 1, insert: thin + '»' };
      if (HARD.test(last)) return { del: 0, insert: '»' };
      return { del: 0, insert: thin + '»' };
    }
    return { del: 0, insert: q };
  }

  if (ch === "'" && (o.quotes || o.apostrophe)) {
    const sqOpen = openDepth(before, lang.sq) > 0;
    if (WORD.test(last)) {
      // closing ‚…‘ (German) when the next char is not a letter; otherwise an apostrophe
      if (o.quotes && sqOpen && lang.sq[1] !== '’' && !WORD.test(after[0] ?? '')) return { del: 0, insert: lang.sq[1] };
      if (o.apostrophe) return { del: 0, insert: '’' };
      return null;
    }
    if (!o.quotes) return null;
    if (isOpening(before)) return { del: 0, insert: lang.sq[0] };
    return { del: 0, insert: sqOpen ? lang.sq[1] : '’' };
  }

  // --- French spacing -----------------------------------------------------------------------
  if (fr && ch === ' ' && /«[\u00A0\u202F]$/.test(before)) return { del: 0, insert: '' }; // habit space after «
  if (fr && ch === ' ' && last === '«') return { del: 0, insert: thin }; // « typed by hand
  if (fr && ch === '«') return HARD.test(after[0] ?? '') ? null : { del: 0, insert: '«' + thin };
  if (fr && ch === '»' && openDepth(before, ['«', '»']) > 0) {
    if (last === ' ') return { del: 1, insert: thin + '»' };
    if (!HARD.test(last)) return { del: 0, insert: thin + '»' };
    return null;
  }
  if (fr && (ch === ';' || ch === '!' || ch === '?' || ch === ':')) {
    const sp = ch === ':' ? NBSP : thin;
    if (ch === ':' && /[0-9]$/.test(before)) return null; // 10:30
    if (ch === ':' && (after[0] === '/' || after[0] === ':')) return null; // URLs, dataview key::
    if (ch === '!' && after[0] === '[') return null; // ![[embed]] / ![](image)
    if (lastToken(before).startsWith(':')) return null; // :emoji: shortcodes
    if (last === '!' || last === '?' || HARD.test(last)) return null; // ?! and already spaced
    if (last === ' ') return before.trim() === '' ? null : { del: 1, insert: sp + ch };
    if (WORD.test(last) || /[»”’)\]*_`]/.test(last)) return { del: 0, insert: sp + ch };
    return null;
  }

  // --- dashes, arrows, ±, ellipsis ----------------------------------------------------------
  if (ch === '-') {
    if (o.arrows && last === '<' && !before.endsWith('<<')) return { del: 1, insert: '←' };
    if (o.plusMinus && last === '+') return { del: 1, insert: '±' };
    if (!o.dashes) return null;
    if (/^\s*(?:>\s*)*-*$/.test(before)) return null; // "---" rules, frontmatter, list markers
    if (/^\s*\|[\s|:-]*$/.test(before)) return null; // table separator rows
    if (before.endsWith('<!') || before.endsWith('<!-')) return null; // HTML comment open
    if (last === '-' && /(^|\s)-$/.test(before) && WORD.test(after[0] ?? '')) return null; // --flag (fixing existing text)
    if (last === '-') return { del: 1, insert: '–' };
    if (last === '–') return { del: 1, insert: '—' };
    return null;
  }
  if (ch === '>' && o.arrows) {
    if (last === '-') return { del: 1, insert: '→' };
    if (last === '←') return { del: 1, insert: '↔' };
    if (last === '=' && !before.endsWith('==')) return { del: 1, insert: '⇒' };
    return null;
  }
  if (ch === '.' && o.ellipsis && before.endsWith('..') && !before.endsWith('...')) return { del: 2, insert: '…' };
  return null;
}
