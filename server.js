const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 3000;
const appDir = path.join(__dirname, 'public');
const questions = JSON.parse(fs.readFileSync(path.join(appDir, 'questions.json'), 'utf8'));

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
  throw new Error('Set SUPABASE_URL and SUPABASE_ANON_KEY environment variables.');
}

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

app.use(express.json({ limit: '100kb' }));
app.use(express.static(appDir));

const makeId = () => crypto.randomBytes(5).toString('hex');
const validAnswers = (answers, length) =>
  Array.isArray(answers) &&
  answers.length === length &&
  answers.every(value => Number.isInteger(value) && value >= 0 && value < 4);

const sendDatabaseError = (res, error) => {
  const message = error?.message || '';
  if (message.includes('ROOM_NOT_FOUND')) {
    return res.status(404).json({ error: 'Комната не найдена или уже недоступна.' });
  }
  if (message.includes('ROOM_FULL')) {
    return res.status(409).json({ error: 'В этой комнате уже два участника.' });
  }
  if (message.includes('INVALID_NAME')) {
    return res.status(400).json({ error: 'Проверь имя участника.' });
  }
  if (message.includes('INVALID_ANSWERS')) {
    return res.status(400).json({ error: 'Количество или формат ответов не совпадает с тестом.' });
  }
  console.error('Supabase error:', message);
  return res.status(500).json({ error: 'Не удалось сохранить данные. Попробуй ещё раз.' });
};

app.get('/api/questions', async (req, res) => {
  if (!req.query.room) {
    return res.json({ questions });
  }

  const { data: questionIds, error } = await supabase.rpc(
    'get_quiz_room_questions',
    { p_room_id: req.query.room }
  );

  if (error) return sendDatabaseError(res, error);
  if (!questionIds) {
    return res.status(404).json({ error: 'Комната не найдена или уже недоступна.' });
  }

  const selected = questionIds
    .map(id => questions.find(question => question.id === id))
    .filter(Boolean);

  if (selected.length !== questionIds.length) {
    return res.status(500).json({ error: 'Не удалось загрузить вопросы этой комнаты.' });
  }

  return res.json({ questions: selected });
});

app.post('/api/rooms', async (req, res) => {
  const requestedCount = Number(req.body?.count || 50);
  if (![20, 50].includes(requestedCount)) {
    return res.status(400).json({ error: 'Выбери полный тест или короткий режим.' });
  }

  const id = makeId();
  const owner = crypto.randomBytes(24).toString('hex');
  const shuffled = [...questions].sort(() => Math.random() - 0.5);
  const questionIds = (requestedCount === 50 ? questions : shuffled.slice(0, 20))
    .map(question => question.id);

  const { error } = await supabase.rpc('create_quiz_room', {
    p_id: id,
    p_owner_token: owner,
    p_question_ids: questionIds
  });

  if (error) return sendDatabaseError(res, error);
  return res.json({ id, owner, count: questionIds.length });
});

app.post('/api/rooms/:id/answer', async (req, res) => {
  const { name, answers } = req.body || {};

  if (typeof name !== 'string' || !name.trim() || name.trim().length > 40) {
    return res.status(400).json({ error: 'Проверь имя участника.' });
  }
  if (!Array.isArray(answers) || !answers.every(
    value => Number.isInteger(value) && value >= 0 && value < 4
  )) {
    return res.status(400).json({ error: 'Количество или формат ответов не совпадает с тестом.' });
  }

  const { error } = await supabase.rpc('submit_quiz_answer', {
    p_room_id: req.params.id,
    p_name: name.trim(),
    p_answers: answers
  });

  if (error) return sendDatabaseError(res, error);
  return res.json({ success: true });
});

app.get('/api/rooms/:id/result', async (req, res) => {
  const { data: room, error } = await supabase.rpc('get_quiz_room_state', {
    p_room_id: req.params.id,
    p_owner_token: req.query.owner || ''
  });

  if (error) return sendDatabaseError(res, error);
  if (!room) {
    return res.status(404).json({ error: 'Комната не найдена.' });
  }

  const participants = room.participants || [];
  if (participants.length < 2) {
    return res.json({ complete: false });
  }

  const [first, second] = participants;
  const roomQuestions = room.question_ids
    .map(id => questions.find(question => question.id === id));

  if (roomQuestions.some(question => !question)) {
    return res.status(500).json({ error: 'Не удалось загрузить вопросы этой комнаты.' });
  }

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

  return res.json({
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
