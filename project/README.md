# Readme · REST-заготовки

Пользователи и подписки хранятся в MongoDB. Публикации, комментарии и изображения хранятся в памяти соответствующего процесса. Общие интерфейсы находятся в `libs/shared-types`.

## Запуск

Сначала настройте MongoDB по инструкции ниже. Затем выполните из папки `project` в PowerShell с Node.js 24 или 26.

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

OpenAPI JSON каждого сервиса доступен по пути `/docs-json`. Сервис рассылки пока содержит пустой модуль NestJS. Gateway на этом этапе предоставляет каталог, а запросы отправляются напрямую в сервисы.

## Проверка

Зарегистрируйте пользователя через `POST /api/auth/register` с полями `email`, `name`, `password`. Для входа передайте тот же email и пароль в `POST /api/auth/login`. Скопируйте `accessToken` в окно **Authorize** в Swagger выбранного сервиса. В профиле `GET /api/users/me` возвращаются публичные поля, а хеш bcrypt хранится внутри сущности пользователя.

В сервисе публикаций отправьте `{"type":"link","url":"https://example.com"}` в `POST /api/posts`. С ID созданного поста можно проверить просмотр, лайк и добавление комментария.

## MongoDB для users · задание 3.11

Сервис users хранит аккаунты и подписки в MongoDB. Пароли записываются как bcrypt-хеши. Данные в MongoDB сохраняются между перезапусками. Остальные сервисы по-прежнему используют хранилища в памяти.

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
