import { Prec, StateEffect, StateField, EditorState, Transaction } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import {
  App, Editor, FuzzySuggestModal, MarkdownView, Notice, Plugin, PluginSettingTab, Setting, TFile,
  editorInfoField, getLanguage,
} from 'obsidian';
import { DEFAULT_OPTIONS, Options, onType } from './engine';
import { fixText } from './fix';
import { getLang, Lang, LANGS, NBSP, NNBSP, normalizeLang, OFF } from './langs';
import { isProtectedAtEnd } from './protect';
import { FolderRule, parseFolderRules, resolveLang } from './resolve';

interface Settings extends Options {
  asYouType: boolean;
  defaultLang: string;
  folderRules: string;
  statusBar: boolean;
}

/** Above this size the as-you-type check only looks at the last part of the note. */
const MAX_SCAN = 50_000; // ~5 ms per key on a laptop

// --- Backspace right after a substitution restores what was typed ---------------------------
interface Last { at: number; inserted: string; original: string }
const setLast = StateEffect.define<Last | null>();
const lastField = StateField.define<Last | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(setLast)) return e.value;
    if (tr.docChanged || tr.selection) return null;
    return v;
  },
});

export default class LanguageTypography extends Plugin {
  settings!: Settings;
  private rules: FolderRule[] = [];
  private status: HTMLElement | null = null;

  async onload() {
    await this.loadSettings();
    this.registerEditorExtension([
      lastField,
      Prec.highest(EditorView.inputHandler.of((view, from, to, text) => this.handleInput(view, from, to, text))),
      Prec.highest(keymap.of([{ key: 'Backspace', run: view => this.undoLast(view) }])),
    ]);

    this.addCommand({
      id: 'fix-note',
      name: 'Fix typography in this note (or the selection)',
      editorCallback: (editor, ctx) => this.fixEditor(editor, ctx.file ?? null),
    });
    this.addCommand({
      id: 'toggle-as-you-type',
      name: 'Turn typography as you type on/off',
      callback: async () => {
        this.settings.asYouType = !this.settings.asYouType;
        await this.saveSettings();
        new Notice(`Typography as you type: ${this.settings.asYouType ? 'on' : 'off'}`);
      },
    });
    this.addCommand({
      id: 'set-note-language',
      name: 'Set the language of this note',
      checkCallback: checking => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== 'md') return false;
        if (!checking) this.pickLanguage(file);
        return true;
      },
    });

    this.addSettingTab(new TypographySettingTab(this.app, this));
    this.setupStatusBar();
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.refreshStatus()));
    this.registerEvent(this.app.metadataCache.on('changed', f => { if (f === this.app.workspace.getActiveFile()) this.refreshStatus(); }));
  }

  // --- language ----------------------------------------------------------------------------
  languageFor(file: TFile | null, text?: string): { lang: Lang | null; code: string; source: string } {
    const fm = file ? this.app.metadataCache.getFileCache(file)?.frontmatter : undefined;
    const r = resolveLang({
      text, fmValue: fm?.lang ?? fm?.language, path: file?.path, rules: this.rules, fallback: this.settings.defaultLang,
    });
    return { lang: r.code === OFF ? null : getLang(r.code) ?? null, code: r.code, source: r.source };
  }

  private viewLang(state: EditorState): Lang | null {
    const file = state.field(editorInfoField, false)?.file ?? null;
    const head = state.doc.sliceString(0, Math.min(state.doc.length, 4000));
    return this.languageFor(file, head).lang;
  }

  // --- as you type -------------------------------------------------------------------------
  private handleInput(view: EditorView, from: number, to: number, text: string): boolean {
    if (!this.settings.asYouType || view.composing || text.length !== 1) return false;
    const state = view.state;
    if (state.selection.ranges.length !== 1 || state.readOnly) return false;
    const lang = this.viewLang(state);
    if (!lang) return false;

    const start = from <= MAX_SCAN ? 0 : state.doc.lineAt(from - MAX_SCAN).from;
    if (isProtectedAtEnd(state.doc.sliceString(start, from))) return false;

    // a quote typed over a selection wraps it
    if (from !== to) {
      if ((text !== '"' && text !== "'") || !this.settings.quotes) return false;
      const fr = !!lang.frenchSpacing && this.settings.frenchSpacing;
      const sp = fr ? (this.settings.frenchNarrow ? NNBSP : NBSP) : '';
      const [o, c] = text === '"' ? lang.dq : lang.sq;
      const pad = o === '«' ? sp : '';
      view.dispatch({
        changes: [{ from, insert: o + pad }, { from: to, insert: pad + c }],
        selection: { anchor: from + o.length + pad.length, head: to + o.length + pad.length },
        userEvent: 'input.type',
      });
      return true;
    }

    const line = state.doc.lineAt(from);
    const before = state.doc.sliceString(line.from, from);
    const after = state.doc.sliceString(to, line.to);
    const e = onType(before, text, after, lang, this.settings);
    if (!e || (e.del === 0 && e.insert === text)) return false;
    const a = from - e.del;
    const original = state.doc.sliceString(a, from) + text;
    view.dispatch({
      changes: { from: a, to, insert: e.insert },
      selection: { anchor: a + e.insert.length },
      effects: setLast.of(e.insert === '' ? null : { at: a + e.insert.length, inserted: e.insert, original }),
      userEvent: 'input.type',
      annotations: Transaction.addToHistory.of(true),
    });
    return true;
  }

  private undoLast(view: EditorView): boolean {
    const last = view.state.field(lastField, false);
    if (!last) return false;
    const sel = view.state.selection.main;
    if (!sel.empty || sel.head !== last.at) return false;
    const from = last.at - last.inserted.length;
    if (view.state.doc.sliceString(from, last.at) !== last.inserted) return false;
    view.dispatch({
      changes: { from, to: last.at, insert: last.original },
      selection: { anchor: from + last.original.length },
      effects: setLast.of(null),
      userEvent: 'delete.backward',
    });
    return true;
  }

  // --- fix command -------------------------------------------------------------------------
  private fixEditor(editor: Editor, file: TFile | null) {
    const full = editor.getValue();
    const { lang, code } = this.languageFor(file, full.slice(0, 4000));
    if (!lang) { new Notice(`Typography is off for this note (${code}).`); return; }
    const hasSel = editor.somethingSelected();
    const from = hasSel ? editor.posToOffset(editor.getCursor('from')) : 0;
    const to = hasSel ? editor.posToOffset(editor.getCursor('to')) : full.length;
    const r = fixText(full.slice(from, to), lang, this.settings, { full, offset: from });
    if (r.changes === 0) { new Notice(`Nothing to fix (${lang.label}).`); return; }
    // replace only the span that changed, so the cursor and scroll stay put
    const old = full.slice(from, to);
    let p = 0;
    while (p < old.length && p < r.text.length && old[p] === r.text[p]) p++;
    let s = 0;
    while (s < old.length - p && s < r.text.length - p && old[old.length - 1 - s] === r.text[r.text.length - 1 - s]) s++;
    editor.transaction({
      changes: [{
        from: editor.offsetToPos(from + p), to: editor.offsetToPos(to - s), text: r.text.slice(p, r.text.length - s),
      }],
    });
    new Notice(`${r.changes} typographic fix${r.changes === 1 ? '' : 'es'} (${lang.label}). Undo with Ctrl/Cmd+Z.`);
  }

  // --- language picker and status bar ------------------------------------------------------
  pickLanguage(file: TFile) {
    new LanguageModal(this.app, code => {
      void this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        if (code === null) { delete fm.lang; return; }
        fm.lang = code;
      }).then(() => this.refreshStatus());
    }).open();
  }

  private setupStatusBar() {
    if (!this.settings.statusBar) return;
    this.status = this.addStatusBarItem();
    this.status.addClass('mod-clickable');
    this.status.setAttribute('aria-label', 'Typography language (click to change for this note)');
    this.registerDomEvent(this.status, 'click', () => {
      const file = this.app.workspace.getActiveFile();
      if (file && file.extension === 'md') this.pickLanguage(file);
    });
    this.refreshStatus();
  }

  refreshStatus() {
    if (!this.status) return;
    const file = this.app.workspace.getActiveFile();
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!file || file.extension !== 'md' || !view) { this.status.hide(); return; }
    const { lang, source } = this.languageFor(file, view.editor.getValue().slice(0, 4000));
    this.status.show();
    const mark = source === 'note' ? '' : source === 'folder' ? ' (folder)' : ' (default)';
    this.status.setText(lang ? `${lang.dq[0]}${lang.dq[1]} ${lang.code}${mark}` : 'Typography off');
  }

  async loadSettings() {
    const saved = (await this.loadData()) ?? {};
    const ui = normalizeLang(safeLanguage()) ?? 'en';
    this.settings = { ...DEFAULT_OPTIONS, asYouType: true, defaultLang: ui, folderRules: '', statusBar: true, ...saved };
    this.rules = parseFolderRules(this.settings.folderRules);
  }

  async saveSettings() {
    this.rules = parseFolderRules(this.settings.folderRules);
    await this.saveData(this.settings);
    this.refreshStatus();
  }
}

function safeLanguage(): string {
  try { return getLanguage(); } catch { return 'en'; }
}

class LanguageModal extends FuzzySuggestModal<{ code: string | null; label: string }> {
  constructor(app: App, private onPick: (code: string | null) => void) {
    super(app);
    this.setPlaceholder('Language for this note (sets "lang" in its properties)');
  }
  getItems() {
    return [
      ...LANGS.map(l => ({ code: l.code, label: `${l.label} (${l.code})  ${l.dq[0]}…${l.dq[1]}` })),
      { code: OFF, label: 'Off: no typography in this note' },
      { code: null, label: 'Remove: use the folder rule or the default' },
    ];
  }
  getItemText(i: { code: string | null; label: string }) { return i.label; }
  onChooseItem(i: { code: string | null; label: string }) { this.onPick(i.code); }
}

class TypographySettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: LanguageTypography) { super(app, plugin); }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    const s = this.plugin.settings;
    const save = () => this.plugin.saveSettings();

    new Setting(containerEl).setName('Typography as you type')
      .setDesc('Off: only the "Fix typography" command changes text.')
      .addToggle(t => t.setValue(s.asYouType).onChange(async v => { s.asYouType = v; await save(); }));

    new Setting(containerEl).setName('Default language')
      .setDesc('Used when a note has no "lang" property and no folder rule matches.')
      .addDropdown(d => {
        for (const l of LANGS) d.addOption(l.code, `${l.label} ${l.dq[0]}…${l.dq[1]}`);
        d.addOption(OFF, 'Off');
        d.setValue(s.defaultLang).onChange(async v => { s.defaultLang = v; await save(); });
      });

    new Setting(containerEl).setName('Folder rules')
      .setDesc('One per line: "folder = language", e.g. "Journal/FR = fr". The deepest matching folder wins; a note\'s own "lang" property wins over all.')
      .addTextArea(t => {
        t.setPlaceholder('Journal/FR = fr\nWork/Berlin = de').setValue(s.folderRules)
          .onChange(async v => { s.folderRules = v; await save(); });
        t.inputEl.rows = 4;
      });

    new Setting(containerEl).setName('Substitutions').setHeading();
    const toggle = (key: keyof Options, name: string, desc: string) =>
      new Setting(containerEl).setName(name).setDesc(desc)
        .addToggle(t => t.setValue(s[key] as boolean).onChange(async v => { (s[key] as boolean) = v; await save(); }));
    toggle('quotes', 'Quotation marks', 'Straight " and \' become the quotes of the note\'s language.');
    toggle('apostrophe', 'Apostrophe', 'don\'t → don’t');
    toggle('dashes', 'Dashes', '-- → – and --- → — (never on rule lines, lists or tables).');
    toggle('ellipsis', 'Ellipsis', '... → …');
    toggle('arrows', 'Arrows', '-> → ← ↔ ⇒');
    toggle('plusMinus', 'Plus-minus', '+- → ±');
    toggle('frenchSpacing', 'French spacing', 'No-break space before ; : ! ? and inside « » in French notes.');
    toggle('frenchNarrow', 'Narrow spaces in French', 'Narrow no-break space (U+202F) before ; ! ? and inside « ». Off: regular no-break space.');
    new Setting(containerEl).setName('Show the language in the status bar')
      .setDesc('Click it to change the language of the note. Takes effect after a restart.')
      .addToggle(t => t.setValue(s.statusBar).onChange(async v => { s.statusBar = v; await save(); }));
  }
}
