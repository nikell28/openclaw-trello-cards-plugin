# Trello Cards - плагин для OpenClaw

Три агент-вызываемых инструмента для работы с карточками Trello:

- `trello_create_card` - создать карточку в столбце (по имени)
- `trello_update_card` - отредактировать карточку (имя / описание / срок / архив)
- `trello_move_card` - перенести карточку в другой столбец (по имени)

Столбцы указываются по имени (`To Do`, `In Progress`). Плагин сам резолвит
имя столбца в ID списка в рамках одной доски, заданной в конфиге.

---

## Что понадобится

- Node >= 22
- OpenClaw >= 2026.5.17 (первая версия с `openclaw/plugin-sdk/tool-plugin`)
- Trello API key и token: https://trello.com/app-key
- ID вашей доски Trello

### Как узнать ID доски

Откройте доску в браузере и добавьте `.json` к URL:
`https://trello.com/b/XXXXXXXX/my-board` -> `https://trello.com/b/XXXXXXXX.json`
Поле `id` в начале JSON - это и есть boardId. Либо короткий код `XXXXXXXX`
из URL тоже принимается API.

---

## Сборка и установка

Из директории `trello-cards/`:

```bash
npm install
npm run build
openclaw plugins build --entry ./dist/index.js
openclaw plugins validate --entry ./dist/index.js
```

Должно вывести: `Plugin trello-cards is valid.`

Установка в Gateway:

```bash
openclaw plugins install ./trello-cards
```

---

## Конфигурация (ключи и доска)

Секреты не хранятся в коде - они задаются в конфиге Gateway. Через CLI:

```bash
openclaw config set plugins.entries.trello-cards.config.key   "ВАШ_TRELLO_KEY"
openclaw config set plugins.entries.trello-cards.config.token "ВАШ_TRELLO_TOKEN"
openclaw config set plugins.entries.trello-cards.config.boardId "ВАШ_BOARD_ID"
openclaw config set plugins.entries.trello-cards.enabled true
```

Перезапуск Gateway, чтобы плагин подхватился:

```bash
openclaw gateway restart
```

Проверка, что инструменты видны:

```bash
openclaw plugins inspect trello-cards --runtime
```

---

## Использование

В чат-интерфейсе агента естественным языком:

- "Создай карточку 'Починить логин' в столбце To Do"
- "Перенеси карточку <id> в In Progress"
- "Обнови описание карточки <id> на ..."

Агент сам выберет нужный инструмент.

---

## Если инструмент не появился

Проверьте по порядку:

1. `openclaw plugins inspect trello-cards --runtime`
2. `openclaw.plugin.json` содержит `contracts.tools` с тремя именами
3. `package.json` -> `openclaw.extensions: ["./dist/index.js"]`
4. Gateway перезапущен после установки

---

## Публикация через CI (GitHub Packages)

CI настроен в `.github/workflows/publish.yml` и срабатывает на пуш тега `vX.Y.Z`.

### Разовая подготовка

1. Замените `@OWNER` в `package.json` (поле `name` и `repository.url`) на ваш
   GitHub-логин или имя организации. Имя пакета для GitHub Packages обязано
   быть scoped: `@ваш-логин/openclaw-plugin-trello-cards`.
2. Создайте публичный репозиторий с именем `openclaw-plugin-trello-cards`.

CI использует встроенный `GITHUB_TOKEN` - отдельный секрет для публикации
заводить не нужно.

### Выпуск версии

```bash
# версия в package.json должна совпадать с тегом (CI это проверяет)
git tag v0.1.0
git push origin v0.1.0
```

CI соберёт TypeScript, сгенерирует и провалидирует метаданные плагина,
опубликует пакет в GitHub Packages и приложит `.tgz` к GitHub Release.

### Установка опубликованного плагина

GitHub Packages требует авторизации даже для публичных npm-пакетов. На машине,
где стоит OpenClaw, добавьте в `~/.npmrc`:

```
@OWNER:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=ВАШ_GITHUB_PAT
```

PAT - персональный токен с правом `read:packages` (Settings -> Developer
settings -> Personal access tokens).

Затем установка:

```bash
openclaw plugins install @OWNER/openclaw-plugin-trello-cards
openclaw gateway restart
```

Альтернатива без npmrc - поставить из `.tgz`, приложенного к Release:
скачайте файл со страницы Releases и
`openclaw plugins install npm-pack:./openclaw-plugin-trello-cards-0.1.0.tgz`.

---

## Заметка по безопасности (fintech-контекст)

Этот плагин работает напрямую с Trello REST API под вашим token - без
сторонних посредников, токены остаются в конфиге вашего Gateway. Token даёт
доступ ко всему, что доступно вашему аккаунту Trello. Для рабочей доски стоит
выпустить отдельный token с минимально нужным scope.
