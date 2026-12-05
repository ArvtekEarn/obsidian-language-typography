// Which language applies to a note: frontmatter `lang`/`language` > folder rule > default.
import { normalizeLang } from './langs';

export interface FolderRule { folder: string; lang: string }

/** Parse "Journal/FR = fr" lines. Unknown languages and blank/comment lines are skipped. */
export function parseFolderRules(src: string): FolderRule[] {
  const rules: FolderRule[] = [];
  for (const raw of src.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(.+?)\s*[=:]\s*([^=:]+)$/.exec(line);
    if (!m) continue;
    const lang = normalizeLang(m[2]);
    if (!lang) continue;
    rules.push({ folder: m[1].trim().replace(/^\/+|\/+$/g, ''), lang });
  }
  return rules;
}

/** Language from the frontmatter at the top of the note text, if any. */
export function frontmatterLang(text: string): string | undefined {
  if (!text.startsWith('---')) return undefined;
  const end = text.search(/\n(---|\.\.\.)\s*(\n|$)/);
  if (end < 0) return undefined;
  const fm = text.slice(3, end);
  const m = /^(?:lang|language)\s*:\s*["']?([^"'\n#]+?)["']?\s*(?:#.*)?$/im.exec(fm);
  return m ? normalizeLang(m[1]) : undefined;
}

export function resolveLang(opts: { text?: string; fmValue?: unknown; path?: string; rules: FolderRule[]; fallback: string }): { code: string; source: 'note' | 'folder' | 'default' } {
  const fromNote = normalizeLang(opts.fmValue) ?? (opts.text !== undefined ? frontmatterLang(opts.text) : undefined);
  if (fromNote) return { code: fromNote, source: 'note' };
  if (opts.path) {
    let best: FolderRule | undefined;
    for (const r of opts.rules) {
      if (opts.path === r.folder || opts.path.startsWith(r.folder + '/') || r.folder === '') {
        if (!best || r.folder.length > best.folder.length) best = r;
      }
    }
    if (best) return { code: best.lang, source: 'folder' };
  }
  return { code: opts.fallback, source: 'default' };
}
