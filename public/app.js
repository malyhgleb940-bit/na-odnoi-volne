

const $ = s => document.querySelector(s);

const sections = ['#home', '#created', '#quiz', '#nameStep', '#waiting', '#result'];

function show(id) {
  sections.forEach(s => {
    const el = $(s);
    if (el) el.classList.toggle('hidden', s !== id);
  });
}

let questions = [];
let roomId = '';
let ownerKey = '';
let answers = [];
let step = 0;

const params = new URLSearchParams(location.search);
const roomParam = params.get('room');

async function loadQuestions() {
  const r = await fetch('/api/questions');
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || 'Не удалось загрузить вопросы');
  questions = d.questions;
}

$('#create').onclick = async () => {
  try {
    await loadQuestions();

    const r = await fetch('/api/rooms', { method: 'POST' });
    const d = await r.json();

    if (!r.ok) throw new Error(d.error || 'Не удалось создать комнату');

    roomId = d.id;
    ownerKey = d.owner;

    $('#invite').value = `${location.origin}/?room=${roomId}`;
    $('#owner').value = `${location.origin}/?owner=${roomId}&key=${ownerKey}`;

    $('#startMyTest').onclick = () => begin(roomId);

    $('#openOwner').onclick = () => {
      location.href = $('#owner').value;
    };

    show('#created');
  } catch (e) {
    alert(e.message);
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
  const q = questions[step];

  $('#qmeta').textContent = `ВОПРОС ${step + 1} ИЗ ${questions.length}`;
  $('#question').textContent = q.q;
  $('#bar').style.width = `${(step + 1) / questions.length * 100}%`;

  $('#options').innerHTML = q.opts.map((option, i) => `
    <label class="option">
      <input type="radio" name="answer" value="${i}"
        ${answers[step] === i ? 'checked' : ''}>
      <span>${option}</span>
    </label>
  `).join('');

  $('#prev').style.visibility = step === 0 ? 'hidden' : 'visible';
  $('#next').textContent = step === questions.length - 1
    ? 'Продолжить →'
    : 'Далее →';
}

$('#next').onclick = () => {
  const chosen = document.querySelector('input[name="answer"]:checked');

  if (!chosen) {
    alert('Выбери один вариант.');
    return;
  }

  answers[step] = Number(chosen.value);

  if (step < questions.length - 1) {
    step++;
    renderQuestion();
  } else {
    show('#nameStep');
  }
};

$('#prev').onclick = () => {
  if (step > 0) {
    step--;
    renderQuestion();
  }
};

$('#submitAnswers').onclick = async () => {
  const name = $('#participantName').value.trim();

  if (!name) {
    alert('Введи имя или псевдоним.');
    return;
  }

  try {
    const r = await fetch(`/api/rooms/${roomId}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, answers })
    });

    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Не удалось отправить ответы');

    show('#waiting');
  } catch (e) {
    alert(e.message);
  }
};

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

async function showResult(id, key) {
  const r = await fetch(
    `/api/rooms/${id}/result?owner=${encodeURIComponent(key)}`
  );

  const d = await r.json();

  if (!r.ok) {
    alert(d.error || 'Не удалось открыть результаты');
    return;
  }

  show('#result');

  if (!d.complete) {
    $('#result').innerHTML = `
      <div class="eyebrow">КОМНАТА ОЖИДАЕТ</div>
      <h2>Пока ответил только один участник</h2>
      <p>Когда второй человек закончит тест, обнови эту страницу.</p>
      <button onclick="location.reload()">Проверить снова</button>
    `;
    return;
  }

  $('#names').textContent = d.names.join(' + ');
  $('#overall').textContent = d.overall + '%';
  $('#resultTitle').textContent =
    d.overall >= 80 ? 'Вы во многом совпадаете' :
    d.overall >= 50 ? 'Есть общие точки и различия' :
    'У вас много поводов узнать друг друга';

  $('#bars').innerHTML = d.details.map(x => `
    <div class="metric">
      <div class="metrichead">
        <span>${escapeHtml(x.name)}</span>
        <b>${x.score}%</b>
      </div>
      <div class="track"><div style="width:${x.score}%"></div></div>
    </div>
  `).join('');

  $('#compare').innerHTML = d.matches.map(x => `
    <div class="compareitem">
      <strong>
        ${escapeHtml(x.question)}
        <span class="${x.same ? 'match' : 'diff'}">
          ${x.same ? 'Совпало' : 'Различается'}
        </span>
      </strong>
      <p>${escapeHtml(d.names[0])}: ${escapeHtml(x.first)}</p>
      <p>${escapeHtml(d.names[1])}: ${escapeHtml(x.second)}</p>
    </div>
  `).join('');
}

(async () => {
  try {
    if (roomParam) {
      await loadQuestions();
      begin(roomParam);
    } else if (params.has('owner') && params.has('key')) {
      await showResult(params.get('owner'), params.get('key'));
    }
  } catch (e) {
    alert(e.message);
  }
})();
