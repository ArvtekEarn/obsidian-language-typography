// "Fix typography" for a whole note or a selection: replays the as-you-type rules over the
// prose, leaving every protected zone (code, links, frontmatter...) untouched.
import { onType, Options } from './engine';
import { Lang } from './langs';
import { protectedRanges, Range } from './protect';

export interface FixResult { text: string; changes: number }

const TRIGGERS = new Set(['"', "'", '-', '>', '.', ';', ':', '!', '?', ' ', '/', '[', '»', '«']); // letters are not triggers: their rules only repair live typing

/**
 * Fix `text`. `offset` and `context` let you fix a slice of a note: `context` is the full note
 * and `offset` the slice start, so protected zones are computed on the whole note.
 */
export function fixText(text: string, lang: Lang, o: Options, context?: { full: string; offset: number }): FixResult {
  const full = context ? context.full : text;
  const offset = context ? context.offset : 0;
  const ranges = protectedRanges(full);
  const isProt = makeLookup(ranges);

  // the start of the first line may lie before the slice: seed `line` with it (read-only part)
  const lineStartInFull = full.lastIndexOf('\n', offset - 1) + 1;
  let line = full.slice(lineStartInFull, offset);
  let prot: boolean[] = Array.from(line, () => true); // per char of `line`: may not be deleted
  let out = '';
  let changes = 0;
  const keep = (ch: string, p: boolean) => { out += ch; line += ch; prot.push(p); };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const abs = offset + i;
    if (ch === '\n') { out += ch; line = ''; prot = []; continue; }
    const p = isProt(abs);
    if (!TRIGGERS.has(ch) || p) { keep(ch, p); continue; }
    const nl = text.indexOf('\n', i + 1);
    const after = text.slice(i + 1, nl < 0 ? text.length : nl);
    const e = onType(line, ch, after, lang, o);
    if (!e || prot.slice(prot.length - e.del).some(Boolean) || e.del > line.length) { keep(ch, false); continue; }
    out = out.slice(0, out.length - e.del) + e.insert;
    line = line.slice(0, line.length - e.del) + e.insert;
    prot = prot.slice(0, prot.length - e.del).concat(Array.from(e.insert, () => false));
    if (!(e.del === 0 && e.insert === ch)) changes++;
  }
  return { text: out, changes };
}

function makeLookup(ranges: Range[]): (pos: number) => boolean {
  const sorted = [...ranges].sort((a, b) => a.from - b.from);
  return (pos: number) => {
    let lo = 0, hi = sorted.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const r = sorted[mid];
      if (pos < r.from) hi = mid - 1;
      else if (pos >= r.to) lo = mid + 1;
      else return true;
    }
    return false;
  };
}
