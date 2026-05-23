const jwt = require('jsonwebtoken');

module.exports = function auth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Требуется авторизация' });
  }
  const token = authHeader.slice(7);
  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET || 'luxlamp-jwt-secret-2026');
    next();
  } catch {
    return res.status(401).json({ error: 'Недействительный или устаревший токен' });
  }
};
