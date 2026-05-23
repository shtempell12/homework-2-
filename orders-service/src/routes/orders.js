const express = require('express');
const router = express.Router();
const pool = require('../db');
const auth = require('../middleware/auth');

const VALID_STATUSES = ['new', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];

// Допустимые переходы статусов
const STATUS_TRANSITIONS = {
  new:        ['confirmed', 'cancelled'],
  confirmed:  ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped:    ['delivered', 'cancelled'],
  delivered:  [],
  cancelled:  [],
};

// POST /api/v1/orders  — оформить заказ из корзины
router.post('/', async (req, res) => {
  const sessionId = req.headers['x-session-id'];
  if (!sessionId) {
    return res.status(400).json({ error: 'Заголовок X-Session-Id обязателен' });
  }

  const { customer_name, customer_email, customer_phone, delivery_address, comment } = req.body;

  if (!customer_name || !customer_email || !customer_phone || !delivery_address) {
    return res.status(422).json({
      error: 'Обязательные поля: customer_name, customer_email, customer_phone, delivery_address',
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Получаем корзину
    const cartResult = await client.query(
      'SELECT id FROM carts WHERE session_id = $1',
      [sessionId]
    );
    if (!cartResult.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(422).json({ error: 'Корзина пуста' });
    }
    const cartId = cartResult.rows[0].id;

    // Получаем позиции корзины
    const itemsResult = await client.query(
      `SELECT product_id, product_name, product_price, quantity,
              (product_price * quantity) AS subtotal
       FROM cart_items
       WHERE cart_id = $1`,
      [cartId]
    );
    if (itemsResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(422).json({ error: 'Корзина пуста' });
    }

    // Считаем итог
    const totalAmount = itemsResult.rows.reduce(
      (sum, item) => sum + parseFloat(item.subtotal),
      0
    );

    // Создаём заказ (order_number сгенерируем после получения id)
    const orderResult = await client.query(
      `INSERT INTO orders
         (order_number, customer_name, customer_email, customer_phone,
          delivery_address, comment, status, total_amount)
       VALUES ('TEMP', $1, $2, $3, $4, $5, 'new', $6)
       RETURNING id, status, total_amount, created_at`,
      [
        customer_name,
        customer_email,
        customer_phone,
        delivery_address,
        comment || null,
        parseFloat(totalAmount.toFixed(2)),
      ]
    );
    const order = orderResult.rows[0];

    // Генерируем номер заказа и обновляем
    const year = new Date().getFullYear();
    const orderNumber = `ORD-${year}-${String(order.id).padStart(5, '0')}`;
    await client.query('UPDATE orders SET order_number = $1 WHERE id = $2', [orderNumber, order.id]);

    // Копируем позиции корзины в order_items
    for (const item of itemsResult.rows) {
      await client.query(
        `INSERT INTO order_items
           (order_id, product_id, product_name, product_price, quantity, subtotal)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          order.id,
          item.product_id,
          item.product_name,
          item.product_price,
          item.quantity,
          parseFloat(item.subtotal),
        ]
      );
    }

    // Записываем начальный статус в историю
    await client.query(
      `INSERT INTO order_status_history (order_id, old_status, new_status, changed_by)
       VALUES ($1, NULL, 'new', 'system')`,
      [order.id]
    );

    // Очищаем корзину
    await client.query('DELETE FROM cart_items WHERE cart_id = $1', [cartId]);

    await client.query('COMMIT');

    res.status(201).json({
      data: {
        id: order.id,
        order_number: orderNumber,
        status: order.status,
        total_amount: parseFloat(order.total_amount),
        created_at: order.created_at,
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

// GET /api/v1/orders  — список заказов (только для admin)
router.get('/', auth, async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 20));
    const offset = (pageNum - 1) * limitNum;

    const conditions = [];
    const params = [];

    if (status) {
      if (!VALID_STATUSES.includes(status)) {
        return res.status(422).json({ error: `Недопустимый статус: ${status}` });
      }
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM orders ${where}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;
    params.push(limitNum, offset);

    const result = await pool.query(
      `SELECT id, order_number, customer_name, customer_email,
              status, total_amount, created_at
       FROM orders
       ${where}
       ORDER BY created_at DESC
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      params
    );

    res.json({
      data: result.rows,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/v1/orders/:orderNumber  — детали заказа по номеру
router.get('/:orderNumber', async (req, res) => {
  try {
    const { orderNumber } = req.params;

    const orderResult = await pool.query(
      `SELECT id, order_number, customer_name, customer_email, customer_phone,
              delivery_address, comment, status, total_amount, created_at, updated_at
       FROM orders
       WHERE order_number = $1`,
      [orderNumber]
    );

    if (!orderResult.rows[0]) {
      return res.status(404).json({ error: 'Заказ не найден' });
    }

    const order = orderResult.rows[0];

    const itemsResult = await pool.query(
      `SELECT product_id, product_name, product_price, quantity, subtotal
       FROM order_items
       WHERE order_id = $1
       ORDER BY id`,
      [order.id]
    );

    const historyResult = await pool.query(
      `SELECT old_status, new_status, changed_by, changed_at
       FROM order_status_history
       WHERE order_id = $1
       ORDER BY changed_at`,
      [order.id]
    );

    res.json({
      data: {
        ...order,
        total_amount: parseFloat(order.total_amount),
        items: itemsResult.rows.map((i) => ({
          ...i,
          product_price: parseFloat(i.product_price),
          subtotal: parseFloat(i.subtotal),
        })),
        status_history: historyResult.rows,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PATCH /api/v1/orders/:id/status  — изменить статус заказа (только для admin)
router.patch('/:id/status', auth, async (req, res) => {
  const client = await pool.connect();
  try {
    const orderId = parseInt(req.params.id);
    const { status, changed_by = 'admin' } = req.body;

    if (!status) {
      return res.status(422).json({ error: 'Поле status обязательно' });
    }
    if (!VALID_STATUSES.includes(status)) {
      return res.status(422).json({ error: `Недопустимый статус: ${status}` });
    }

    await client.query('BEGIN');

    const orderResult = await client.query(
      'SELECT id, status FROM orders WHERE id = $1',
      [orderId]
    );

    if (!orderResult.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Заказ не найден' });
    }

    const order = orderResult.rows[0];
    const currentStatus = order.status;

    if (!STATUS_TRANSITIONS[currentStatus].includes(status)) {
      await client.query('ROLLBACK');
      return res.status(422).json({
        error: `Недопустимый переход статуса: ${currentStatus} → ${status}`,
      });
    }

    await client.query(
      'UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2',
      [status, orderId]
    );

    await client.query(
      `INSERT INTO order_status_history (order_id, old_status, new_status, changed_by)
       VALUES ($1, $2, $3, $4)`,
      [orderId, currentStatus, status, changed_by]
    );

    await client.query('COMMIT');

    res.json({ data: { id: orderId, status } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
});

module.exports = router;
