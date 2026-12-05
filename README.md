# Language Typography for Obsidian

Curly quotes, apostrophes, dashes and ellipses **in the style of each note's language**, as you type.

| You type | English | Français | Deutsch | Italiano | Polski | Svenska |
|---|---|---|---|---|---|---|
| `"word"` | “word” | « word » | „word“ | «word» | „word” | ”word” |
| `don't` | don’t | l’arbre | ist’s | l’uomo | | |
| `Quoi ?` / `Quoi?` | | Quoi ? (narrow no-break space) | | | | |

Plus `--` → –, `---` → —, `...` → …, `->` → →, `<-` → ←, `<->` → ↔, `=>` → ⇒ (and `+-` → ± if you turn it on).

## Why another typography plugin?

- **One vault, several languages.** Each note gets its own quotes: set `lang: fr` in its properties,
  give a folder a language (`Journal/FR = fr`), or rely on the default (your Obsidian language).
  The status bar shows the active language; click it to change it for the note.
- **French done properly.** No-break spaces before `; : ! ?` and inside « », narrow (U+202F) by
  default, so punctuation never wraps alone to the next line. Typing the habitual space is fine: it
  becomes the right one.
- **Never touches syntax.** Code blocks, inline code, math, frontmatter, `[[links]]`, link URLs,
  bare URLs, HTML, `%%comments%%`, `#tags`, callout types `[!note]`, Templater `<% %>`, escaped
  characters, `---` rules, list markers and table separators are left alone. `https:`, `key::`,
  `![[embed]]`, `10:30` and `:emoji:` stay intact in French.
- **Fix a whole note.** Command *Fix typography in this note (or the selection)* applies the same
  rules to existing text, in one step you can undo. Running it twice changes nothing more.
- **Backspace undoes.** Press Backspace right after a substitution to get back exactly what you typed.
- Quote over a selection wraps it: select a word, type `"`, get “word” (or « word »).

## Languages

English, Français, Français (Suisse), Deutsch, Deutsch (Schweiz), Nederlands, Italiano, Español,
Português, Português (Brasil), Polski, Čeština, Slovenčina, Svenska, Suomi, Dansk, Norsk, Русский,
Українська, Ελληνικά, Türkçe, Română, Magyar. `lang: off` turns typography off for a note.

The `lang` property accepts codes (`fr`, `fr-BE`, `pt_BR`, `de-CH`) and names (`French`, `Deutsch`).

Nested quotes: a `"` typed inside an open quote gives the second level of that language
(English “ ‘ ’ ”, French « “ ” », German „ ‚ ‘ “).

## Settings

Typography as you type (on/off), default language, folder rules, and a switch for each substitution
(quotes, apostrophe, dashes, ellipsis, arrows, ±, French spacing, narrow spaces).

## Privacy

No network access, no telemetry, no account. It only edits the note you are typing in, and only
when you type or run the command.

## Install

From Obsidian: Settings → Community plugins → Browse → "Language Typography".
Manually: copy `main.js` and `manifest.json` from the latest release into
`<vault>/.obsidian/plugins/language-typography/`.

## Develop

```
npm ci
npm test        # unit tests + build + editor integration test (CodeMirror in jsdom)
npm run build   # type-check and bundle main.js
```

MIT licence. Bug reports and language corrections welcome in the issues.
