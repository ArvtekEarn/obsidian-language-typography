import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type, N, B } from './helpers';

test('English quotes, apostrophes, nesting', () => {
  assert.equal(type(`He said "don't" and 'yes'.`), 'He said “don’t” and ‘yes’.');
  assert.equal(type(`"She said "hi" to me"`), '“She said ‘hi’ to me”');
  assert.equal(type(`("quoted")`), '(“quoted”)');
  assert.equal(type(`**"bold"**`), '**“bold”**');
  assert.equal(type(`rock 'n' roll, the '90s`), 'rock ‘n’ roll, the ‘90s');
});

test('German, Polish, Swedish, Danish quotes', () => {
  assert.equal(type(`Er sagte "Hallo" und 'ja'.`, 'de'), 'Er sagte „Hallo“ und ‚ja‘.');
  assert.equal(type(`"Er sagte "nein" laut"`, 'de'), '„Er sagte ‚nein‘ laut“');
  assert.equal(type(`Sie ist's`, 'de'), 'Sie ist’s');
  assert.equal(type(`"tak"`, 'pl'), '„tak”');
  assert.equal(type(`"ja"`, 'sv'), '”ja”');
  assert.equal(type(`"ja"`, 'da'), '»ja«');
  assert.equal(type(`"sì"`, 'it'), '«sì»');
  assert.equal(type(`"sim"`, 'pt-BR'), '“sim”');
});

test('French: guillemets with narrow no-break spaces, punctuation spacing', () => {
  assert.equal(type(`Il dit "bonjour" !`, 'fr'), `Il dit «${N}bonjour${N}»${N}!`);
  assert.equal(type(`Il dit "bonjour"!`, 'fr'), `Il dit «${N}bonjour${N}»${N}!`);
  assert.equal(type(`" bonjour "`, 'fr'), `«${N}bonjour${N}»`);
  assert.equal(type(`Vraiment?! Oui; non: peut-être.`, 'fr'), `Vraiment${N}?! Oui${N}; non${B}: peut-être.`);
  assert.equal(type(`Quoi ?`, 'fr'), `Quoi${N}?`);
  assert.equal(type(`l'arbre`, 'fr'), 'l’arbre');
  assert.equal(type(`«bonjour»`, 'fr'), `«${N}bonjour${N}»`);
  assert.equal(type(`« bonjour »`, 'fr'), `«${N}bonjour${N}»`);
  assert.equal(type(`"Il a dit "oui" hier"`, 'fr'), `«${N}Il a dit “oui” hier${N}»`);
});

test('French: no spacing where it would break syntax', () => {
  assert.equal(type('à 10:30', 'fr'), 'à 10:30');
  assert.equal(type('voir https://example.com/?q=1', 'fr'), 'voir https://example.com/?q=1');
  assert.equal(type('clé:: valeur', 'fr'), 'clé:: valeur');
  assert.equal(type('voir ![[image.png]]', 'fr'), 'voir ![[image.png]]');
  assert.equal(type('emoji :smile: ok', 'fr'), `emoji${B}:smile: ok`.replace(`emoji${B}:`, `emoji${B}:`));
  assert.equal(type('> [!note] Titre', 'fr'), '> [!note] Titre');
  assert.equal(type('[[Note ? Oui]]', 'fr'), '[[Note ? Oui]]');
  assert.equal(type('`a ? b`', 'fr'), '`a ? b`');
  assert.equal(type('!', 'fr'), '!');
  assert.equal(type('French spacing off: a ?', 'fr', '', { frenchSpacing: false }), 'French spacing off: a ?');
  assert.equal(type('Bof !', 'fr', '', { frenchNarrow: false }), `Bof${B}!`);
});

test('dashes, ellipsis, arrows', () => {
  assert.equal(type('a -- b --- c'), 'a – b — c');
  assert.equal(type('wait...'), 'wait…');
  assert.equal(type('a -> b <- c <-> d => e'), 'a → b ← c ↔ d ⇒ e');
  assert.equal(type('---'), '---');
  assert.equal(type('- item'), '- item');
  assert.equal(type('| --- | --- |'), '| --- | --- |');
  assert.equal(type('<!-- comment -->'), '<!-- comment -->');
  assert.equal(type('> quote'), '> quote');
  assert.equal(type('->'), '→');
  assert.equal(type('a +- b', 'en', '', { plusMinus: true }), 'a ± b');
  assert.equal(type('a +- b'), 'a +- b');
  assert.equal(type('a -- b', 'en', '', { dashes: false }), 'a -- b');
});

test('nothing changes inside code, math, links, URLs, frontmatter, HTML', () => {
  assert.equal(type('`"x" -- y...`'), '`"x" -- y...`');
  assert.equal(type('```\n"x" -- y\n```\n"z"'), '```\n"x" -- y\n```\n“z”');
  assert.equal(type('$"a" -> b$ "c"'), '$"a" -> b$ “c”');
  assert.equal(type('[[My "note"]] "x"'), '[[My "note"]] “x”');
  assert.equal(type('[t](https://a.b/c--d...) "x"'), '[t](https://a.b/c--d...) “x”');
  assert.equal(type('see www.x.com/a--b "x"'), 'see www.x.com/a--b “x”');
  assert.equal(type('---\ntitle: "A"\n---\n"B"'), '---\ntitle: "A"\n---\n“B”');
  assert.equal(type('<span class="x">"y"</span>'), '<span class="x">“y”</span>');
  assert.equal(type('%% "secret" %% "x"'), '%% "secret" %% “x”');
  assert.equal(type('\\"literal\\"'), '\\"literal\\"');
  assert.equal(type('#tag-a--b "x"'), '#tag-a--b “x”');
  assert.equal(type('<% tp.date.now("YYYY") %> "x"'), '<% tp.date.now("YYYY") %> “x”');
  assert.equal(type('costs $5 and "x"'), 'costs $5 and “x”');
});

test('command-line flags keep their double hyphen', () => {
  assert.equal(type('use --force here'), 'use --force here');
  assert.equal(type('a -- b'), 'a – b');
  assert.equal(type('word---word'), 'word—word');
});
