const examples = {
  dictation: {
    duration: 2, file: 'assets/dictation.m4a',
    words: [[0.15, 'Пришлю'], [0.65, ' макет'], [1.05, ' в'], [1.25, ' пятницу.']]
  },
  meeting: {
    duration: 3.76, file: 'assets/meeting.m4a',
    words: [[0.12, '— Когда'], [0.43, ' пришлёшь'], [0.97, ' макет?'],
      [1.98, '\n— В'], [2.18, ' пятницу,'], [2.85, ' до'], [3.1, ' обеда.']]
  }
};

const get = id => document.getElementById(id);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const player = get('play');
const wave = get('wave');
const bars = Array.from({length: 35}, (_, i) => {
  const bar = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bar.setAttribute('x', 2 + i * 7);
  bar.setAttribute('width', 4);
  bar.setAttribute('rx', 2);
  wave.append(bar);
  return bar;
});

function drawWave(seconds = 0) {
  bars.forEach((bar, i) => {
    const intensity = Math.abs(Math.cos(i * .39 + seconds * 6) * Math.sin(i * .98 - seconds * 4));
    const height = 6 + 42 * Math.sin(Math.PI * i / bars.length) * intensity;
    bar.setAttribute('height', height);
    bar.setAttribute('y', 24 - height / 2);
    bar.setAttribute('fill', i / bars.length < seconds / examples[mode].duration ? '#ff591d' : '#191816');
  });
}

let mode = 'dictation';
let playback;

function showText(seconds) {
  const text = examples[mode].words.filter(([at]) => at <= seconds).map(([, word]) => word).join('');
  if (get('words').textContent !== text) get('words').textContent = text;
  get('summary').hidden = mode !== 'meeting' || seconds < examples.meeting.duration;
  if (!reducedMotion.matches || !playback) drawWave(playback ? seconds : 0);
}

function stopDemo() {
  if (playback) {
    cancelAnimationFrame(playback.frame);
    playback.audio.pause();
    playback = null;
  }
  player.classList.remove('playing');
  player.setAttribute('aria-label', mode === 'dictation' ? 'Послушать пример диктовки' : 'Послушать пример встречи');
  get('duration').textContent = mode === 'dictation' ? '0:02' : '0:04';
  showText(Infinity);
}

player.addEventListener('click', () => {
  if (playback) return stopDemo();
  document.dispatchEvent(new Event('demo-start'));
  trackDictoGoal('dicto_demo_started', { demo_mode: mode });
  const example = examples[mode];
  const run = { audio: new Audio(example.file), frame: 0, start: performance.now() };
  playback = run;
  player.classList.add('playing');
  player.setAttribute('aria-label', 'Остановить демо');
  get('announcement').textContent = 'Воспроизведение примера.';
  // Keep the transcript usable if the browser cannot decode the clip.
  run.audio.play().catch(() => {});
  function render(now) {
    if (playback !== run) return;
    const elapsed = (now - run.start) / 1000;
    const seconds = run.audio.currentTime || elapsed;
    if (run.audio.ended || seconds >= example.duration || elapsed > example.duration + 2) {
      stopDemo();
      get('announcement').textContent = get('words').textContent;
    } else {
      showText(seconds);
      run.frame = requestAnimationFrame(render);
    }
  }
  run.frame = requestAnimationFrame(render);
});

const modes = document.querySelectorAll('[data-mode]');
for (const button of modes) {
  button.addEventListener('click', () => {
    if (mode === button.dataset.mode) return;
    get(mode).hidden = true;
    mode = button.dataset.mode;
    get(mode).hidden = false;
    stopDemo();
    for (const option of modes) option.setAttribute('aria-pressed', String(option === button));
    get('announcement').textContent = get('words').textContent;
  });
}

document.querySelector('.install').addEventListener('click', () => {
  get('install').open = true;
  trackDictoGoal('dicto_install_opened');
});
if (location.hash === '#install') get('install').open = true;
for (const button of document.querySelectorAll('[data-download]')) {
  button.addEventListener('click', () => {
    trackDictoGoal('dicto_download_clicked', { placement: button.dataset.download, race: get('race').dataset.phase });
  });
}
window.addEventListener('pagehide', stopDemo);
stopDemo();
