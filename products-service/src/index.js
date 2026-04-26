require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const pool = require('./db');

const categoriesRouter = require('./routes/categories');
const productsRouter = require('./routes/products');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

app.use('/api/v1/categories', categoriesRouter);
app.use('/api/v1/products', productsRouter);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'products-service', port: PORT });
});

async function initDb() {
  const schema = fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8');
  await pool.query(schema);
  console.log('Database schema initialized');
}

async function start() {
  try {
    await initDb();
    app.listen(PORT, () => {
      console.log(`Products service running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start:', err.message);
    process.exit(1);
  }
}

start();
