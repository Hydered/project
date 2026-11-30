const express = require('express');
const cors = require('cors');
const fs = require('fs/promises');
const path = require('path');

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data', 'clubs.json');

const app = express();
app.use(cors());
app.use(express.json());

let clubs = [];
let saveQueue = Promise.resolve();

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isNonNegativeInteger(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isPositiveInteger(value) {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function parseId(raw) {
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) {
    return null;
  }
  return Number(raw);
}

function findClub(id) {
  return clubs.find((club) => club.id === id);
}

function clubStats() {
  const totalParticipants = clubs.reduce((sum, club) => sum + club.enrolled, 0);
  const totalCapacity = clubs.reduce((sum, club) => sum + club.capacity, 0);
  return {
    totalClubs: clubs.length,
    totalParticipants,
    availableSeats: totalCapacity - totalParticipants,
  };
}

async function loadClubs() {
  const raw = await fs.readFile(DATA_FILE, 'utf8');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error('Файл данных должен содержать массив кружков');
  }
  clubs = parsed;
}

function persistClubs() {
  const snapshot = JSON.stringify(clubs, null, 2);
  saveQueue = saveQueue.then(() => fs.writeFile(DATA_FILE, snapshot, 'utf8'));
  return saveQueue;
}

function validateNewClub(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Тело запроса должно быть объектом JSON';
  }

  if (!isNonEmptyString(body.name)) {
    return 'Название кружка не должно быть пустым';
  }

  if (!isNonEmptyString(body.teacher)) {
    return 'Имя преподавателя не должно быть пустым';
  }

  if (!isPositiveInteger(body.capacity)) {
    return 'Вместимость должна быть положительным целым числом';
  }

  const enrolled = body.enrolled === undefined ? 0 : body.enrolled;
  if (!isNonNegativeInteger(enrolled)) {
    return 'Количество участников не может быть отрицательным';
  }

  if (enrolled > body.capacity) {
    return 'Количество участников не может превышать вместимость';
  }

  return null;
}

app.get('/', (req, res) => {
  res.status(200).type('html').send(`<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <title>API кружков</title>
</head>
<body>
  <h1>API записи в учебные секции</h1>
  <p>Это адрес сервера. Список кружков отдаётся в JSON.</p>
  <ul>
    <li><a href="/clubs">/clubs</a> — все кружки</li>
    <li><a href="/clubs/1">/clubs/1</a> — один кружок</li>
    <li><a href="/stats">/stats</a> — сводка</li>
  </ul>
  <p>Страница приложения: <a href="http://localhost:4200/">http://localhost:4200/</a></p>
</body>
</html>`);
});

app.get('/clubs', (req, res) => {
  const teacher = req.query.teacher;
  if (teacher === undefined || teacher === '') {
    return res.status(200).json(clubs);
  }

  if (typeof teacher !== 'string') {
    return res.status(400).json({ error: 'Параметр teacher должен быть строкой' });
  }

  const needle = teacher.trim().toLowerCase().replaceAll('ё', 'е');
  const filtered = clubs.filter((club) =>
    club.teacher.toLowerCase().replaceAll('ё', 'е').includes(needle),
  );
  return res.status(200).json(filtered);
});

app.get('/clubs/:id', (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(400).json({ error: 'Идентификатор кружка должен быть положительным целым числом' });
  }

  const club = findClub(id);
  if (!club) {
    return res.status(404).json({ error: 'Кружок не найден' });
  }

  return res.status(200).json(club);
});

app.post('/clubs', async (req, res) => {
  const error = validateNewClub(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  const nextId = clubs.reduce((max, club) => Math.max(max, club.id), 0) + 1;
  const club = {
    id: nextId,
    name: req.body.name.trim(),
    teacher: req.body.teacher.trim(),
    capacity: req.body.capacity,
    enrolled: req.body.enrolled === undefined ? 0 : req.body.enrolled,
  };

  clubs.push(club);
  try {
    await persistClubs();
  } catch (err) {
    clubs.pop();
    return res.status(500).json({ error: 'Не удалось сохранить кружок' });
  }

  return res.status(201).json(club);
});

app.post('/clubs/:id/join', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(400).json({ error: 'Идентификатор кружка должен быть положительным целым числом' });
  }

  const club = findClub(id);
  if (!club) {
    return res.status(404).json({ error: 'Кружок не найден' });
  }

  if (club.enrolled >= club.capacity) {
    return res.status(400).json({ error: 'Свободных мест нет' });
  }

  club.enrolled += 1;
  try {
    await persistClubs();
  } catch (err) {
    club.enrolled -= 1;
    return res.status(500).json({ error: 'Не удалось сохранить запись' });
  }

  return res.status(200).json(club);
});

app.post('/clubs/:id/leave', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(400).json({ error: 'Идентификатор кружка должен быть положительным целым числом' });
  }

  const club = findClub(id);
  if (!club) {
    return res.status(404).json({ error: 'Кружок не найден' });
  }

  if (club.enrolled <= 0) {
    return res.status(400).json({ error: 'Отменять запись некого: участников уже ноль' });
  }

  club.enrolled -= 1;
  try {
    await persistClubs();
  } catch (err) {
    club.enrolled += 1;
    return res.status(500).json({ error: 'Не удалось сохранить отмену записи' });
  }

  return res.status(200).json(club);
});

app.get('/stats', (req, res) => {
  return res.status(200).json(clubStats());
});

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Некорректный JSON' });
  }
  return next(err);
});

loadClubs()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`API учебных секций: http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Не удалось загрузить данные кружков:', err.message);
    process.exit(1);
  });
