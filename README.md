# Сервіс інвентаризації (Лабораторна робота № 7)

Веб-сервіс для обліку речей на базі Node.js (Express.js 5), PostgreSQL та Docker Compose.

## Запуск проєкту

1. Клонуйте репозиторій:
 
```bash
git clone https://github.com/zolotarybyna333-svg/lab7-inventory.git
cd lab7-inventory
```
2. Створіть файл .env на основі зразка .env.sample та за потреби змініть значення змінних:

cp .env.sample .env

3. Запустіть сервіс і базу даних однією командою:

docker compose up --build

4. Сервіс та документація будуть доступні за адресами:

 Форма реєстрації: http://localhost:3000/RegisterForm.html

 Форма пошуку: http://localhost:3000/SearchForm.html

 Інтерактивна документація Swagger UI: http://localhost:3000/docs

5. Специфікація Web API
 Архітектурні рішення
 Ідентифікатор (id): ціле автоінкрементне число (SERIAL PRIMARY KEY у PostgreSQL), генерується виключно сервером.

 Фото (photo): зберігається як файл у директорії, заданій параметром --cache, а в JSON повертається як підресурс у вигляді URL-посилання (/inventory/:id/photo). Дозволені лише зображення (image/*).

 Формат помилок: усі помилки повертаються у єдиному JSON-форматі: {"error": "Опис помилки"}.

6. Таблиця маршрутів API:

 Операція | Метод і шлях | Content-Type запиту | Параметри та тіло запиту | Можливі відповіді
 | :--- | :--- | :--- | :--- | :--- |
 Форма реєстрації | GET /RegisterForm.html | — | — | "200 OK (text/html), 405 Method Not Allowed"
 Форма пошуку | GET /SearchForm.html | — | — | "200 OK (text/html), 405 Method Not Allowed"
 Реєстрація речі | POST /register | multipart/form-data | "inventory_name (string, обов'язк.), description (string, опц.), photo (file image/*, опц.)" | "201 Created (application/json — створений об'єкт), 400 Bad Request (application/json — відсутня назва або файл не є зображенням), 405 Method Not Allowed"
 Список усіх речей | GET /inventory | — | — | "200 OK (application/json — масив об'єктів з полем photo_url), 405 Method Not Allowed"
 Інформація про річ | GET /inventory/:id | — | Path: id (integer) | "200 OK (application/json — об'єкт речі з photo_url), 400 Bad Request (некоректний ID), 404 Not Found (річ не знайдено), 405 Method Not Allowed"
 Оновлення назви/опису | PUT /inventory/:id | application/json | "Path: id (integer)Body: inventory_name (string, опц.), description (string, опц.)" | "200 OK (application/json — оновлений об'єкт), 400 Bad Request (порожнє тіло або некоректний ID), 404 Not Found, 405 Method Not Allowed"
 Отримання фото речі | GET /inventory/:id/photo | — | Path: id (integer) | "200 OK (image/* — файл зображення), 400 Bad Request, 404 Not Found (річ або фото відсутні), 405 Method Not Allowed"
 Заміна фото речі | PUT /inventory/:id/photo | multipart/form-data | "Path: id (integer)Body: photo (file image/*, обов'язк.)" | "200 OK (application/json — оновлений об'єкт), 400 Bad Request (файл відсутній або не зображення), 404 Not Found, 405 Method Not Allowed"
 Видалення речі | DELETE /inventory/:id | — | Path: id (integer) | "204 No Content (порожнє тіло), 400 Bad Request, 404 Not Found, 405 Method Not Allowed"
 Пошук через форму | GET /search | — | Query: id (integer, обов'язк.), includePhoto (on або відсутній) | "200 OK (application/json — об'єкт речі, з photo_url якщо includePhoto=on), 400 Bad Request (не вказано ID), 404 Not Found, 405 Method Not Allowed"