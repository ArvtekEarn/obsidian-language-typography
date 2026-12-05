// Finds the parts of a Markdown note that must never be touched: frontmatter, code, math,
// links and their targets, URLs, HTML, comments, tags, callout types, escapes, rules and
// table separator lines. Pure text scan, no Obsidian dependency, so it can be unit-tested.

export interface Range { from: number; to: number; open: boolean }

const FENCE = /^(\s*(?:>\s*)*)\s{0,3}(`{3,}|~{3,})/;
const HR = /^\s*(?:>\s*)*([-*_])(?:\s*\1){2,}\s*$/;
const TABLE_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const URL_START = /^(?:[a-z][a-z0-9+.-]*:\/\/|www\.|mailto:)/i;

/**
 * Protected ranges of `text`. A range is `open` when its construct is still unterminated at
 * the end of `text`: that is how the as-you-type engine knows the cursor sits inside code,
 * a link, a URL... (call it on the text before the cursor).
 */
export function protectedRanges(text: string): Range[] {
  const out: Range[] = [];
  const lines = text.split('\n');
  let pos = 0;
  let block: { kind: 'front' | 'fence' | 'math'; start: number; fence?: string } | null = null;
  let multi: { kind: '%%' | '<!--'; start: number } | null = null;

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const lineStart = pos;
    const lineEnd = pos + line.length;
    const isLast = li === lines.length - 1;
    pos = lineEnd + 1;

    if (block) {
      const t = line.trim();
      let closed = false;
      if (block.kind === 'front') closed = t === '---' || t === '...';
      else if (block.kind === 'fence') {
        const m = FENCE.exec(line);
        closed = !!m && m[2][0] === block.fence![0] && m[2].length >= block.fence!.length && line.slice(m[0].length).trim() === '';
      } else closed = t.endsWith('$$');
      if (closed) { out.push({ from: block.start, to: lineEnd, open: false }); block = null; }
      else if (isLast) out.push({ from: block.start, to: lineEnd, open: true });
      continue;
    }
    if (multi) {
      const end = multi.kind === '%%' ? line.indexOf('%%') : line.indexOf('-->');
      if (end < 0) { if (isLast) out.push({ from: multi.start, to: lineEnd, open: true }); continue; }
      const to = lineStart + end + (multi.kind === '%%' ? 2 : 3);
      out.push({ from: multi.start, to, open: false });
      multi = null;
      const rest = scanInline(line.slice(to - lineStart), to, isLast);
      out.push(...rest.ranges);
      if (rest.multi) { multi = rest.multi; if (isLast) out.push({ from: multi.start, to: lineEnd, open: true }); }
      continue;
    }
    if (li === 0 && line.trim() === '---') {
      block = { kind: 'front', start: lineStart };
      if (isLast) out.push({ from: lineStart, to: lineEnd, open: true });
      continue;
    }
    const f = FENCE.exec(line);
    if (f) {
      block = { kind: 'fence', start: lineStart, fence: f[2] };
      if (isLast) out.push({ from: lineStart, to: lineEnd, open: true });
      continue;
    }
    const t = line.trim();
    if (t.startsWith('$$') && !(t.length > 4 && t.endsWith('$$'))) {
      block = { kind: 'math', start: lineStart };
      if (isLast) out.push({ from: lineStart, to: lineEnd, open: true });
      continue;
    }
    if (HR.test(line) || (t.includes('-') && TABLE_SEP.test(line) && t.includes('|'))) {
      out.push({ from: lineStart, to: lineEnd, open: false });
      continue;
    }
    // Indented code (4 spaces or a tab) after a blank line or at the start
    if (/^( {4}|\t)/.test(line) && !/^\s*([-*+]|\d+[.)])\s/.test(line) && (li === 0 || lines[li - 1].trim() === '' || isIndentedCode(lines, li - 1))) {
      out.push({ from: lineStart, to: lineEnd, open: isLast });
      continue;
    }
    const r = scanInline(line, lineStart, isLast);
    out.push(...r.ranges);
    if (r.multi) { multi = r.multi; if (isLast) out.push({ from: multi.start, to: lineEnd, open: true }); }
  }
  return out;
}

function isIndentedCode(lines: string[], i: number): boolean {
  // a run of indented lines that started after a blank line (not a list continuation)
  while (i >= 0 && /^( {4}|\t)/.test(lines[i])) {
    if (/^\s*([-*+]|\d+[.)])\s/.test(lines[i])) return false;
    i--;
  }
  return i < 0 || lines[i].trim() === '';
}

function scanInline(line: string, base: number, isLast: boolean): { ranges: Range[]; multi: { kind: '%%' | '<!--'; start: number } | null } {
  const ranges: Range[] = [];
  const n = line.length;
  const push = (a: number, b: number, open = false) => ranges.push({ from: base + a, to: base + b, open });
  let i = 0;
  while (i < n) {
    const c = line[i];
    const prev = i > 0 ? line[i - 1] : '';
    if (c === '\\' && i + 1 < n) { push(i, i + 2); i += 2; continue; }
    if (c === '\\' && isLast) { push(i, n, true); break; } // next typed char is escaped
    if (c === '`') {
      let k = i; while (k < n && line[k] === '`') k++;
      const run = line.slice(i, k);
      let j = k, end = -1;
      while (j < n) {
        if (line[j] === '`') {
          let e = j; while (e < n && line[e] === '`') e++;
          if (e - j === run.length) { end = e; break; }
          j = e;
        } else j++;
      }
      if (end >= 0) { push(i, end); i = end; continue; }
      if (isLast) { push(i, n, true); return { ranges, multi: null }; }
      i = k; continue;
    }
    if (c === '%' && line[i + 1] === '%') {
      const end = line.indexOf('%%', i + 2);
      if (end >= 0) { push(i, end + 2); i = end + 2; continue; }
      return { ranges, multi: { kind: '%%', start: base + i } };
    }
    if (c === '<' && line.startsWith('<!--', i)) {
      const end = line.indexOf('-->', i + 4);
      if (end >= 0) { push(i, end + 3); i = end + 3; continue; }
      return { ranges, multi: { kind: '<!--', start: base + i } };
    }
    if (c === '<' && i + 1 < n && /[A-Za-z\/%!]/.test(line[i + 1])) {
      const close = line[i + 1] === '%' ? line.indexOf('%>', i + 2) : line.indexOf('>', i + 1);
      if (close >= 0) { const e = close + (line[i + 1] === '%' ? 2 : 1); push(i, e); i = e; continue; }
      if (isLast) { push(i, n, true); return { ranges, multi: null }; }
      i++; continue;
    }
    if (c === '$' && i + 1 === n && isLast && (i === 0 || /\s/.test(prev))) { push(i, n, true); break; }
    if (c === '$' && line[i + 1] !== '$' && i + 1 < n && line[i + 1] !== ' ') {
      let j = i + 1, end = -1;
      while (j < n) {
        if (line[j] === '\\') { j += 2; continue; }
        if (line[j] === '$' && line[j - 1] !== ' ' && !/[0-9]/.test(line[j + 1] ?? '')) { end = j + 1; break; }
        j++;
      }
      if (end >= 0) { push(i, end); i = end; continue; }
      if (isLast && !/[0-9]/.test(line[i + 1])) { push(i, n, true); return { ranges, multi: null }; }
      i++; continue;
    }
    if (c === '$' && line[i + 1] === '$') {
      const end = line.indexOf('$$', i + 2);
      if (end >= 0) { push(i, end + 2); i = end + 2; continue; }
      if (isLast) { push(i, n, true); return { ranges, multi: null }; }
      i += 2; continue;
    }
    if (c === '[' && line[i + 1] === '[') {
      const end = line.indexOf(']]', i + 2);
      if (end >= 0) { push(i, end + 2); i = end + 2; continue; }
      if (isLast) { push(i, n, true); return { ranges, multi: null }; }
      i += 2; continue;
    }
    if (c === '[' && line[i + 1] === '!') {
      const m = /^\[![\w-]+\][+-]?/.exec(line.slice(i));
      if (m) { push(i, i + m[0].length); i += m[0].length; continue; }
      if (isLast && /^\[![\w-]*$/.test(line.slice(i))) { push(i, n, true); return { ranges, multi: null }; }
    }
    if (c === ']' && line[i + 1] === '(') {
      let depth = 0, j = i + 1, end = -1;
      for (; j < n; j++) {
        if (line[j] === '(') depth++;
        else if (line[j] === ')') { depth--; if (depth === 0) { end = j + 1; break; } }
      }
      if (end >= 0) { push(i + 1, end); i = end; continue; }
      if (isLast) { push(i + 1, n, true); return { ranges, multi: null }; }
      i++; continue;
    }
    const atWordStart = i === 0 || /[\s(\[<"'«“„‘‚]/.test(prev);
    if (atWordStart && /[a-z]/i.test(c)) {
      const m = URL_START.exec(line.slice(i, i + 40));
      if (m) {
        let j = i; while (j < n && !/[\s<>\]\)"]/.test(line[j])) j++;
        push(i, j, isLast && j === n); i = j; continue;
      }
    }
    if (c === '#' && (i === 0 || /\s/.test(prev)) && /[\p{L}\p{N}_\/-]/u.test(line[i + 1] ?? '')) {
      let j = i + 1; while (j < n && /[\p{L}\p{N}_\/-]/u.test(line[j])) j++;
      push(i, j, isLast && j === n); i = j; continue;
    }
    if (c === '^' && /\s/.test(prev) && /^\^[A-Za-z0-9-]+\s*$/.test(line.slice(i))) { push(i, n); break; }
    i++;
  }
  return { ranges, multi: null };
}

/** True when a character typed at the end of `textBefore` would land in a protected zone. */
export function isProtectedAtEnd(textBefore: string): boolean {
  return protectedRanges(textBefore).some(r => r.open);
}
