import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixText } from '../src/fix';
import { DEFAULT_OPTIONS } from '../src/engine';
import { getLang } from '../src/langs';
import { N, B } from './helpers';

const fix = (t: string, code = 'en') => fixText(t, getLang(code)!, DEFAULT_OPTIONS);

const NOTE = `---
lang: fr
tags: ["a", "b"]
---
# Titre : "test"

Il m'a dit "bonjour" ! C'est vrai ?

\`\`\`js
const s = "x" -- 'y';
\`\`\`

| col | "b" |
| --- | --- |
| a -- b | c |

- [[Lien "x"]] et [site](https://ex.com/a?b=c) "ok"...
> [!tip] Astuce : voir ![[img.png]]

    code "indenté"

$$
x = "y"
$$
Fin -- vraiment.`;

test('fixes a French note and leaves syntax alone', () => {
  const r = fix(NOTE, 'fr');
  const want = `---
lang: fr
tags: ["a", "b"]
---
# Titre${B}: «${N}test${N}»

Il m’a dit «${N}bonjour${N}»${N}! C’est vrai${N}?

\`\`\`js
const s = "x" -- 'y';
\`\`\`

| col | «${N}b${N}» |
| --- | --- |
| a – b | c |

- [[Lien "x"]] et [site](https://ex.com/a?b=c) «${N}ok${N}»…
> [!tip] Astuce${B}: voir ![[img.png]]

    code "indenté"

$$
x = "y"
$$
Fin – vraiment.`;
  assert.equal(r.text, want);
  assert.ok(r.changes >= 12, `changes ${r.changes}`);
});

test('idempotent: fixing twice changes nothing more', () => {
  const once = fix(NOTE, 'fr').text;
  const twice = fix(once, 'fr');
  assert.equal(twice.text, once);
  assert.equal(twice.changes, 0);
  const en = fix(`He said "it's -- fine..." -> ok`).text;
  assert.equal(en, 'He said “it’s – fine…” → ok');
  assert.equal(fix(en).changes, 0);
});

test('selection inside a line keeps context', () => {
  const full = 'Avant `code "x"` puis "mot" ici';
  const from = full.indexOf('puis');
  const r = fixText(full.slice(from), getLang('fr')!, DEFAULT_OPTIONS, { full, offset: from });
  assert.equal(r.text, `puis «${N}mot${N}» ici`);
  const inCode = full.indexOf('"x"');
  const r2 = fixText(full.slice(inCode, inCode + 3), getLang('fr')!, DEFAULT_OPTIONS, { full, offset: inCode });
  assert.equal(r2.text, '"x"');
});

test('large note stays fast', () => {
  const big = (NOTE + '\n\n').repeat(400); // ~200 KB
  const t = Date.now();
  fix(big, 'fr');
  assert.ok(Date.now() - t < 1500, `took ${Date.now() - t} ms`);
});

test('fixer keeps --flags and existing dashes', () => {
  assert.equal(fix("L'option --force -- vraiment", 'fr').text, 'L’option --force – vraiment');
  assert.equal(fix('a – b and x –y stay').text, 'a – b and x –y stay');
});
