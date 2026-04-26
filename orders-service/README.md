# LuxLamp — Orders Service

Микросервис управления корзиной и заказами. Порт: **3002**.

## Быстрый старт

```bash
# 1. Поднять БД (из корня homework-2/)
docker-compose up -d orders-db

# 2. Установить зависимости
npm install

# 3. Создать .env из примера
cp .env.example .env

# 4. Запустить (схема БД создаётся автоматически при старте)
npm run dev
```

> **Важно:** products-service должен быть запущен на порту 3001, так как
> orders-service обращается к нему при добавлении товаров в корзину.

## Эндпоинты

### Корзина (cart)

| Метод  | URL                      | Заголовок        | Описание                      |
|--------|--------------------------|------------------|-------------------------------|
| GET    | /api/v1/cart             | X-Session-Id     | Получить корзину              |
| POST   | /api/v1/cart/items       | X-Session-Id     | Добавить товар в корзину      |
| PATCH  | /api/v1/cart/items/:id   | X-Session-Id     | Изменить количество           |
| DELETE | /api/v1/cart/items/:id   | X-Session-Id     | Удалить позицию               |
| DELETE | /api/v1/cart             | X-Session-Id     | Очистить корзину              |

### Заказы (orders)

| Метод  | URL                          | Заголовок    | Описание                    |
|--------|------------------------------|--------------|-----------------------------|
| POST   | /api/v1/orders               | X-Session-Id | Оформить заказ из корзины   |
| GET    | /api/v1/orders               | —            | Список всех заказов         |
| GET    | /api/v1/orders/:orderNumber  | —            | Детали заказа               |
| PATCH  | /api/v1/orders/:id/status    | —            | Изменить статус заказа      |

## Пример: добавить товар в корзину

```http
POST /api/v1/cart/items
X-Session-Id: sess_abc123
Content-Type: application/json

{
  "product_id": 1,
  "quantity": 2
}
```

## Пример: оформить заказ

```http
POST /api/v1/orders
X-Session-Id: sess_abc123
Content-Type: application/json

{
  "customer_name": "Иванов Иван Иванович",
  "customer_email": "ivan@example.com",
  "customer_phone": "+7 900 123-45-67",
  "delivery_address": "г. Москва, ул. Ленина 1, кв. 5",
  "comment": "Позвоните перед доставкой"
}
```

## Допустимые переходы статусов

```
new → confirmed → processing → shipped → delivered
 ↓        ↓           ↓          ↓
cancelled cancelled  cancelled  cancelled
```

## Переменные окружения

```
PORT=3002
DB_HOST=localhost
DB_PORT=5433
DB_NAME=orders_db
DB_USER=postgres
DB_PASSWORD=postgres
PRODUCTS_SERVICE_URL=http://localhost:3001
```
