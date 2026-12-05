import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLang } from '../src/langs';
import { parseFolderRules, frontmatterLang, resolveLang } from '../src/resolve';

test('normalizeLang', () => {
  assert.equal(normalizeLang('fr-FR'), 'fr');
  assert.equal(normalizeLang('fr_BE'), 'fr');
  assert.equal(normalizeLang('fr-CH'), 'fr-CH');
  assert.equal(normalizeLang('pt-br'), 'pt-BR');
  assert.equal(normalizeLang('French'), 'fr');
  assert.equal(normalizeLang('Deutsch'), 'de');
  assert.equal(normalizeLang('de-AT'), 'de');
  assert.equal(normalizeLang('off'), 'off');
  assert.equal(normalizeLang('klingon'), undefined);
  assert.equal(normalizeLang(42), undefined);
});

test('frontmatter and folder rules', () => {
  assert.equal(frontmatterLang('---\ntitle: x\nlang: de-DE\n---\nbody'), 'de');
  assert.equal(frontmatterLang('---\nlanguage: "French"\n---\n'), 'fr');
  assert.equal(frontmatterLang('no frontmatter\nlang: fr'), undefined);
  const rules = parseFolderRules('# comment\nJournal/FR = fr\nJournal = en\nWork/DE: Deutsch\nbad line\nX = klingon');
  assert.deepEqual(rules.map(r => r.folder + '>' + r.lang), ['Journal/FR>fr', 'Journal>en', 'Work/DE>de']);
  assert.deepEqual(resolveLang({ path: 'Journal/FR/2026.md', rules, fallback: 'en' }), { code: 'fr', source: 'folder' });
  assert.deepEqual(resolveLang({ path: 'Journal/x.md', rules, fallback: 'nl' }), { code: 'en', source: 'folder' });
  assert.deepEqual(resolveLang({ path: 'Other/x.md', rules, fallback: 'nl' }), { code: 'nl', source: 'default' });
  assert.deepEqual(resolveLang({ path: 'Journal/FR/x.md', fmValue: 'it', rules, fallback: 'en' }), { code: 'it', source: 'note' });
  assert.deepEqual(resolveLang({ path: 'Journal/FR/x.md', fmValue: 'off', rules, fallback: 'en' }), { code: 'off', source: 'note' });
});
