import { onType, DEFAULT_OPTIONS, Options } from '../src/engine';
import { getLang } from '../src/langs';
import { isProtectedAtEnd } from '../src/protect';

/** Type `keys` one by one at the end of `doc`, as the plugin would. */
export function type(keys: string, code = 'en', doc = '', o: Partial<Options> = {}): string {
  const lang = getLang(code)!;
  const opts = { ...DEFAULT_OPTIONS, ...o };
  for (const ch of keys) {
    if (ch === '\n' || isProtectedAtEnd(doc)) { doc += ch; continue; }
    const line = doc.slice(doc.lastIndexOf('\n') + 1);
    const e = onType(line, ch, '', lang, opts);
    doc = e ? doc.slice(0, doc.length - e.del) + e.insert : doc + ch;
  }
  return doc;
}
export const N = '\u202F', B = '\u00A0';
