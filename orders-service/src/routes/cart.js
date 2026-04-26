const express = require('express');
const router = express.Router();
const axios = require('axios');
const pool = require('../db');

const PRODUCTS_URL = process.env.PRODUCTS_SERVICE_URL || 'http://localhost:3001';

// Получить или создать корзину по session_id
async function getOrCreateCart(client, sessionId) {
  let result = await client.query(
    'SELECT id FROM carts WHERE session_id = $1',
    [sessionId]
  );
  if (result.rows[0]) {
    return result.rows[0].id;
  }
  result = await client.query(
    'INSERT INTO carts (session_id) VALUES ($1) RETURNING id',
    [sessionId]
  );
  return result.rows[0].id;
}

// Сформировать ответ с содержимым корзины
async function getCartResponse(client, cartId) {
  const items = await client.query(
    `SELECT id, product_id, product_name, product_price,
            quantity, (product_price * quantity) AS subtotal
     FROM cart_items
     WHERE cart_id = $1
     ORDER BY id`,
    [cartId]
  );
  const total = items.rows.reduce((sum, item) => sum + parseFloat(item.subtotal), 0);
  return {
    id: cartId,
    items: items.rows.map((i) => ({
      id: i.id,
      product_id: i.product_id,
      product_name: i.product_name,
      product_price: parseFloat(i.product_price),
      quantity: i.quantity,
      subtotal: parseFloat(i.subtotal),
    })),
    total: parseFloat(total.toFixed(2)),
  };
}

// GET /api/v1/cart
router.get('/', async (req, res) => {
  const sessionId = req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ error: 'Заголовок X-Session-Id обязателен' });
  }
  const client = await pool.connect();
  try {
    const cartId = await getOrCreateCart(client, sessionId);
    const cart = await getCartResponse(client, cartId);
    res.json({ data: cart });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
});

// POST /api/v1/cart/items
router.post('/items', async (req, res) => {
  const sessionId = req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ error: 'Заголовок X-Session-Id обязателен' });
  }

  const { product_id, quantity = 1 } = req.body;
  if (!product_id) {
    return res.status(422).json({ error: 'Поле product_id обязательно' });
  }
  const qty = parseInt(quantity);
  if (isNaN(qty) || qty < 1) {
    return res.status(422).json({ error: 'Количество должно быть больше 0' });
  }

  // Получаем информацию о товаре из products-service
  let product;
  try {
    const response = await axios.get(`${PRODUCTS_URL}/api/v1/products/by-id/${product_id}`);
    product = response.data.data;
  } catch (err) {
    if (err.response && err.response.status === 404) {
      return res.status(404).json({ error: 'Товар не найден' });
    }
    return res.status(502).json({ error: 'Сервис товаров недоступен' });
  }

  if (!product.is_active) {
    return res.status(422).json({ error: 'Товар недоступен для заказа' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const cartId = await getOrCreateCart(client, sessionId);

    // Проверяем, есть ли уже этот товар в корзине
    const existing = await client.query(
      'SELECT id, quantity FROM cart_items WHERE cart_id = $1 AND product_id = $2',
      [cartId, product_id]
    );

    let cartItem;
    if (existing.rows[0]) {
      const newQty = existing.rows[0].quantity + qty;
      if (newQty > product.stock) {
        await client.query('ROLLBACK');
        return res.status(422).json({ error: 'Запрошенное количество превышает остаток на складе' });
      }
      const updated = await client.query(
        'UPDATE cart_items SET quantity = $1 WHERE id = $2 RETURNING *',
        [newQty, existing.rows[0].id]
      );
      cartItem = updated.rows[0];
    } else {
      if (qty > product.stock) {
        await client.query('ROLLBACK');
        return res.status(422).json({ error: 'Запрошенное количество превышает остаток на складе' });
      }
      const inserted = await client.query(
        `INSERT INTO cart_items (cart_id, product_id, product_name, product_price, quantity)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [cartId, product_id, product.name, product.price, qty]
      );
      cartItem = inserted.rows[0];
    }

    // Обновляем timestamp корзины
    await client.query('UPDATE carts SET updated_at = NOW() WHERE id = $1', [cartId]);

    await client.query('COMMIT');

    res.status(201).json({
      data: {
        id: cartItem.id,
        product_id: cartItem.product_id,
        product_name: cartItem.product_name,
        product_price: parseFloat(cartItem.product_price),
        quantity: cartItem.quantity,
        subtotal: parseFloat((cartItem.product_price * cartItem.quantity).toFixed(2)),
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
});

// PATCH /api/v1/cart/items/:id
router.patch('/items/:id', async (req, res) => {
  const sessionId = req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ error: 'Заголовок X-Session-Id обязателен' });
  }

  const { quantity } = req.body;
  const qty = parseInt(quantity);
  if (isNaN(qty) || qty < 1) {
    return res.status(422).json({ error: 'Количество должно быть больше 0' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Проверяем, что позиция принадлежит корзине этой сессии
    const itemCheck = await client.query(
      `SELECT ci.id, ci.product_id, ci.product_price
       FROM cart_items ci
       JOIN carts c ON c.id = ci.cart_id
       WHERE ci.id = $1 AND c.session_id = $2`,
      [parseInt(req.params.id), sessionId]
    );

    if (!itemCheck.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Позиция корзины не найдена' });
    }

    const item = itemCheck.rows[0];

    // Проверяем остаток через products-service
    try {
      const response = await axios.get(`${PRODUCTS_URL}/api/v1/products/by-id/${item.product_id}`);
      const product = response.data.data;
      if (qty > product.stock) {
        await client.query('ROLLBACK');
        return res.status(422).json({ error: 'Запрошенное количество превышает остаток на складе' });
      }
    } catch (err) {
      // Если products-service недоступен, обновляем без проверки остатка
    }

    const result = await client.query(
      'UPDATE cart_items SET quantity = $1 WHERE id = $2 RETURNING *',
      [qty, item.id]
    );

    await client.query('COMMIT');

    const updated = result.rows[0];
    res.json({
      data: {
        id: updated.id,
        product_id: updated.product_id,
        quantity: updated.quantity,
        subtotal: parseFloat((updated.product_price * updated.quantity).toFixed(2)),
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
});

// DELETE /api/v1/cart/items/:id
router.delete('/items/:id', async (req, res) => {
  const sessionId = req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ error: 'Заголовок X-Session-Id обязателен' });
  }

  try {
    const result = await pool.query(
      `DELETE FROM cart_items ci
       USING carts c
       WHERE ci.cart_id = c.id
         AND ci.id = $1
         AND c.session_id = $2
       RETURNING ci.id`,
      [parseInt(req.params.id), sessionId]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Позиция корзины не найдена' });
    }
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/v1/cart  (очистить корзину)
router.delete('/', async (req, res) => {
  const sessionId = req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ error: 'Заголовок X-Session-Id обязателен' });
  }

  try {
    await pool.query(
      `DELETE FROM cart_items
       WHERE cart_id = (SELECT id FROM carts WHERE session_id = $1)`,
      [sessionId]
    );
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
