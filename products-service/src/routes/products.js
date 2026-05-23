const express = require('express');
const router = express.Router();
const pool = require('../db');
const auth = require('../middleware/auth');

// GET /api/v1/products/admin-list — все товары включая скрытые (только для admin)
router.get('/admin-list', auth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT p.id, p.name, p.slug, p.price, p.stock, p.is_active,
              json_build_object('id', c.id, 'name', c.name) AS category
       FROM products p
       JOIN categories c ON p.category_id = c.id
       ORDER BY p.id DESC`
    );
    res.json({ data: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/v1/products/by-id/:id  (для внутреннего использования orders-service)
router.get('/by-id/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `SELECT p.id, p.name, p.slug, p.price, p.stock, p.is_active,
              json_build_object('id', c.id, 'name', c.name) AS category
       FROM products p
       JOIN categories c ON p.category_id = c.id
       WHERE p.id = $1`,
      [parseInt(id)]
    );
    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Товар не найден' });
    }
    res.json({ data: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/v1/products
router.get('/', async (req, res) => {
  try {
    const {
      category_id,
      page = 1,
      limit = 12,
      sort = 'name_asc',
      search,
      in_stock,
    } = req.query;

    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 12));
    const offset = (pageNum - 1) * limitNum;

    const conditions = ['p.is_active = true'];
    const params = [];

    if (category_id) {
      params.push(parseInt(category_id));
      conditions.push(`p.category_id = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(`p.name ILIKE $${params.length}`);
    }
    if (in_stock === 'true') {
      conditions.push('p.stock > 0');
    }

    const sortMap = {
      price_asc: 'p.price ASC',
      price_desc: 'p.price DESC',
      name_asc: 'p.name ASC',
      name_desc: 'p.name DESC',
    };
    const orderBy = sortMap[sort] || 'p.name ASC';
    const where = `WHERE ${conditions.join(' AND ')}`;

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM products p ${where}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;
    params.push(limitNum, offset);

    const result = await pool.query(
      `SELECT p.id, p.name, p.slug, p.price, p.stock, p.image_url,
              json_build_object('id', c.id, 'name', c.name, 'slug', c.slug) AS category
       FROM products p
       JOIN categories c ON p.category_id = c.id
       ${where}
       ORDER BY ${orderBy}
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

// GET /api/v1/products/:slug
router.get('/:slug', async (req, res) => {
  try {
    const { slug } = req.params;

    const result = await pool.query(
      `SELECT p.id, p.name, p.slug, p.description, p.price, p.stock,
              p.image_url, p.is_active, p.created_at, p.updated_at,
              json_build_object('id', c.id, 'name', c.name, 'slug', c.slug) AS category
       FROM products p
       JOIN categories c ON p.category_id = c.id
       WHERE p.slug = $1`,
      [slug]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Товар не найден' });
    }

    const product = result.rows[0];

    const attrsResult = await pool.query(
      `SELECT attr_key AS key, attr_value AS value
       FROM product_attributes
       WHERE product_id = $1
       ORDER BY id`,
      [product.id]
    );
    product.attributes = attrsResult.rows;

    res.json({ data: product });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/v1/products
router.post('/', auth, async (req, res) => {
  const client = await pool.connect();
  try {
    const { category_id, name, slug, description, price, stock, image_url, attributes } = req.body;

    if (!category_id || !name || !slug || price === undefined) {
      return res.status(422).json({ error: 'Обязательные поля: category_id, name, slug, price' });
    }

    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO products (category_id, name, slug, description, price, stock, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, name, slug, price`,
      [
        parseInt(category_id),
        name,
        slug,
        description || null,
        parseFloat(price),
        parseInt(stock || 0),
        image_url || null,
      ]
    );

    const product = result.rows[0];

    if (attributes && Array.isArray(attributes)) {
      for (const attr of attributes) {
        if (attr.key && attr.value) {
          await client.query(
            'INSERT INTO product_attributes (product_id, attr_key, attr_value) VALUES ($1, $2, $3)',
            [product.id, attr.key, attr.value]
          );
        }
      }
    }

    await client.query('COMMIT');
    res.status(201).json({ data: product });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(422).json({ error: 'Товар с таким slug уже существует' });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
});

// PUT /api/v1/products/:id
router.put('/:id', auth, async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { category_id, name, slug, description, price, stock, image_url, is_active, attributes } = req.body;

    await client.query('BEGIN');

    const setClauses = [];
    const params = [];

    if (category_id !== undefined) { params.push(parseInt(category_id)); setClauses.push(`category_id = $${params.length}`); }
    if (name !== undefined) { params.push(name); setClauses.push(`name = $${params.length}`); }
    if (slug !== undefined) { params.push(slug); setClauses.push(`slug = $${params.length}`); }
    if (description !== undefined) { params.push(description); setClauses.push(`description = $${params.length}`); }
    if (price !== undefined) { params.push(parseFloat(price)); setClauses.push(`price = $${params.length}`); }
    if (stock !== undefined) { params.push(parseInt(stock)); setClauses.push(`stock = $${params.length}`); }
    if (image_url !== undefined) { params.push(image_url); setClauses.push(`image_url = $${params.length}`); }
    if (is_active !== undefined) { params.push(Boolean(is_active)); setClauses.push(`is_active = $${params.length}`); }

    if (setClauses.length === 0) {
      await client.query('ROLLBACK');
      return res.status(422).json({ error: 'Нет полей для обновления' });
    }

    setClauses.push('updated_at = NOW()');
    params.push(parseInt(id));

    const result = await client.query(
      `UPDATE products SET ${setClauses.join(', ')} WHERE id = $${params.length} RETURNING id, name, price, stock, is_active`,
      params
    );

    if (!result.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Товар не найден' });
    }

    if (attributes !== undefined && Array.isArray(attributes)) {
      await client.query('DELETE FROM product_attributes WHERE product_id = $1', [id]);
      for (const attr of attributes) {
        if (attr.key && attr.value) {
          await client.query(
            'INSERT INTO product_attributes (product_id, attr_key, attr_value) VALUES ($1, $2, $3)',
            [id, attr.key, attr.value]
          );
        }
      }
    }

    await client.query('COMMIT');
    res.json({ data: result.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(422).json({ error: 'Товар с таким slug уже существует' });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
});

// DELETE /api/v1/products/:id  (soft delete: is_active = false)
router.delete('/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'UPDATE products SET is_active = false, updated_at = NOW() WHERE id = $1 RETURNING id',
      [parseInt(id)]
    );
    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Товар не найден' });
    }
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
