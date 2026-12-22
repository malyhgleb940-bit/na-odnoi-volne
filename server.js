const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const appDir = path.join(__dirname, 'public');
const questions = JSON.parse(fs.readFileSync(path.join(appDir, 'questions.json'), 'utf8'));
const rooms = new Map();

app.use(express.json({ limit: '100kb' }));
app.use(express.static(appDir));

const makeId = () => crypto.randomBytes(5).toString('hex');
const validAnswers = (answers, length) =>
  Array.isArray(answers) &&
  answers.length === length &&
  answers.every(value => Number.isInteger(value) && value >= 0 && value < 4);

app.get('/api/questions', (req, res) => {
  const room = req.query.room ? rooms.get(req.query.room) : null;
  if (req.query.room && !room) {
    return res.status(404).json({ error: 'Комната не найдена или уже недоступна.' });
  }
  const selected = room
    ? room.questionIds.map(id => questions.find(question => question.id === id))
    : questions;
  res.json({ questions: selected });
});

app.post('/api/rooms', (req, res) => {
  const requestedCount = Number(req.body?.count || 50);
  if (![20, 50].includes(requestedCount)) {
    return res.status(400).json({ error: 'Выбери полный тест или короткий режим.' });
  }

  let id;
  do { id = makeId(); } while (rooms.has(id));
  const owner = crypto.randomBytes(24).toString('hex');
  const shuffled = [...questions].sort(() => Math.random() - 0.5);
  const questionIds = (requestedCount === 50 ? questions : shuffled.slice(0, 20))
    .map(question => question.id);

  rooms.set(id, { owner, questionIds, participants: [] });
  res.json({ id, owner, count: questionIds.length });
});

app.post('/api/rooms/:id/answer', (req, res) => {
  const room = rooms.get(req.params.id);
  if (!room) {
    return res.status(404).json({ error: 'Комната не найдена или уже недоступна.' });
  }

  const { name, answers } = req.body || {};
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 40) {
    return res.status(400).json({ error: 'Проверь имя участника.' });
  }
  if (!validAnswers(answers, room.questionIds.length)) {
    return res.status(400).json({ error: 'Количество или формат ответов не совпадает с тестом.' });
  }
  if (room.participants.length >= 2) {
    return res.status(409).json({ error: 'В этой комнате уже два участника.' });
  }

  room.participants.push({ name: name.trim(), answers });
  res.json({ success: true });
});

app.get('/api/rooms/:id/result', (req, res) => {
  const room = rooms.get(req.params.id);
  if (!room || req.query.owner !== room.owner) {
    return res.status(404).json({ error: 'Комната не найдена.' });
  }
  if (room.participants.length < 2) {
    return res.json({ complete: false });
  }

  const [first, second] = room.participants;
  const roomQuestions = room.questionIds.map(id => questions.find(question => question.id === id));
  const matches = roomQuestions.map((question, index) => ({
    question: question.q,
    category: question.category,
    first: question.opts[first.answers[index]],
    second: question.opts[second.answers[index]],
    same: first.answers[index] === second.answers[index]
  }));
  const overall = Math.round(matches.filter(item => item.same).length / matches.length * 100);
  const categories = [...new Set(roomQuestions.map(question => question.category))];
  const details = categories.map(name => {
    const group = matches.filter(item => item.category === name);
    return {
      name,
      score: Math.round(group.filter(item => item.same).length / group.length * 100),
      total: group.length
    };
  });

  res.json({
    complete: true,
    names: [first.name, second.name],
    overall,
    details,
    matches,
    sharedCount: matches.filter(item => item.same).length,
    differentCount: matches.filter(item => !item.same).length
  });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(appDir, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server started on port ${PORT}`);
});
