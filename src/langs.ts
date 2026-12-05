// Typographic conventions per language. Sources: national style guides as summarised in
// Wikipedia "Quotation mark" (table "Summary table"), Imprimerie nationale (French spacing).

export const NBSP = '\u00A0'; // no-break space (French: before ":")
export const NNBSP = '\u202F'; // narrow no-break space (French: before ; ! ? and inside « »)

export interface Lang {
  code: string;
  label: string;
  /** primary quotes typed with " */
  dq: [string, string];
  /** nested quotes: a " typed inside an open primary quote */
  nested: [string, string];
  /** quotes typed with ' at the start of a word */
  sq: [string, string];
  /** French-style spacing before ; : ! ? and inside « » */
  frenchSpacing?: boolean;
}

export const LANGS: Lang[] = [
  { code: 'en', label: 'English', dq: ['“', '”'], nested: ['‘', '’'], sq: ['‘', '’'] },
  { code: 'fr', label: 'Français', dq: ['«', '»'], nested: ['“', '”'], sq: ['‘', '’'], frenchSpacing: true },
  { code: 'fr-CH', label: 'Français (Suisse)', dq: ['«', '»'], nested: ['‹', '›'], sq: ['‹', '›'] },
  { code: 'de', label: 'Deutsch', dq: ['„', '“'], nested: ['‚', '‘'], sq: ['‚', '‘'] },
  { code: 'de-CH', label: 'Deutsch (Schweiz)', dq: ['«', '»'], nested: ['‹', '›'], sq: ['‹', '›'] },
  { code: 'nl', label: 'Nederlands', dq: ['“', '”'], nested: ['‘', '’'], sq: ['‘', '’'] },
  { code: 'it', label: 'Italiano', dq: ['«', '»'], nested: ['“', '”'], sq: ['‘', '’'] },
  { code: 'es', label: 'Español', dq: ['«', '»'], nested: ['“', '”'], sq: ['‘', '’'] },
  { code: 'pt', label: 'Português', dq: ['«', '»'], nested: ['“', '”'], sq: ['‘', '’'] },
  { code: 'pt-BR', label: 'Português (Brasil)', dq: ['“', '”'], nested: ['‘', '’'], sq: ['‘', '’'] },
  { code: 'pl', label: 'Polski', dq: ['„', '”'], nested: ['«', '»'], sq: ['‚', '’'] },
  { code: 'cs', label: 'Čeština', dq: ['„', '“'], nested: ['‚', '‘'], sq: ['‚', '‘'] },
  { code: 'sk', label: 'Slovenčina', dq: ['„', '“'], nested: ['‚', '‘'], sq: ['‚', '‘'] },
  { code: 'sv', label: 'Svenska', dq: ['”', '”'], nested: ['’', '’'], sq: ['’', '’'] },
  { code: 'fi', label: 'Suomi', dq: ['”', '”'], nested: ['’', '’'], sq: ['’', '’'] },
  { code: 'da', label: 'Dansk', dq: ['»', '«'], nested: ['›', '‹'], sq: ['›', '‹'] },
  { code: 'nb', label: 'Norsk', dq: ['«', '»'], nested: ['‘', '’'], sq: ['‘', '’'] },
  { code: 'ru', label: 'Русский', dq: ['«', '»'], nested: ['„', '“'], sq: ['‘', '’'] },
  { code: 'uk', label: 'Українська', dq: ['«', '»'], nested: ['„', '“'], sq: ['‘', '’'] },
  { code: 'el', label: 'Ελληνικά', dq: ['«', '»'], nested: ['“', '”'], sq: ['‘', '’'] },
  { code: 'tr', label: 'Türkçe', dq: ['“', '”'], nested: ['‘', '’'], sq: ['‘', '’'] },
  { code: 'ro', label: 'Română', dq: ['„', '”'], nested: ['«', '»'], sq: ['‘', '’'] },
  { code: 'hu', label: 'Magyar', dq: ['„', '”'], nested: ['»', '«'], sq: ['‘', '’'] },
];

export const OFF = 'off';

const ALIASES: Record<string, string> = {
  english: 'en', anglais: 'en', englisch: 'en',
  french: 'fr', francais: 'fr', français: 'fr', französisch: 'fr', francese: 'fr', frances: 'fr',
  german: 'de', deutsch: 'de', allemand: 'de', tedesco: 'de', aleman: 'de',
  dutch: 'nl', nederlands: 'nl', néerlandais: 'nl', flemish: 'nl', vlaams: 'nl',
  italian: 'it', italiano: 'it', italien: 'it',
  spanish: 'es', español: 'es', espanol: 'es', espagnol: 'es', castellano: 'es',
  portuguese: 'pt', português: 'pt', portugues: 'pt', portugais: 'pt',
  polish: 'pl', polski: 'pl', czech: 'cs', čeština: 'cs', slovak: 'sk',
  swedish: 'sv', svenska: 'sv', finnish: 'fi', suomi: 'fi', danish: 'da', dansk: 'da',
  norwegian: 'nb', norsk: 'nb', no: 'nb', nn: 'nb',
  russian: 'ru', русский: 'ru', ukrainian: 'uk', українська: 'uk', greek: 'el', turkish: 'tr',
  romanian: 'ro', hungarian: 'hu', magyar: 'hu',
};

/** Map "fr", "fr-FR", "fr_BE", "French", "pt-br" ... to a known code, or undefined. */
export function normalizeLang(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const s = raw.trim().replace('_', '-');
  if (!s) return undefined;
  const lower = s.toLowerCase();
  if (lower === OFF || lower === 'none') return OFF;
  const exact = LANGS.find(l => l.code.toLowerCase() === lower);
  if (exact) return exact.code;
  if (ALIASES[lower]) return ALIASES[lower];
  const [base, region] = lower.split('-');
  if (region) {
    const regional = LANGS.find(l => l.code.toLowerCase() === `${base}-${region}`);
    if (regional) return regional.code;
    if (base === 'pt' && region === 'br') return 'pt-BR';
    if ((base === 'fr' || base === 'de') && (region === 'ch' || region === 'li')) return `${base}-CH`;
  }
  if (LANGS.find(l => l.code === base)) return base;
  if (ALIASES[base]) return ALIASES[base];
  return undefined;
}

export function getLang(code: string): Lang | undefined {
  return LANGS.find(l => l.code === code);
}
