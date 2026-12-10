
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Настройки
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.static(__dirname));

// База данных
const dataDir = path.join(__dirname, 'data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir);
}

const db = new Database(path.join(dataDir, 'vegabank.db'));

db.pragma('journal_mode = WAL');

// Таблицы
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  balance REAL NOT NULL DEFAULT 25000
);

CREATE TABLE IF NOT EXISTS gifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  price REAL NOT NULL,
  image TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'В наличии',
  stock INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  title TEXT NOT NULL,
  amount REAL NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS credits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  gift_id INTEGER,
  status TEXT DEFAULT 'На рассмотрении',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bonuses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  amount REAL NOT NULL,
  active INTEGER DEFAULT 1
);
`);

db.prepare(`
INSERT OR IGNORE INTO users (id, name, balance)
VALUES (1, 'Demo User', 25000)
`).run();

// Проверка администратора
function adminOnly(req, res, next) {
  const key = req.headers['x-admin-key'];

  if (!process.env.ADMIN_KEY || key !== process.env.ADMIN_KEY) {
    return res.status(403).json({ error: 'Нет доступа' });
  }

  next();
}

// Главная страница
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Проверка сервера
app.get('/api/health', (req, res) => {
  res.json({
    name: 'VegaBank',
    status: 'online',
    version: '1.2.0'
  });
});

// Профиль и баланс
app.get('/api/me', (req, res) => {
  const user = db.prepare(
    'SELECT id, name, balance FROM users WHERE id = 1'
  ).get();

  res.json(user);
});

// История операций
app.get('/api/history', (req, res) => {
  const history = db.prepare(`
    SELECT * FROM transactions
    WHERE user_id = 1
    ORDER BY id DESC
  `).all();

  res.json(history);
});

// Каталог NFT
app.get('/api/gifts', (req, res) => {
  const gifts = db.prepare(`
    SELECT * FROM gifts
    WHERE active = 1
    ORDER BY id DESC
  `).all();

  res.json(gifts);
});

// Заявка на кредит для NFT
app.post('/api/credits', (req, res) => {
  const { giftId } = req.body;

  const gift = db.prepare(`
    SELECT * FROM gifts
    WHERE id = ? AND active = 1
  `).get(giftId);

  if (!gift) {
    return res.status(404).json({ error: 'NFT не найден' });
  }

  const result = db.prepare(`
    INSERT INTO credits (user_id, gift_id)
    VALUES (1, ?)
  `).run(giftId);

  res.json({
    success: true,
    applicationId: result.lastInsertRowid,
    status: 'На рассмотрении'
  });
});

// Просмотр своих заявок
app.get('/api/my-credits', (req, res) => {
  const credits = db.prepare(`
    SELECT credits.*, gifts.name, gifts.price
    FROM credits
    JOIN gifts ON gifts.id = credits.gift_id
    WHERE credits.user_id = 1
    ORDER BY credits.id DESC
  `).all();

  res.json(credits);
});

// Бонусы
app.get('/api/bonuses', (req, res) => {
  const bonuses = db.prepare(`
    SELECT * FROM bonuses
    WHERE active = 1
  `).all();

  res.json(bonuses);
});

// АДМИНИСТРАТИВНЫЕ ФУНКЦИИ

// Добавить NFT
app.post('/api/admin/gifts', adminOnly, (req, res) => {
  const { name, description, price, image, status, stock } = req.body;

  if (!name || !Number.isFinite(Number(price)) || Number(price) < 0) {
    return res.status(400).json({ error: 'Проверь название и цену' });
  }

  if (!['В наличии', 'Предзаказ'].includes(status)) {
    return res.status(400).json({ error: 'Неверный статус' });
  }

  const result = db.prepare(`
    INSERT INTO gifts (name, description, price, image, status, stock)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    name,
    description || '',
    Number(price),
    image || '',
    status,
    Math.max(0, Number(stock) || 0)
  );

  res.json({ success: true, id: result.lastInsertRowid });
});

// Изменить NFT
app.patch('/api/admin/gifts/:id', adminOnly, (req, res) => {
  const fields = ['name', 'description', 'price', 'image', 'status', 'stock', 'active'];
  const updates = [];
  const values = [];

  for (const field of fields) {
    if (req.body[field] !== undefined) {
      updates.push(`${field} = ?`);
      values.push(req.body[field]);
    }
  }

  if (!updates.length) {
    return res.status(400).json({ error: 'Нет изменений' });
  }

  values.push(req.params.id);

  const result = db.prepare(`
    UPDATE gifts SET ${updates.join(', ')}
    WHERE id = ?
  `).run(...values);

  res.json({ success: result.changes > 0 });
});

// Удалить NFT
app.delete('/api/admin/gifts/:id', adminOnly, (req, res) => {
  db.prepare(`
    UPDATE gifts SET active = 0 WHERE id = ?
  `).run(req.params.id);

  res.json({ success: true });
});

// Все заявки
app.get('/api/admin/credits', adminOnly, (req, res) => {
  const credits = db.prepare(`
    SELECT credits.*, gifts.name, gifts.price
    FROM credits
    JOIN gifts ON gifts.id = credits.gift_id
    ORDER BY credits.id DESC
  `).all();

  res.json(credits);
});

// Одобрить или отклонить заявку
app.patch('/api/admin/credits/:id', adminOnly, (req, res) => {
  const { status } = req.body;

  if (!['Одобрено', 'Отклонено'].includes(status)) {
    return res.status(400).json({ error: 'Неверный статус' });
  }

  const result = db.prepare(`
    UPDATE credits SET status = ?
    WHERE id = ?
  `).run(status, req.params.id);

  res.json({ success: result.changes > 0 });
});

// Добавить бонус
app.post('/api/admin/bonuses', adminOnly, (req, res) => {
  const { title, amount } = req.body;

  if (!title || !Number.isFinite(Number(amount)) || Number(amount) < 0) {
    return res.status(400).json({ error: 'Проверь данные бонуса' });
  }

  const result = db.prepare(`
    INSERT INTO bonuses (title, amount)
    VALUES (?, ?)
  `).run(title, Number(amount));

  res.json({ success: true, id: result.lastInsertRowid });
});

// Запуск
app.listen(PORT, () => {
  console.log(`VegaBank server started: http://localhost:${PORT}`);
});
