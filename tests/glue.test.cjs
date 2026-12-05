// Loads the built main.js with a mocked 'obsidian' module and a real CodeMirror EditorView
// (jsdom), then types through the plugin's input handler and Backspace keymap.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('module');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
for (const k of ['window', 'document', 'navigator', 'MutationObserver', 'requestAnimationFrame', 'getComputedStyle', 'HTMLElement', 'Node', 'DOMRect'])
  if (!(k in global) || k === 'navigator') try { Object.defineProperty(global, k, { value: dom.window[k] ?? (() => 0), configurable: true }); } catch {}
global.requestAnimationFrame = global.requestAnimationFrame || (f => setTimeout(f, 0));
dom.window.document.createRange = () => ({ setEnd() {}, setStart() {}, getBoundingClientRect: () => ({}), getClientRects: () => [] });

const { StateField, EditorState, EditorSelection } = require('@codemirror/state');
const { EditorView, keymap } = require('@codemirror/view');

let fileForView = null, frontmatter = {}, saved = {};
const editorInfoField = StateField.define({ create: () => ({ file: fileForView }), update: v => v });
const commands = {};
class Plugin {
  constructor(app) { this.app = app; this.exts = []; }
  registerEditorExtension(e) { this.exts.push(e); }
  addCommand(c) { commands[c.id] = c; }
  addSettingTab() {} registerEvent() {} registerDomEvent() {}
  addStatusBarItem() { const el = dom.window.document.createElement('div'); el.addClass = () => {}; el.setText = t => { el.textContent = t; }; el.hide = () => {}; el.show = () => {}; return el; }
  async loadData() { return saved; } async saveData(d) { saved = d; }
}
const notices = [];
const obsidian = {
  Plugin, PluginSettingTab: class {}, Setting: class {}, FuzzySuggestModal: class {}, MarkdownView: class {}, TFile: class {},
  Notice: class { constructor(m) { notices.push(m); } }, editorInfoField, getLanguage: () => 'fr',
};
const load = Module._load;
Module._load = function (req, ...rest) { return req === 'obsidian' ? obsidian : load.call(this, req, ...rest); };
const Main = require('../main.js').default;

const app = {
  metadataCache: { getFileCache: () => ({ frontmatter }), on: () => ({}) },
  workspace: { on: () => ({}), getActiveFile: () => null, getActiveViewOfType: () => null },
  fileManager: { processFrontMatter: async () => {} },
};

async function makeView(doc, file = { path: 'Notes/x.md', extension: 'md' }) {
  fileForView = file;
  const plugin = new Main(app);
  await plugin.onload();
  const view = new EditorView({ state: EditorState.create({ doc, extensions: [editorInfoField, ...plugin.exts], selection: EditorSelection.cursor(doc.length) }), parent: document.body });
  return { plugin, view };
}
function typeInto(view, keys) {
  const handlers = view.state.facet(EditorView.inputHandler);
  for (const ch of keys) {
    const { from, to } = view.state.selection.main;
    const insert = () => view.state.update({ changes: { from, to, insert: ch }, selection: { anchor: from + ch.length } });
    if (!handlers.some(h => h(view, from, to, ch, insert))) view.dispatch(insert());
  }
}
function backspace(view) {
  const bindings = view.state.facet(keymap).flat().filter(b => b.key === 'Backspace');
  return bindings.some(b => b.run(view));
}
const N = ' ', B = ' ';

test('default language follows the Obsidian UI language (fr), types French', async () => {
  frontmatter = {}; saved = {};
  const { view } = await makeView('');
  typeInto(view, 'Il dit "oui" !');
  assert.equal(view.state.doc.toString(), `Il dit «${N}oui${N}»${N}!`);
});

test('note property lang wins; Backspace restores what was typed', async () => {
  frontmatter = { lang: 'de' }; saved = {};
  const { view } = await makeView('---\nlang: de\n---\n');
  typeInto(view, 'Er sagte "ja');
  assert.ok(view.state.doc.toString().endsWith('Er sagte „ja'));
  typeInto(view, '"');
  assert.ok(view.state.doc.toString().endsWith('„ja“'));
  assert.equal(backspace(view), true);
  assert.ok(view.state.doc.toString().endsWith('„ja"'), JSON.stringify(view.state.doc.toString()));
  assert.equal(backspace(view), false); // a second Backspace is a normal delete
});

test('folder rule and off', async () => {
  frontmatter = {}; saved = { folderRules: 'Work = en\nCode = off' };
  let { view } = await makeView('', { path: 'Work/a.md', extension: 'md' });
  typeInto(view, `it's "fine"`);
  assert.equal(view.state.doc.toString(), 'it’s “fine”');
  ({ view } = await makeView('', { path: 'Code/a.md', extension: 'md' }));
  typeInto(view, `it's "raw"`);
  assert.equal(view.state.doc.toString(), `it's "raw"`);
});

test('quote over a selection wraps it; nothing inside code', async () => {
  frontmatter = { lang: 'en' }; saved = {};
  const { view } = await makeView('pick word here');
  view.dispatch({ selection: { anchor: 5, head: 9 } });
  typeInto(view, '"');
  assert.equal(view.state.doc.toString(), 'pick “word” here');
  view.dispatch({ selection: { anchor: view.state.doc.length } });
  typeInto(view, ' `a "b" -- c`');
  assert.equal(view.state.doc.toString(), 'pick “word” here `a "b" -- c`');
});

test('fix command on the whole note', async () => {
  frontmatter = { lang: 'fr' }; saved = {};
  const { plugin } = await makeView('');
  let value = '---\nlang: fr\n---\nC\'est "vrai" ?\n`"code"`';
  const editor = {
    getValue: () => value, somethingSelected: () => false,
    posToOffset: p => p, offsetToPos: o => o,
    transaction: ({ changes: [c] }) => { value = value.slice(0, c.from) + c.text + value.slice(c.to); },
  };
  commands['fix-note'].editorCallback(editor, { file: { path: 'a.md', extension: 'md' } });
  assert.equal(value, `---\nlang: fr\n---\nC’est «${N}vrai${N}»${N}?\n\`"code"\``);
  assert.match(notices.at(-1), /^4 typographic fixes \(Français\)/);
});
