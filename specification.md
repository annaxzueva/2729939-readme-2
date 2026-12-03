# Readme

Учебный бэкенд блога на NestJS, TypeScript и Nx. В папке `markup` лежит исходная вёрстка для справки.

## Запуск

Установите Node.js 26 LTS и Docker с Compose. Команды ниже предназначены для PowerShell, запускать их нужно из корня проекта.

```powershell
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Запишите результат в `JWT_SECRET` в файле `.env`. Повторите команду для получения отдельного пароля PostgreSQL. Запишите этот пароль в `POSTGRES_PASSWORD` и подставьте его вместо `REPLACE_ME` во всех четырёх строках с адресами базы.

```powershell
docker compose up -d --wait
npm ci
npm run build
npm start
```

Если PostgreSQL и SMTP уже запущены, укажите их адреса в `.env` и пропустите команду Docker. Заранее создайте пустые базы, если используете разные адреса для сервисов. Таблицы создаются при запуске. Для остановки приложения нажмите Ctrl+C. Команда `docker compose down` остановит базы и Mailpit с сохранением тома PostgreSQL.

- Swagger UI доступен по адресу [http://localhost:3000/docs](http://localhost:3000/docs).
- JSON OpenAPI доступен по адресу [http://localhost:3000/docs-json](http://localhost:3000/docs-json).
- Письма в локальном режиме можно посмотреть в [Mailpit](http://localhost:8025).

## Сценарий проверки

1. В Swagger выполните `POST /auth/register` с полями `email`, `name` и `password`. Для регистрации с аватаром отправьте те же поля и файл `avatar` как `multipart/form-data`.
2. Выполните `POST /auth/login` и вставьте полученный `accessToken` в окно **Authorize**. Токен действует один час.
3. Создайте пост через `POST /posts`. Для поста типа `photo` сначала загрузите файл в поле `photo` через `POST /media/photos`, затем передайте полученный идентификатор как `imageId`.
4. Проверьте `GET /posts` и `GET /posts/search?q=слово`. В списке можно передавать `page`, `authorId`, `type`, `tag` и `sort`. Значения сортировки: `date`, `likes`, `comments`, `popularity`. Популярность считается по лайкам.
5. Проверьте лайк, комментарий, подписку на второго пользователя и `GET /posts/feed`. Чтобы создать черновик, поменяйте `status` своего поста на `draft` через `PATCH /posts/{id}`.
6. Выполните `POST /notifications/digest` с токеном и откройте Mailpit. Повторный запуск без новых публикаций не отправляет письма.

## Устройство

| Проект Nx | Задача |
| --- | --- |
| `gateway` | HTTP API, JWT, Swagger и сборка ответов |
| `users` | Пользователи, пароли и подписки |
| `posts` | Публикации, черновики, поиск, репосты, лайки и комментарии |
| `media` | Проверка и хранение JPEG и PNG |
| `mail` | Формирование пакета рассылки, отправка по SMTP и сохранение прогресса |

Внутренние сервисы обмениваются сообщениями NestJS TCP и по умолчанию слушают только loopback на портах 4101–4104. REST API предоставляет Gateway. В локальной конфигурации сервисы используют общую базу PostgreSQL с отдельными таблицами. Каждый сервис обращается только к своим таблицам, поэтому адреса баз можно задать независимо. Исходный код приложений находится в `apps`, общий транспорт и проверка входных данных — в `libs/core`.

