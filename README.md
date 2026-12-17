# GLAS Publisher for Obsidian

Плагин публикует текущую заметку в GLAS и записывает ссылку в её frontmatter.

## Установка

Плагин пока не размещён в каталоге Community Plugins. Установить его можно через BRAT или вручную.

### Через BRAT

Этот способ не требует собирать плагин на своём компьютере.

1. В Obsidian откройте **Settings → Community plugins → Browse**, найдите **BRAT** (Beta Reviewers Auto-update Tester) и установите его.
2. Откройте настройки BRAT и нажмите **Add Beta Plugin**. Также можно вызвать команду **BRAT: Add a beta plugin for testing**.
3. Укажите репозиторий: [`dstarod/obsidian-glas`](https://github.com/dstarod/obsidian-glas).
4. Добавьте плагин и включите **GLAS Publisher** в **Settings → Community plugins**.

BRAT скачивает готовые `main.js`, `manifest.json` и `styles.css` из GitHub Release. Для этого в репозитории должен быть опубликован релиз с версией, совпадающей с `version` в `manifest.json`, и с этими файлами в release assets. [Руководство BRAT для разработчиков](https://github.com/TfTHacker/obsidian42-brat/blob/main/BRAT-DEVELOPER-GUIDE.md)

### Вручную

1. В корне проекта установите зависимости и соберите плагин:

   ```sh
   npm install
   npm run build
   ```

   Сборка создаст `main.js`.
2. В хранилище Obsidian создайте папку `.obsidian/plugins/glas-publisher/`.
3. Скопируйте в неё файлы `main.js`, `manifest.json` и `styles.css`.
4. В Obsidian откройте **Settings → Community plugins**. Если включён Restricted mode, отключите его, затем включите **GLAS Publisher** в списке установленных плагинов. При необходимости перезагрузите Obsidian.

## Первый запуск

1. Создайте API-ключ в личном кабинете GLAS.
2. Откройте настройки **GLAS Publisher** и укажите API-ключ и имя автора по умолчанию.
3. Откройте заметку, вызовите команду **Опубликовать заметку**, проверьте предпросмотр и подтвердите публикацию.

Если у заметки нет `glas_document_id`, команда сразу публикует её через `POST /publications`. Если ID уже записан во frontmatter, команда обновляет документ через `PATCH /documents/{document_id}` и повторно публикует его через `POST /documents/{document_id}/publish`.

Для заголовка используется `title` из frontmatter, если он задан; иначе — первый Markdown-заголовок `# ...`, а при его отсутствии — имя файла. Для автора используется `author` из frontmatter, если он задан, иначе — имя автора из настроек. Текст заметки отправляется в поле `body`: заголовки `#` и `##` приводятся к `##`, заголовки `###` и глубже — к `###`. Если заголовок `#` использован как название публикации, он удаляется из тела; с `title` из frontmatter заголовки в тексте сохраняются. Курсив Obsidian в форме `*текст*` преобразуется в вариант GLAS `_текст_`. Маркеры кода при преобразовании сохраняются. Идентификатор записывается в `glas_document_id`; `glas_url` ведёт в редактор до публикации и на опубликованную страницу после неё.

## Текущее ограничение

Плагин отправляет Markdown как обычный текст `body`; форматирование нормализуется перед отправкой.
