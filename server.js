
const express = require('express');
const crypto = require('crypto');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const rooms = new Map();

const questions = [
  { category: 'Общение', q: 'Как тебе удобнее общаться?', opts: ['Переписываться', 'Созваниваться', 'Встречаться лично', 'По-разному'] },
  { category: 'Общение', q: 'Как быстро ты обычно отвечаешь на сообщения?', opts: ['Сразу', 'Когда появляется время', 'Могу забыть', 'Зависит от человека'] },
  { category: 'Общение', q: 'Что важнее в разговоре?', opts: ['Юмор', 'Искренность', 'Общие интересы', 'Умение слушать'] },
  { category: 'Общение', q: 'Любишь долгие разговоры?', opts: ['Очень', 'Иногда', 'Предпочитаю короткие', 'Зависит от темы'] },
  { category: 'Общение', q: 'Как относишься к неожиданным сообщениям?', opts: ['Обожаю', 'Нормально', 'Предпочитаю заранее', 'Зависит от настроения'] },

  { category: 'Отдых', q: 'Идеальный выходной — это...', opts: ['Дома с фильмом', 'Прогулка', 'Поездка куда-нибудь', 'Встреча с друзьями'] },
  { category: 'Отдых', q: 'Какой отдых тебе ближе?', opts: ['Активный', 'Спокойный', 'Творческий', 'Люблю разнообразие'] },
  { category: 'Отдых', q: 'Что выберешь вечером?', opts: ['Фильм', 'Игру', 'Музыку', 'Прогулку'] },
  { category: 'Отдых', q: 'Любишь спонтанные планы?', opts: ['Да, очень', 'Скорее да', 'Скорее нет', 'Нет, люблю планировать'] },
  { category: 'Отдых', q: 'Где приятнее провести время?', opts: ['На природе', 'В городе', 'Дома', 'В новом месте'] },

  { category: 'Интересы', q: 'Какую музыку чаще слушаешь?', opts: ['Поп', 'Рок', 'Электронную', 'Разную'] },
  { category: 'Интересы', q: 'Что интереснее смотреть?', opts: ['Комедии', 'Фантастику', 'Детективы', 'Документальное'] },
  { category: 'Интересы', q: 'Что тебе ближе?', opts: ['Игры', 'Книги', 'Фильмы и сериалы', 'Спорт'] },
  { category: 'Интересы', q: 'Любишь узнавать новое?', opts: ['Постоянно', 'Иногда', 'Если тема интересная', 'Не особо'] },
  { category: 'Интересы', q: 'Какую поездку выберешь?', opts: ['Море', 'Горы', 'Большой город', 'Тихое место'] },

  { category: 'Привычки', q: 'Ты скорее...', opts: ['Жаворонок', 'Сова', 'Что-то среднее', 'Режим постоянно меняется'] },
  { category: 'Привычки', q: 'Как относишься к порядку?', opts: ['Люблю порядок', 'Творческий беспорядок', 'Как получится', 'Мне всё равно'] },
  { category: 'Привычки', q: 'Как принимаешь решения?', opts: ['Быстро', 'Долго думаю', 'По ощущениям', 'Советуюсь с другими'] },
  { category: 'Привычки', q: 'Что чаще выбираешь?', opts: ['План', 'Импровизацию', 'Сочетание обоих', 'Зависит от ситуации'] },
  { category: 'Привычки', q: 'Как относишься к переменам?', opts: ['Люблю их', 'Иногда интересно', 'Предпочитаю стабильность', 'Зависит от перемен'] },

  { category: 'Ценности', q: 'Что особенно ценишь в людях?', opts: ['Честность', 'Доброту', 'Чувство юмора', 'Надёжность'] },
  { category: 'Ценности', q: 'Что важнее в дружбе?', opts: ['Доверие', 'Поддержка', 'Общие интересы', 'Уважение'] },
  { category: 'Ценности', q: 'Как лучше решать разногласия?', opts: ['Спокойно обсудить', 'Взять паузу', 'Найти компромисс', 'По ситуации'] },
  { category: 'Ценности', q: 'Что приятнее получить?', opts: ['Внимание', 'Помощь', 'Совместное время', 'Добрые слова'] },
  { category: 'Ценности', q: 'Как относишься к обещаниям?', opts: ['Важно всегда выполнять', 'Главное стараться', 'Лучше не обещать лишнего', 'Смотря какие обещания'] },

  { category: 'Настроение', q: 'Что помогает поднять настроение?', opts: ['Музыка', 'Общение', 'Прогулка', 'Любимое занятие'] },
  { category: 'Настроение', q: 'Какой юмор тебе ближе?', opts: ['Добрый', 'Ироничный', 'Абсурдный', 'Любой хороший'] },
  { category: 'Настроение', q: 'Что выберешь в свободный час?', opts: ['Отдохнуть', 'Узнать что-то новое', 'Поговорить', 'Заняться хобби'] },
  { category: 'Настроение', q: 'Как относишься к сюрпризам?', opts: ['Обожаю', 'Приятно иногда', 'Не люблю неожиданности', 'Зависит от сюрприза'] },
  { category: 'Настроение', q: 'Какое настроение тебе ближе сегодня?', opts: ['Спокойное', 'Энергичное', 'Мечтательное', 'Меняется каждую минуту'] }
];

const makeId = () => crypto.randomBytes(5).toString('hex');
const validAnswers = a =>
  Array.isArray(a) &&
  a.length === questions.length &&
  a.every(x => Number.isInteger(x) && x >= 0 && x < 4);

app.get('/api/questions', (req, res) => {
  res.json({
    questions: questions.map(({ category, q, opts }) => ({ category, q, opts }))
  });
});

app.post('/api/rooms', (req, res) => {
  let id;
  do { id = makeId(); } while (rooms.has(id));

  const owner = crypto.randomBytes(24).toString('hex');

  rooms.set(id, {
    owner,
    participants: []
  });

  res.json({ id, owner });
});

app.post('/api/rooms/:id/answer', (req, res) => {
  const room = rooms.get(req.params.id);

  if (!room) {
    return res.status(404).json({ error: 'Комната не найдена или уже недоступна.' });
  }

  const { name, answers } = req.body || {};

  if (typeof name !== 'string' || !name.trim() || name.length > 40) {
    return res.status(400).json({ error: 'Проверь имя участника.' });
  }

  if (!validAnswers(answers)) {
    return res.status(400).json({ error: 'Проверь ответы на вопросы.' });
  }

  if (room.participants.length >= 2) {
    return res.status(409).json({ error: 'В этой комнате уже два участника.' });
  }

  room.participants.push({
    name: name.trim(),
    answers
  });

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
  const matches = questions.map((q, i) => ({
    question: q.q,
    category: q.category,
    first: q.opts[first.answers[i]],
    second: q.opts[second.answers[i]],
    same: first.answers[i] === second.answers[i]
  }));

  const overall = Math.round(
    matches.filter(x => x.same).length / questions.length * 100
  );

  const categories = [...new Set(questions.map(q => q.category))];

  const details = categories.map(name => {
    const group = matches.filter(x => x.category === name);
    return {
      name,
      score: Math.round(
        group.filter(x => x.same).length / group.length * 100
      )
    };
  });

  res.json({
    complete: true,
    names: [first.name, second.name],
    overall,
    details,
    matches
  });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server started on port ${PORT}`);
});
