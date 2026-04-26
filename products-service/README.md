# LuxLamp — Products Service

Микросервис управления товарами и каталогом. Порт: **3001**.

## Быстрый старт

```bash
# 1. Поднять БД (из корня homework-2/)
docker-compose up -d products-db

# 2. Установить зависимости
npm install

# 3. Создать .env из примера
cp .env.example .env

# 4. Запустить (схема БД создаётся автоматически при старте)
npm run dev

# 5. Загрузить тестовые данные (опционально)
psql -h localhost -U postgres -d products_db -f seed.sql
```

## Эндпоинты

| Метод  | URL                            | Описание                          |
|--------|--------------------------------|-----------------------------------|
| GET    | /api/v1/categories             | Список категорий                  |
| GET    | /api/v1/products               | Список товаров (фильтры, пагинация)|
| GET    | /api/v1/products/:slug         | Карточка товара                   |
| GET    | /api/v1/products/by-id/:id     | Товар по ID (для orders-service)  |
| POST   | /api/v1/products               | Создать товар                     |
| PUT    | /api/v1/products/:id           | Обновить товар                    |
| DELETE | /api/v1/products/:id           | Скрыть товар (soft delete)        |
| GET    | /health                        | Проверка состояния сервиса        |

## Query-параметры GET /api/v1/products

| Параметр    | Описание                              | Пример             |
|-------------|---------------------------------------|--------------------|
| category_id | Фильтр по категории                   | ?category_id=1     |
| search      | Поиск по названию                     | ?search=LED        |
| in_stock    | Только товары в наличии               | ?in_stock=true     |
| sort        | price_asc / price_desc / name_asc     | ?sort=price_asc    |
| page        | Номер страницы (по умолч. 1)          | ?page=2            |
| limit       | Товаров на странице (по умолч. 12)    | ?limit=6           |

## Переменные окружения

```
PORT=3001
DB_HOST=localhost
DB_PORT=5432
DB_NAME=products_db
DB_USER=postgres
DB_PASSWORD=postgres
```
