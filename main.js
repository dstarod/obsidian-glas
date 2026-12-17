var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// main.ts
var main_exports = {};
__export(main_exports, {
  default: () => GlasPublisherPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian = require("obsidian");
var API_BASE = "https://glas.su/api/public/v1";
var DRAFT_PROPERTY = "glas_document_id";
var PUBLICATION_URL_PROPERTY = "glas_url";
var DEFAULT_SETTINGS = { apiKey: "", author: "" };
var GlasPublisherPlugin = class extends import_obsidian.Plugin {
  constructor() {
    super(...arguments);
    this.settings = DEFAULT_SETTINGS;
  }
  async onload() {
    await this.loadSettings();
    this.addSettingTab(new GlasSettingTab(this.app, this));
    this.addCommand({
      id: "publish-current-note-to-glas",
      name: "\u041E\u043F\u0443\u0431\u043B\u0438\u043A\u043E\u0432\u0430\u0442\u044C \u0437\u0430\u043C\u0435\u0442\u043A\u0443",
      callback: () => this.publishNote()
    });
  }
  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
  async publishNote() {
    if (!this.requireApiKey())
      return;
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      new import_obsidian.Notice("\u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0437\u0430\u043C\u0435\u0442\u043A\u0443, \u043A\u043E\u0442\u043E\u0440\u0443\u044E \u043D\u0443\u0436\u043D\u043E \u043E\u043F\u0443\u0431\u043B\u0438\u043A\u043E\u0432\u0430\u0442\u044C \u0432 GLAS.");
      return;
    }
    const content = await this.app.vault.read(file);
    const { title, body, author } = this.getNotePayload(file, content);
    let existingDocumentPatched = false;
    new DraftPreviewModal(this.app, title, body, async () => {
      var _a, _b, _c, _d;
      try {
        const frontmatter = (_a = this.app.metadataCache.getFileCache(file)) == null ? void 0 : _a.frontmatter;
        const existingIdValue = frontmatter == null ? void 0 : frontmatter[DRAFT_PROPERTY];
        const existingId = typeof existingIdValue === "string" && existingIdValue.trim() ? existingIdValue.trim() : void 0;
        let result;
        if (existingId) {
          await this.api(`/documents/${encodeURIComponent(existingId)}`, "PATCH", { title, author, body });
          existingDocumentPatched = true;
          result = await this.api(`/documents/${encodeURIComponent(existingId)}/publish`, "POST", {});
        } else {
          result = await this.api("/publications", "POST", { title, author, body });
        }
        const documentId = (_b = getString(result, ["document_id", "id"])) != null ? _b : existingId;
        if (!documentId)
          throw new Error("GLAS \u043D\u0435 \u0432\u0435\u0440\u043D\u0443\u043B document_id.");
        const url = getString(result, ["canonical_path", "short_path", "url", "public_url", "publication_url", "link"]);
        const status = getString(result, ["status"]);
        const existingLink = typeof (frontmatter == null ? void 0 : frontmatter[PUBLICATION_URL_PROPERTY]) === "string" ? String(frontmatter[PUBLICATION_URL_PROPERTY]) : void 0;
        const editorUrl = `https://glas.su/editor/${encodeURIComponent(documentId)}`;
        const glasLink = status === "published" ? (_c = url != null ? url : existingLink) != null ? _c : editorUrl : status === "accepted" ? existingLink != null ? existingLink : editorUrl : (_d = url != null ? url : existingLink) != null ? _d : editorUrl;
        await this.setFrontmatter(file, DRAFT_PROPERTY, documentId);
        await this.setFrontmatter(file, PUBLICATION_URL_PROPERTY, glasLink);
        await this.removeFrontmatter(file, "glas-link");
        await this.removeFrontmatter(file, "glas-published");
        const message = status === "accepted" ? `\u041F\u0443\u0431\u043B\u0438\u043A\u0430\u0446\u0438\u044F \u043F\u0440\u0438\u043D\u044F\u0442\u0430 \u0432 \u043E\u0431\u0440\u0430\u0431\u043E\u0442\u043A\u0443: ${url != null ? url : `https://glas.su/editor/${encodeURIComponent(documentId)}`}` : url ? `\u041E\u043F\u0443\u0431\u043B\u0438\u043A\u043E\u0432\u0430\u043D\u043E: ${url}` : "\u0417\u0430\u043F\u0440\u043E\u0441 \u043D\u0430 \u043F\u0443\u0431\u043B\u0438\u043A\u0430\u0446\u0438\u044E \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D.";
        new import_obsidian.Notice(message, 8e3);
      } catch (error) {
        const prefix = existingDocumentPatched ? "\u0414\u043E\u043A\u0443\u043C\u0435\u043D\u0442 GLAS \u043E\u0431\u043D\u043E\u0432\u043B\u0451\u043D, \u043D\u043E \u043F\u0443\u0431\u043B\u0438\u043A\u0430\u0446\u0438\u044F \u043D\u0435 \u0443\u0434\u0430\u043B\u0430\u0441\u044C" : "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u043F\u0443\u0431\u043B\u0438\u043A\u043E\u0432\u0430\u0442\u044C \u0437\u0430\u043C\u0435\u0442\u043A\u0443 \u0432 GLAS";
        new import_obsidian.Notice(`${prefix}: ${errorMessage(error)}`, 8e3);
      }
    }, "\u041E\u043F\u0443\u0431\u043B\u0438\u043A\u043E\u0432\u0430\u0442\u044C", "\u041F\u0440\u0435\u0434\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440 \u043F\u0443\u0431\u043B\u0438\u043A\u0430\u0446\u0438\u0438 GLAS").open();
  }
  getNotePayload(file, content) {
    var _a;
    const frontmatter = (_a = this.app.metadataCache.getFileCache(file)) == null ? void 0 : _a.frontmatter;
    const frontmatterTitle = typeof (frontmatter == null ? void 0 : frontmatter.title) === "string" ? frontmatter.title.trim() : "";
    const parsedNote = splitNote(content, file.basename, Boolean(frontmatterTitle));
    const authorValue = frontmatter == null ? void 0 : frontmatter.author;
    return {
      title: frontmatterTitle || parsedNote.title,
      author: typeof authorValue === "string" && authorValue.trim() ? authorValue.trim() : this.settings.author,
      body: parsedNote.body
    };
  }
  requireApiKey() {
    if (this.settings.apiKey.trim())
      return true;
    new import_obsidian.Notice("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0443\u043A\u0430\u0436\u0438\u0442\u0435 API-\u043A\u043B\u044E\u0447 GLAS \u0432 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0430\u0445 \u043F\u043B\u0430\u0433\u0438\u043D\u0430.");
    return false;
  }
  async api(path, method, body) {
    const response = await (0, import_obsidian.requestUrl)({
      url: `${API_BASE}${path}`,
      method,
      headers: {
        "Authorization": `Bearer ${this.settings.apiKey.trim()}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body),
      throw: false
    });
    let data;
    try {
      data = response.json;
    } catch (e) {
      data = response.text;
    }
    if (response.status < 200 || response.status >= 300) {
      const detail = isRecord(data) ? getString(data, ["message", "detail", "error"]) : void 0;
      throw new Error(detail != null ? detail : `HTTP ${response.status}`);
    }
    return data;
  }
  async setFrontmatter(file, key, value) {
    await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
      frontmatter[key] = value;
    });
  }
  async removeFrontmatter(file, key) {
    await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
      delete frontmatter[key];
    });
  }
};
var DraftPreviewModal = class extends import_obsidian.Modal {
  constructor(app, title, body, onSave, actionLabel = "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A", modalTitle = "\u041F\u0440\u0435\u0434\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A\u0430 GLAS") {
    super(app);
    this.title = title;
    this.body = body;
    this.onSave = onSave;
    this.actionLabel = actionLabel;
    this.modalTitle = modalTitle;
  }
  onOpen() {
    this.titleEl.setText(this.modalTitle);
    this.contentEl.createEl("p", { text: this.title, cls: "glas-preview-title" });
    const preview = this.contentEl.createEl("pre", { cls: "glas-preview-body" });
    preview.setText(this.body.slice(0, 4e3) + (this.body.length > 4e3 ? "\n\u2026" : ""));
    this.contentEl.createEl("p", {
      text: "\u0422\u0435\u043A\u0441\u0442 \u0431\u0443\u0434\u0435\u0442 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D \u0432 GLAS \u043A\u0430\u043A \u0441\u043E\u0434\u0435\u0440\u0436\u0438\u043C\u043E\u0435 body.",
      cls: "glas-preview-note"
    });
    new import_obsidian.Setting(this.contentEl).addButton((button) => button.setButtonText(this.actionLabel).setCta().onClick(async () => {
      button.setDisabled(true);
      this.close();
      await this.onSave();
    })).addButton((button) => button.setButtonText("\u041E\u0442\u043C\u0435\u043D\u0430").onClick(() => this.close()));
  }
  onClose() {
    this.contentEl.empty();
  }
};
var GlasSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "GLAS Publisher" });
    containerEl.createEl("p", {
      text: "\u041F\u043B\u0430\u0433\u0438\u043D \u043F\u0443\u0431\u043B\u0438\u043A\u0443\u0435\u0442 \u0437\u0430\u043C\u0435\u0442\u043A\u0438 \u0432 \u0441\u0435\u0440\u0432\u0438\u0441\u0435 glas.su. \u041A\u043E\u043C\u0430\u043D\u0434\u0430 \xAB\u041E\u043F\u0443\u0431\u043B\u0438\u043A\u043E\u0432\u0430\u0442\u044C \u0437\u0430\u043C\u0435\u0442\u043A\u0443\xBB \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0435\u0442 \u043F\u0440\u0435\u0434\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440: \u0434\u043B\u044F \u043D\u043E\u0432\u043E\u0439 \u0437\u0430\u043C\u0435\u0442\u043A\u0438 \u0441\u043E\u0437\u0434\u0430\u0451\u0442\u0441\u044F \u043F\u0443\u0431\u043B\u0438\u043A\u0430\u0446\u0438\u044F, \u0430 \u0435\u0441\u043B\u0438 \u0432 frontmatter \u0443\u0436\u0435 \u0435\u0441\u0442\u044C glas_document_id \u2014 \u0437\u0430\u043F\u0438\u0441\u044C \u043E\u0431\u043D\u043E\u0432\u043B\u044F\u0435\u0442\u0441\u044F \u0438 \u043F\u0443\u0431\u043B\u0438\u043A\u0443\u0435\u0442\u0441\u044F \u043F\u043E\u0432\u0442\u043E\u0440\u043D\u043E. \u0418\u0434\u0435\u043D\u0442\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440 \u0438 \u0441\u0441\u044B\u043B\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u044E\u0442\u0441\u044F \u0432 \u0441\u0432\u043E\u0439\u0441\u0442\u0432\u0430\u0445 glas_document_id \u0438 glas_url."
    });
    const support = containerEl.createEl("p");
    support.appendText("\u041F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0442\u0435 \u0430\u0432\u0442\u043E\u0440\u0430 \u0441\u0435\u0440\u0432\u0438\u0441\u0430: ");
    support.createEl("a", { text: "glas.su", href: "https://glas.su" });
    new import_obsidian.Setting(containerEl).setName("API-\u043A\u043B\u044E\u0447").setDesc("\u041A\u043B\u044E\u0447 GLAS \u0438\u0437 \u043B\u0438\u0447\u043D\u043E\u0433\u043E \u043A\u0430\u0431\u0438\u043D\u0435\u0442\u0430. \u0425\u0440\u0430\u043D\u0438\u0442\u0441\u044F \u0432 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0430\u0445 \u043F\u043B\u0430\u0433\u0438\u043D\u0430 \u0432 \u044D\u0442\u043E\u043C \u0445\u0440\u0430\u043D\u0438\u043B\u0438\u0449\u0435.").addText((text) => {
      text.setPlaceholder("gls_\u2026").setValue(this.plugin.settings.apiKey);
      text.inputEl.type = "password";
      text.onChange(async (value) => {
        this.plugin.settings.apiKey = value.trim();
        await this.plugin.saveSettings();
      });
    });
    new import_obsidian.Setting(containerEl).setName("\u0410\u0432\u0442\u043E\u0440 \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E").setDesc("\u0418\u043C\u044F \u0430\u0432\u0442\u043E\u0440\u0430, \u043F\u0435\u0440\u0435\u0434\u0430\u0432\u0430\u0435\u043C\u043E\u0435 \u043F\u0440\u0438 \u0441\u043E\u0437\u0434\u0430\u043D\u0438\u0438 \u0438\u043B\u0438 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0438 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A\u0430.").addText((text) => text.setPlaceholder("\u0418\u043C\u044F \u0430\u0432\u0442\u043E\u0440\u0430").setValue(this.plugin.settings.author).onChange(async (value) => {
      this.plugin.settings.author = value.trim();
      await this.plugin.saveSettings();
    }));
  }
};
function splitNote(content, fallbackTitle, preserveHeadings) {
  var _a;
  const withoutFrontmatter = content.replace(/^---\s*\n[\s\S]*?\n---\s*\n?/, "");
  const firstHeading = withoutFrontmatter.match(/^#\s+(.+)\s*$/m);
  const title = ((_a = firstHeading == null ? void 0 : firstHeading[1]) == null ? void 0 : _a.trim()) || fallbackTitle;
  const markdownBody = firstHeading && !preserveHeadings ? withoutFrontmatter.replace(/^#\s+.+\s*\n?/, "").trim() : withoutFrontmatter.trim();
  return { title, body: normalizeForGlas(markdownBody) };
}
function normalizeForGlas(markdown) {
  const codePattern = /(```[\s\S]*?```|~~~[\s\S]*?~~~|`+[^`\n]*`+)/g;
  return markdown.split(codePattern).map((part, index) => {
    if (index % 2 === 1)
      return part;
    return part.replace(/^(#{1,})[ \t]+(.*)$/gm, (_match, markers, text) => {
      const level = markers.length <= 2 ? 2 : 3;
      return `${"#".repeat(level)} ${text}`;
    }).replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1_$2_");
  }).join("");
}
function isRecord(value) {
  return typeof value === "object" && value !== null;
}
function getString(value, keys) {
  for (const key of keys)
    if (typeof value[key] === "string")
      return value[key];
  return void 0;
}
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
