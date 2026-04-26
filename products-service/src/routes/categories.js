const express = require('express');
const router = express.Router();
const pool = require('../db');

// GET /api/v1/categories
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, name, slug, created_at FROM categories ORDER BY name'
    );
    res.json({ data: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
