const express = require('express');
const jwt = require('jsonwebtoken');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET || 'luxlamp-jwt-secret-2026';
const ADMIN_LOGIN = process.env.ADMIN_LOGIN || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

// POST /api/v1/admin/login
router.post('/login', (req, res) => {
  const { login, password } = req.body;

  if (!login || !password) {
    return res.status(422).json({ error: 'Поля login и password обязательны' });
  }

  if (login !== ADMIN_LOGIN || password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Неверный логин или пароль' });
  }

  const token = jwt.sign(
    { login, role: 'admin' },
    JWT_SECRET,
    { expiresIn: '24h' }
  );

  res.json({ data: { token, login, role: 'admin' } });
});

// GET /api/v1/admin/me — проверка токена
router.get('/me', authMiddleware, (req, res) => {
  res.json({ data: { login: req.admin.login, role: req.admin.role } });
});

// POST /api/v1/admin/logout — клиент просто удаляет токен, но эндпоинт нужен для демо
router.post('/logout', authMiddleware, (req, res) => {
  res.json({ data: { message: 'Выход выполнен' } });
});

module.exports = router;
