require('dotenv').config();
const express = require('express');
const cors = require('cors');

const authRouter = require('./routes/auth');

const app = express();
const PORT = process.env.PORT || 3003;

app.use(cors());
app.use(express.json());

app.use('/api/v1/admin', authRouter);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'admin-service', port: PORT });
});

app.listen(PORT, () => {
  console.log(`Admin service running on http://localhost:${PORT}`);
});
