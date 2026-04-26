require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const pool = require('./db');

const cartRouter = require('./routes/cart');
const ordersRouter = require('./routes/orders');

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors());
app.use(express.json());

app.use('/api/v1/cart', cartRouter);
app.use('/api/v1/orders', ordersRouter);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'orders-service', port: PORT });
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
      console.log(`Orders service running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start:', err.message);
    process.exit(1);
  }
}

start();
