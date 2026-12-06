# Readme · REST-заготовки

Данные пользователей, публикаций, комментариев и изображений хранятся в памяти соответствующего процесса. После перезапуска они сбрасываются. Общие интерфейсы находятся в `libs/shared-types`.

## Запуск

Выполните из папки `project` в PowerShell с Node.js 24 или 26.

```powershell
npm ci
$env:README_JWT_SECRET = node -p "require('node:crypto').randomBytes(32).toString('hex')"
$env:NX_ISOLATE_PLUGINS = 'false'
npx nx run-many -t serve -p users posts media gateway --parallel=4 --outputStyle=stream
```

| Сервис | Swagger | Ресурсы под префиксом /api |
| --- | --- | --- |
| users | http://127.0.0.1:3000/docs | POST /auth/register, POST /auth/login, PATCH /auth/password, GET /users/me, GET /users/{id}, PUT и DELETE /users/{id}/follow |
| posts | http://127.0.0.1:3002/docs | GET и POST /posts, GET /posts/search, GET /posts/drafts, GET, PATCH и DELETE /posts/{id}, POST /posts/{id}/repost, PUT и DELETE /posts/{id}/like, GET и POST /posts/{id}/comments, DELETE /posts/comments/{id} |
| media | http://127.0.0.1:3003/docs | POST /media/{kind} с полем file (avatar или photo), GET /media/{id} |
| gateway | http://127.0.0.1:3001/docs | GET /services возвращает каталог API |

OpenAPI JSON каждого сервиса доступен по пути `/docs-json`. Сервис рассылки пока содержит пустой модуль NestJS. Gateway на этом этапе предоставляет каталог, а запросы отправляются напрямую в сервисы.

## Проверка

Зарегистрируйте пользователя через `POST /api/auth/register` с полями `email`, `name`, `password`. Для входа передайте тот же email и пароль в `POST /api/auth/login`. Скопируйте `accessToken` в окно **Authorize** в Swagger выбранного сервиса. В профиле `GET /api/users/me` возвращаются публичные поля, а хеш bcrypt хранится внутри сущности пользователя.

В сервисе публикаций отправьте `{"type":"link","url":"https://example.com"}` в `POST /api/posts`. С ID созданного поста можно проверить просмотр, лайк и добавление комментария.
