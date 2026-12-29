# A7 Movie Studio

Закрытая веб-студия для каталога и просмотра собственных фильмов. Интерфейс размещается на GitHub Pages, авторизация, база данных и приватное хранилище работают через Supabase.

## Что уже добавлено

- Закрытая форма входа по имени пользователя и паролю; публичной регистрации в интерфейсе нет.
- Каталог в виде списка: название, превью, описание, дата выхода и кнопка просмотра.
- Видеоплеер с подписанными ссылками на приватные файлы.
- Раздел загрузки фильмов и панель настроек администратора.
- Создание дополнительных аккаунтов только через защищённую Supabase Edge Function.
- Ограничение длительности: видео короче 60 секунд отклоняется интерфейсом; база также запрещает запись с duration_seconds меньше 60.

## 1. Настрой Supabase

1. Создай проект Supabase.
2. Открой SQL Editor и выполни весь файл `supabase/schema.sql`.
3. В Authentication → Providers → Email отключи публичную регистрацию (Allow new users to sign up).
4. Создай первую учётную запись администратора через Supabase Dashboard → Authentication → Users → Add user. Используй адрес вида `admin@a7movie.local`, установи пароль и подтверди пользователя.
5. В SQL Editor выполни, заменив имя на выбранное:
   ```sql
   update public.profiles set role = 'admin' where username = 'admin';
   ```
6. В Project Settings → API скопируй Project URL и anon/public key. Вставь их в начало `app.js` вместо `YOUR_SUPABASE_PROJECT_URL` и `YOUR_SUPABASE_ANON_KEY`.
7. Установи Supabase CLI и привяжи проект, затем задеплой функцию:
   ```bash
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase functions deploy admin-create-user
   ```
   Edge Function использует серверный service-role key из окружения Supabase. Не добавляй этот ключ в GitHub или frontend.

## 2. GitHub Pages

В Settings → Pages выбери GitHub Actions как источник публикации. Workflow в `.github/workflows/pages.yml` автоматически публикует корень репозитория после push в main.

## 3. Важно о проверке длительности

Сейчас интерфейс считывает длительность из метаданных видео в браузере и отклоняет ролики короче 60 секунд. Ограничение в SQL дополнительно проверяет записанное значение длительности. Это не является криптографической проверкой содержимого файла: для публичного промышленного сервиса следующим этапом нужно добавить серверную проверку/транскодирование видео до публикации. Не считай клиентскую проверку защитой от намеренно подменённых файлов.

## Структура

- `index.html` — интерфейс.
- `styles.css` — оформление.
- `app.js` — логика интерфейса и Supabase-клиент.
- `supabase/schema.sql` — таблицы, RLS и Storage policies.
- `supabase/functions/admin-create-user/index.ts` — серверное создание аккаунтов администратором.
