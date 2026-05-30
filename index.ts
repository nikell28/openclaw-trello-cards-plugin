import { Type } from "typebox";
import { defineToolPlugin } from "openclaw/plugin-sdk/tool-plugin";

// ---------------------------------------------------------------------------
// Trello cards plugin for OpenClaw
//
// Три агент-вызываемых инструмента:
//   trello_create_card  - создать карточку в столбце (по имени столбца)
//   trello_update_card  - отредактировать карточку (имя/описание/срок/архив)
//   trello_move_card    - перенести карточку в другой столбец (по имени)
//
// Столбцы в Trello = списки (lists). Агент указывает столбец по имени,
// плагин сам резолвит имя -> idList в рамках одной доски из конфига.
// ---------------------------------------------------------------------------

const BASE_URL = "https://api.trello.com/1";

const configSchema = Type.Object({
  key: Type.String({ description: "Trello API key (trello.com/app-key)." }),
  token: Type.String({ description: "Trello API token (под вашим аккаунтом)." }),
  boardId: Type.String({ description: "ID доски Trello, с которой работает агент." }),
});

type TrelloConfig = {
  key: string;
  token: string;
  boardId: string;
};

type TrelloList = { id: string; name: string };

// Общий вызов Trello REST API. Авторизация (key/token) всегда уходит в query.
async function trelloRequest(
  config: TrelloConfig,
  method: string,
  path: string,
  params: Record<string, string | undefined>,
  signal?: AbortSignal,
): Promise<any> {
  const query = new URLSearchParams({ key: config.key, token: config.token });
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) query.set(k, v);
  }
  const resp = await fetch(`${BASE_URL}${path}?${query.toString()}`, {
    method,
    signal,
  });
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`Trello API ${resp.status}: ${body}`);
  }
  return resp.json();
}

// Резолвит имя столбца -> id списка в рамках доски из конфига.
async function resolveListId(
  config: TrelloConfig,
  columnName: string,
  signal?: AbortSignal,
): Promise<string> {
  const lists: TrelloList[] = await trelloRequest(
    config,
    "GET",
    `/boards/${config.boardId}/lists`,
    {},
    signal,
  );
  const wanted = columnName.trim().toLowerCase();
  const match = lists.find((l) => l.name.trim().toLowerCase() === wanted);
  if (!match) {
    const available = lists.map((l) => l.name).join(", ");
    throw new Error(
      `Столбец "${columnName}" не найден на доске. Доступные столбцы: ${available}`,
    );
  }
  return match.id;
}

export default defineToolPlugin({
  id: "trello-cards",
  name: "Trello Cards",
  description: "Создание, редактирование и перенос карточек Trello по столбцам.",
  configSchema,
  tools: (tool) => [
    tool({
      name: "trello_create_card",
      label: "Trello: создать карточку",
      description:
        "Создать карточку в указанном столбце (по имени столбца, напр. 'To Do').",
      parameters: Type.Object({
        column: Type.String({
          description: "Имя столбца, куда добавить карточку (напр. 'To Do').",
        }),
        name: Type.String({ description: "Заголовок карточки." }),
        desc: Type.Optional(Type.String({ description: "Описание карточки." })),
        due: Type.Optional(
          Type.String({
            description: "Срок в ISO-8601, напр. 2026-06-15T10:00:00.000Z.",
          }),
        ),
      }),
      async execute({ column, name, desc, due }, config: TrelloConfig, context) {
        context.signal?.throwIfAborted();
        const idList = await resolveListId(config, column, context.signal);
        const card = await trelloRequest(
          config,
          "POST",
          "/cards",
          { idList, name, desc, due, pos: "bottom" },
          context.signal,
        );
        return {
          id: card.id,
          name: card.name,
          url: card.url,
          column,
        };
      },
    }),

    tool({
      name: "trello_update_card",
      label: "Trello: отредактировать карточку",
      description:
        "Изменить поля карточки по её ID. Передавайте только те поля, которые меняете.",
      parameters: Type.Object({
        cardId: Type.String({ description: "ID карточки Trello." }),
        name: Type.Optional(Type.String({ description: "Новый заголовок." })),
        desc: Type.Optional(Type.String({ description: "Новое описание." })),
        due: Type.Optional(
          Type.String({ description: "Новый срок, ISO-8601." }),
        ),
        archived: Type.Optional(
          Type.Boolean({ description: "true = архивировать карточку." }),
        ),
      }),
      async execute(
        { cardId, name, desc, due, archived },
        config: TrelloConfig,
        context,
      ) {
        context.signal?.throwIfAborted();
        const card = await trelloRequest(
          config,
          "PUT",
          `/cards/${cardId}`,
          {
            name,
            desc,
            due,
            closed: archived === undefined ? undefined : String(archived),
          },
          context.signal,
        );
        return { id: card.id, name: card.name, url: card.url, closed: card.closed };
      },
    }),

    tool({
      name: "trello_move_card",
      label: "Trello: перенести карточку",
      description: "Перенести карточку в другой столбец (по имени столбца).",
      parameters: Type.Object({
        cardId: Type.String({ description: "ID карточки Trello." }),
        targetColumn: Type.String({
          description: "Имя столбца назначения (напр. 'In Progress').",
        }),
      }),
      async execute({ cardId, targetColumn }, config: TrelloConfig, context) {
        context.signal?.throwIfAborted();
        const idList = await resolveListId(config, targetColumn, context.signal);
        const card = await trelloRequest(
          config,
          "PUT",
          `/cards/${cardId}`,
          { idList, pos: "bottom" },
          context.signal,
        );
        return { id: card.id, name: card.name, movedTo: targetColumn };
      },
    }),
  ],
});
