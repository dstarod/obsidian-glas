import { App, Modal, Notice, Plugin, PluginSettingTab, Setting, TFile, requestUrl } from 'obsidian';

const API_BASE = 'https://glas.su/api/public/v1';
const DRAFT_PROPERTY = 'glas_document_id';
const PUBLICATION_URL_PROPERTY = 'glas_url';

interface GlasSettings {
	apiKey: string;
	author: string;
}

const DEFAULT_SETTINGS: GlasSettings = { apiKey: '', author: '' };

interface ApiResult {
	[key: string]: unknown;
}

export default class GlasPublisherPlugin extends Plugin {
	settings: GlasSettings = DEFAULT_SETTINGS;

	async onload() {
		await this.loadSettings();
		this.addSettingTab(new GlasSettingTab(this.app, this));

		this.addCommand({
			id: 'publish-current-note-to-glas',
			name: 'Опубликовать заметку',
			callback: () => this.publishNote(),
		});
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	private async publishNote() {
		if (!this.requireApiKey()) return;
		const file = this.app.workspace.getActiveFile();
		if (!file) {
			new Notice('Откройте заметку, которую нужно опубликовать в GLAS.');
			return;
		}

		const content = await this.app.vault.read(file);
		const { title, body, author } = this.getNotePayload(file, content);
		let existingDocumentPatched = false;
		new DraftPreviewModal(this.app, title, body, async () => {
			try {
				const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
				const existingIdValue = frontmatter?.[DRAFT_PROPERTY];
				const existingId = typeof existingIdValue === 'string' && existingIdValue.trim() ? existingIdValue.trim() : undefined;
				let result: ApiResult;
				if (existingId) {
					await this.api<ApiResult>(`/documents/${encodeURIComponent(existingId)}`, 'PATCH', { title, author, body });
					existingDocumentPatched = true;
					result = await this.api<ApiResult>(`/documents/${encodeURIComponent(existingId)}/publish`, 'POST', {});
				} else {
					result = await this.api<ApiResult>('/publications', 'POST', { title, author, body });
				}
				const documentId = getString(result, ['document_id', 'id']) ?? existingId;
				if (!documentId) throw new Error('GLAS не вернул document_id.');
				const url = getString(result, ['canonical_path', 'short_path', 'url', 'public_url', 'publication_url', 'link']);
				const status = getString(result, ['status']);
				const existingLink = typeof frontmatter?.[PUBLICATION_URL_PROPERTY] === 'string'
					? String(frontmatter[PUBLICATION_URL_PROPERTY])
					: undefined;
				const editorUrl = `https://glas.su/editor/${encodeURIComponent(documentId)}`;
				const glasLink = status === 'published'
					? (url ?? existingLink ?? editorUrl)
					: status === 'accepted'
						? (existingLink ?? editorUrl)
						: (url ?? existingLink ?? editorUrl);
				await this.setFrontmatter(file, DRAFT_PROPERTY, documentId);
				await this.setFrontmatter(file, PUBLICATION_URL_PROPERTY, glasLink);
				await this.removeFrontmatter(file, 'glas-link');
				await this.removeFrontmatter(file, 'glas-published');
				const message = status === 'accepted'
					? `Публикация принята в обработку: ${url ?? `https://glas.su/editor/${encodeURIComponent(documentId)}`}`
					: url
						? `Опубликовано: ${url}`
						: 'Запрос на публикацию отправлен.';
				new Notice(message, 8000);
			} catch (error) {
				const prefix = existingDocumentPatched
					? 'Документ GLAS обновлён, но публикация не удалась'
					: 'Не удалось опубликовать заметку в GLAS';
				new Notice(`${prefix}: ${errorMessage(error)}`, 8000);
			}
		}, 'Опубликовать', 'Предпросмотр публикации GLAS').open();
	}

	private getNotePayload(file: TFile, content: string): { title: string; author: string; body: string } {
		const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
		const frontmatterTitle = typeof frontmatter?.title === 'string' ? frontmatter.title.trim() : '';
		const parsedNote = splitNote(content, file.basename, Boolean(frontmatterTitle));
		const authorValue = frontmatter?.author;
		return {
			title: frontmatterTitle || parsedNote.title,
			author: typeof authorValue === 'string' && authorValue.trim() ? authorValue.trim() : this.settings.author,
			body: parsedNote.body,
		};
	}

	private requireApiKey(): boolean {
		if (this.settings.apiKey.trim()) return true;
		new Notice('Сначала укажите API-ключ GLAS в настройках плагина.');
		return false;
	}

	private async api<T>(path: string, method: 'POST' | 'PATCH', body: ApiResult): Promise<T> {
		const response = await requestUrl({
			url: `${API_BASE}${path}`,
			method,
			headers: {
				'Authorization': `Bearer ${this.settings.apiKey.trim()}`,
				'Content-Type': 'application/json',
			},
			body: JSON.stringify(body),
			throw: false,
		});
		let data: unknown;
		try { data = response.json; } catch { data = response.text; }
		if (response.status < 200 || response.status >= 300) {
			const detail = isRecord(data) ? getString(data, ['message', 'detail', 'error']) : undefined;
			throw new Error(detail ?? `HTTP ${response.status}`);
		}
		return data as T;
	}

	private async setFrontmatter(file: TFile, key: string, value: string | boolean) {
		await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
			frontmatter[key] = value;
		});
	}

	private async removeFrontmatter(file: TFile, key: string) {
		await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
			delete frontmatter[key];
		});
	}
}

class DraftPreviewModal extends Modal {
	constructor(
		app: App,
		private title: string,
		private body: string,
		private onSave: () => Promise<void>,
		private actionLabel = 'Сохранить черновик',
		private modalTitle = 'Предпросмотр черновика GLAS',
	) {
		super(app);
	}

	onOpen() {
		this.titleEl.setText(this.modalTitle);
		this.contentEl.createEl('p', { text: this.title, cls: 'glas-preview-title' });
		const preview = this.contentEl.createEl('pre', { cls: 'glas-preview-body' });
		preview.setText(this.body.slice(0, 4000) + (this.body.length > 4000 ? '\n…' : ''));
		this.contentEl.createEl('p', {
			text: 'Текст будет отправлен в GLAS как содержимое body.',
			cls: 'glas-preview-note',
		});
		new Setting(this.contentEl)
			.addButton((button) => button.setButtonText(this.actionLabel).setCta().onClick(async () => {
				button.setDisabled(true);
				this.close();
				await this.onSave();
			}))
			.addButton((button) => button.setButtonText('Отмена').onClick(() => this.close()));
	}

	onClose() { this.contentEl.empty(); }
}

class GlasSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: GlasPublisherPlugin) { super(app, plugin); }

	display() {
		const { containerEl } = this;
		containerEl.empty();
		containerEl.createEl('h2', { text: 'GLAS Publisher' });
		containerEl.createEl('p', {
			text: 'Плагин публикует заметки в сервисе glas.su. Команда «Опубликовать заметку» показывает предпросмотр: для новой заметки создаётся публикация, а если в frontmatter уже есть glas_document_id — запись обновляется и публикуется повторно. Идентификатор и ссылка сохраняются в свойствах glas_document_id и glas_url.',
		});
		const support = containerEl.createEl('p');
		support.appendText('Поддержите автора сервиса: ');
		support.createEl('a', { text: 'glas.su', href: 'https://glas.su' });
		new Setting(containerEl)
			.setName('API-ключ')
			.setDesc('Ключ GLAS из личного кабинета. Хранится в настройках плагина в этом хранилище.')
			.addText((text) => {
				text.setPlaceholder('gls_…').setValue(this.plugin.settings.apiKey);
				text.inputEl.type = 'password';
				text.onChange(async (value) => {
					this.plugin.settings.apiKey = value.trim();
					await this.plugin.saveSettings();
				});
			});
		new Setting(containerEl)
			.setName('Автор по умолчанию')
			.setDesc('Имя автора, передаваемое при создании или обновлении черновика.')
			.addText((text) => text.setPlaceholder('Имя автора').setValue(this.plugin.settings.author).onChange(async (value) => {
				this.plugin.settings.author = value.trim();
				await this.plugin.saveSettings();
			}));
	}
}

function splitNote(content: string, fallbackTitle: string, preserveHeadings: boolean): { title: string; body: string } {
	const withoutFrontmatter = content.replace(/^---\s*\n[\s\S]*?\n---\s*\n?/, '');
	const firstHeading = withoutFrontmatter.match(/^#\s+(.+)\s*$/m);
	const title = firstHeading?.[1]?.trim() || fallbackTitle;
	const markdownBody = firstHeading && !preserveHeadings
		? withoutFrontmatter.replace(/^#\s+.+\s*\n?/, '').trim()
		: withoutFrontmatter.trim();
	return { title, body: normalizeForGlas(markdownBody) };
}

/** GLAS uses underscore markers for italic text, while Obsidian commonly writes *italic*. */
function normalizeForGlas(markdown: string): string {
	const codePattern = /(```[\s\S]*?```|~~~[\s\S]*?~~~|`+[^`\n]*`+)/g;
	return markdown.split(codePattern).map((part, index) => {
		// Alternating split parts that matched codePattern are code and must stay untouched.
		if (index % 2 === 1) return part;
		return part
			.replace(/^(#{1,})[ \t]+(.*)$/gm, (_match, markers: string, text: string) => {
				const level = markers.length <= 2 ? 2 : 3;
				return `${'#'.repeat(level)} ${text}`;
			})
			.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1_$2_');
	}).join('');
}

function isRecord(value: unknown): value is ApiResult {
	return typeof value === 'object' && value !== null;
}

function getString(value: ApiResult, keys: string[]): string | undefined {
	for (const key of keys) if (typeof value[key] === 'string') return value[key] as string;
	return undefined;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
