# Readme · микросервисы и API Gateway

## Завершение проекта · задание 8.23

Изображения сохраняются в `var/media` и доступны после перезапуска media. Путь можно изменить через `README_MEDIA_DIR`. Gateway добавляет публичные данные автора в ответы о публикациях и точное число опубликованных постов в ответ `/api/users/{id}`. Для этого должны работать users и posts. В `GET /api/posts/count?authorId=UUID` доступен счётчик публикаций для Gateway.

## API Gateway · задание 7.5

Gateway доступен на `http://127.0.0.1:3001/api`, Swagger — на `http://127.0.0.1:3001/docs`.
Он перенаправляет `/api/auth/*` и `/api/users/*` в users, `/api/posts` и `/api/posts/*` в posts, `/api/media/:id` в media. Передаются метод, query string, тело и заголовок Authorization; статусы и ответы возвращаются фронтенду. Gateway не хранит данные. Для другого расположения сервисов задайте `GATEWAY_USERS_URL`, `GATEWAY_POSTS_URL`, `GATEWAY_MEDIA_URL` перед запуском. Для работы нужны запущенные сервисы и их базы данных.

Пользователи и подписки хранятся в MongoDB. Публикации, комментарии и лайки хранятся в PostgreSQL. Изображения хранятся в памяти сервиса media. Общие интерфейсы находятся в `libs/shared-types`.

## Запуск

Сначала настройте MongoDB и PostgreSQL по инструкциям ниже. Затем выполните из папки `project` в PowerShell с Node.js 24 или 26.

```powershell
npm ci
$env:README_JWT_SECRET = ((Get-Content apps/users/.env | Where-Object { $_ -like 'README_JWT_SECRET=*' }) -split '=', 2)[1]
$env:NX_ISOLATE_PLUGINS = 'false'
npx nx run-many -t serve -p users posts media gateway --parallel=4 --outputStyle=stream
```

| Сервис | Swagger | Ресурсы под префиксом /api |
| --- | --- | --- |
| users | http://127.0.0.1:3000/docs | POST /auth/register, POST /auth/login, PATCH /auth/password, GET /users/me, GET /users/{id}, PUT и DELETE /users/{id}/follow |
| posts | http://127.0.0.1:3002/docs | GET и POST /posts, GET /posts/search, GET /posts/drafts, GET, PATCH и DELETE /posts/{id}, POST /posts/{id}/repost, PUT и DELETE /posts/{id}/like, GET и POST /posts/{id}/comments, DELETE /posts/comments/{id} |
| media | http://127.0.0.1:3003/docs | POST /media/{kind} с полем file (avatar или photo), GET /media/{id} |
| gateway | http://127.0.0.1:3001/docs | GET /services возвращает каталог API |

OpenAPI JSON каждого сервиса доступен по пути `/docs-json`. Настройка сервиса рассылки приведена ниже. Gateway на этом этапе предоставляет каталог, а запросы отправляются напрямую в сервисы.

## Проверка

Зарегистрируйте пользователя через `POST /api/auth/register` с полями `email`, `name`, `password`. Для входа передайте тот же email и пароль в `POST /api/auth/login`. Скопируйте `accessToken` в окно **Authorize** в Swagger выбранного сервиса. В профиле `GET /api/users/me` возвращаются публичные поля, а хеш bcrypt хранится внутри сущности пользователя.

В сервисе публикаций отправьте `{"type":"link","url":"https://example.com"}` в `POST /api/posts`. С ID созданного поста можно проверить просмотр, лайк и добавление комментария.

## MongoDB для users · задание 3.11

Сервис users хранит аккаунты и подписки в MongoDB. Пароли записываются как bcrypt-хеши. Данные в MongoDB сохраняются между перезапусками. 

Выполните из папки project в PowerShell. Нужен запущенный Docker Desktop.

```powershell
Copy-Item apps/users/.env.example apps/users/.env
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Впишите результат в MONGO_PASSWORD в файле apps/users/.env. Повторите команду ещё дважды и заполните MONGO_EXPRESS_PASSWORD и README_JWT_SECRET разными значениями. Для пароля MongoDB используйте строку из шестнадцатеричных символов, чтобы её можно было подставить в адрес MongoDB для mongo-express. Приложение users само читает apps/users/.env.

```powershell
docker compose --env-file apps/users/.env -f apps/users/compose.yaml up -d --wait
npm ci
$env:NX_ISOLATE_PLUGINS = 'false'
npx nx run users:serve
```

Swagger открыт на http://127.0.0.1:3000/docs. Mongo Express открыт на http://127.0.0.1:8081 и использует MONGO_EXPRESS_USER и MONGO_EXPRESS_PASSWORD. Для запуска всех REST-сервисов используйте одну и ту же строку README_JWT_SECRET из apps/users/.env в переменной окружения текущего терминала, как указано в разделе «Запуск».

Зарегистрируйте пользователя через POST /api/auth/register, запомните id, перезапустите users и проверьте GET /api/users/{id} и POST /api/auth/login. После проверки Docker Compose можно остановить командой docker compose --env-file apps/users/.env -f apps/users/compose.yaml down. Данные хранятся в именованном томе users-mongo.

## PostgreSQL для posts · задание 4.13

Из папки `project` скопируйте шаблон конфигурации.

```powershell
Copy-Item apps/posts/.env.example apps/posts/.env
node -p "require('node:crypto').randomBytes(24).toString('hex')"
```

Запишите результат в `POSTGRES_PASSWORD` и подставьте его вместо `REPLACE_ME` в `DATABASE_URL`. Для `PGADMIN_PASSWORD` сгенерируйте отдельный пароль. Запустите Docker Desktop и выполните команды.

```powershell
docker compose --env-file apps/posts/.env -f apps/posts/compose.yaml up -d --wait
npm ci
$env:NX_ISOLATE_PLUGINS = 'false'
npx nx run posts:db-validate
npx nx run posts:db-migrate
npx nx run posts:db-fill
```

Команда `db-generate` генерирует Prisma Client в `node_modules/@readme/posts-prisma`. Сборка posts выполняет её автоматически. Команда `db-reset` удаляет данные в базе из `DATABASE_URL` и заново применяет миграции. Команда `db-fill` создаёт две публикации, два комментария и два лайка. Повторный запуск сохраняет те же записи.

Запусти users и posts с общим `README_JWT_SECRET` по инструкции в разделе «Запуск». Для CRUD отправь запросы из файла `apps/posts/posts.http` в порядке их расположения, начиная с регистрации и входа.

PgAdmin доступен по адресу http://127.0.0.1:5050. Используй `PGADMIN_EMAIL` и `PGADMIN_PASSWORD` из файла `.env`. В PgAdmin зарегистрируй сервер с хостом `postgres`, портом `5432`, базой `readme_posts`, пользователем `readme` и паролем `POSTGRES_PASSWORD`. После заполнения базы в Query Tool можно выполнить `SELECT "id", "status" FROM "Post";` и `SELECT "postId", count(*) FROM "Comment" GROUP BY "postId";`.

## Фильтры и авторизация · задание 5.5

После обновления запустите `npx nx run posts:db-migrate`. Миграция переносит даты создания существующих постов в поле даты публикации.

- `POST /api/auth/login` возвращает access token (1 час) и refresh token (7 дней).
- Для защищённых запросов передавайте access token в заголовке `Authorization: Bearer …`.
- Для обновления отправьте `{"refreshToken":"…"}` в `POST /api/auth/refresh`. Сервер выдаст новую пару. Старый refresh token действует до истечения срока.
- `GET /api/posts?type=link&tag=docs&sort=date&page=1&limit=10` фильтрует и разбивает выборку в PostgreSQL. `limit` по умолчанию равен 25. Для комментариев по умолчанию возвращается до 50 записей.
- `GET /api/posts/search?q=nestjs` ищет по словам в заголовке опубликованных постов и возвращает до 20 совпадений.
- Дату публикации можно изменить через `PATCH /api/posts/{id}`, передав `publishedAt` в формате ISO 8601.

Параметры запросов и схемы токенов доступны в Swagger на `/docs`.

## Почтовые уведомления · задание 6.7

Сервис mail отвечает на POST /api/notifications/digest кодом 202 после передачи задания в RabbitMQ. Воркер запрашивает адреса всех зарегистрированных пользователей и опубликованные записи за новый период через очереди RabbitMQ, затем рассылает дайджест по SMTP. MongoDB хранит дату последней рассылки и получателей, которым уже отправлено письмо из текущего пакета. При ошибке SMTP запусти рассылку повторно. SMTP может принять письмо непосредственно перед сбоем записи статуса в MongoDB. В таком случае возможна повторная доставка.

1. Запусти MongoDB для users и PostgreSQL для posts по инструкциям выше. Примени миграции.
2. Выполни команды из папки project.

```powershell
Copy-Item apps/mail/.env.example apps/mail/.env
node -p "require('node:crypto').randomBytes(24).toString('hex')"
```

Сгенерируй два разных пароля. Заполни MAIL_RABBIT_PASSWORD и MAIL_MONGO_PASSWORD в apps/mail/.env и подставь их вместо REPLACE_RABBIT_PASSWORD и REPLACE_MONGO_PASSWORD в адресах подключения.

```powershell
docker compose --env-file apps/mail/.env -f apps/mail/compose.yaml up -d --wait
npm ci
$env:README_RMQ_URL = ((Get-Content apps/mail/.env | Where-Object { $_ -like 'README_RMQ_URL=*' }) -split '=', 2)[1]
$env:README_JWT_SECRET = ((Get-Content apps/users/.env | Where-Object { $_ -like 'README_JWT_SECRET=*' }) -split '=', 2)[1]
$env:NX_ISOLATE_PLUGINS = 'false'
npx nx run-many -t serve -p users posts mail --parallel=3 --outputStyle=stream
```

Зарегистрируй пользователя, войди и опубликуй пост. Затем отправь запрос из apps/mail/mail.http с access token. Письмо появится в Mailpit на http://127.0.0.1:8025. При повторном запросе без новых публикаций письма не отправляются. Swagger сервиса mail доступен на http://127.0.0.1:3004/docs.
