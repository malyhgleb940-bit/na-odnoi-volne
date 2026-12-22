const $ = selector => document.querySelector(selector);
const sections = ['#home', '#created', '#quiz', '#nameStep', '#waiting', '#result'];

function show(id) {
  sections.forEach(selector => {
    const element = $(selector);
    if (element) element.classList.toggle('hidden', selector !== id);
  });
}

let questions = [];
let roomId = '';
let answers = [];
let step = 0;
const params = new URLSearchParams(location.search);
const roomParam = params.get('room');

async function loadQuestions(id) {
  const url = id ? `/api/questions?room=${encodeURIComponent(id)}` : '/api/questions';
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Не удалось загрузить вопросы');
  questions = data.questions;
}

$('#create').onclick = async () => {
  try {
    const count = Number(document.querySelector('input[name="mode"]:checked').value);
    const response = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Не удалось создать комнату');

    roomId = data.id;
    await loadQuestions(roomId);
    $('#invite').value = `${location.origin}/?room=${roomId}`;
    $('#owner').value = `${location.origin}/?owner=${roomId}&key=${data.owner}`;
    $('#startMyTest').onclick = () => begin(roomId);
    $('#openOwner').onclick = () => { location.href = $('#owner').value; };
    show('#created');
  } catch (error) {
    alert(error.message);
  }
};

document.querySelectorAll('[data-copy]').forEach(button => {
  button.onclick = async () => {
    const input = $('#' + button.dataset.copy);
    try {
      await navigator.clipboard.writeText(input.value);
    } catch {
      input.select();
      document.execCommand('copy');
    }
    button.textContent = 'Скопировано';
  };
});

function begin(id) {
  roomId = id;
  answers = Array(questions.length).fill(null);
  step = 0;
  show('#quiz');
  renderQuestion();
}

function renderQuestion() {
  const question = questions[step];
  $('#counter').textContent = `${step + 1} / ${questions.length}`;
  $('#qmeta').textContent = question.category.toUpperCase();
  $('#question').textContent = question.q;
  $('#bar').style.width = `${(step + 1) / questions.length * 100}%`;
  $('#options').innerHTML = question.opts.map((option, index) => `
    <label class="option">
      <input type="radio" name="answer" value="${index}" ${answers[step] === index ? 'checked' : ''}>
      <span>${escapeHtml(option)}</span>
    </label>
  `).join('');
  $('#prev').style.visibility = step === 0 ? 'hidden' : 'visible';
  $('#next').textContent = step === questions.length - 1 ? 'Завершить →' : 'Далее →';
}

$('#next').onclick = () => {
  const selected = document.querySelector('input[name="answer"]:checked');
  if (!selected) {
    alert('Выбери один вариант ответа.');
    return;
  }
  answers[step] = Number(selected.value);
  if (step < questions.length - 1) {
    step += 1;
    renderQuestion();
  } else {
    show('#nameStep');
  }
};

$('#prev').onclick = () => {
  if (step > 0) {
    step -= 1;
    renderQuestion();
  }
};

$('#submitAnswers').onclick = async () => {
  const name = $('#participantName').value.trim();
  if (!name) {
    alert('Введи имя или псевдоним.');
    return;
  }
  const button = $('#submitAnswers');
  button.disabled = true;
  try {
    const response = await fetch(`/api/rooms/${roomId}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, answers })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Не удалось отправить ответы');
    show('#waiting');
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
  }
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

async function showResult(id, key) {
  const response = await fetch(`/api/rooms/${encodeURIComponent(id)}/result?owner=${encodeURIComponent(key)}`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Не удалось открыть результаты');
  show('#result');

  if (!data.complete) {
    $('#result').innerHTML = `
      <div class="eyebrow">КОМНАТА ОЖИДАЕТ</div>
      <div class="bigicon">♡</div>
      <h2>Пока ответил только один участник</h2>
      <p>Когда второй участник закончит, открой эту ссылку ещё раз, чтобы посмотреть сравнение.</p>
    `;
    return;
  }

  $('#names').textContent = data.names.join(' + ');
  $('#overall').textContent = data.overall + '%';
  $('#sharedCount').textContent = data.sharedCount;
  $('#differentCount').textContent = data.differentCount;
  $('#resultTitle').textContent = data.overall >= 80
    ? 'У вас много общего!'
    : data.overall >= 50
      ? 'Вы совпадаете в важном'
      : 'У вас есть что открыть друг в друге';

  $('#bars').innerHTML = data.details.map(item => `
    <div class="metric">
      <div class="metrichead"><span>${escapeHtml(item.name)}</span><b>${item.score}%</b></div>
      <div class="track"><div style="width:${item.score}%"></div></div>
    </div>
  `).join('');

  const ranked = [...data.details].sort((a, b) => b.score - a.score);
  $('#bestCategory').textContent = ranked.length
    ? `${ranked[0].name} — ${ranked[0].score}% совпадений. Здесь у вас особенно много общего.`
    : 'Сравните ответы и найдите то, что вас объединяет.';
  const lowest = [...ranked].sort((a, b) => a.score - b.score)[0];
  $('#talkCategory').textContent = lowest
    ? `${lowest.name} — ${lowest.score}% совпадений. Это хорошая тема, чтобы спокойно обсудить ваши взгляды.`
    : 'Различия помогают лучше узнать друг друга.';

  $('#compare').innerHTML = data.matches.map(item => `
    <article class="compareitem">
      <div class="compare-question"><span>${escapeHtml(item.category)}</span><b class="${item.same ? 'match' : 'diff'}">${item.same ? 'Совпало' : 'По-разному'}</b></div>
      <strong>${escapeHtml(item.question)}</strong>
      <p><span>${escapeHtml(data.names[0])}</span>${escapeHtml(item.first)}</p>
      <p><span>${escapeHtml(data.names[1])}</span>${escapeHtml(item.second)}</p>
    </article>
  `).join('');
}

(async () => {
  try {
    if (roomParam) {
      await loadQuestions(roomParam);
      begin(roomParam);
    } else if (params.has('owner') && params.has('key')) {
      await showResult(params.get('owner'), params.get('key'));
    }
  } catch (error) {
    alert(error.message);
  }
})();
