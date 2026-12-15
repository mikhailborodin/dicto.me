const race = get('race');
const typing = get('typing');
const target = get('target');
const phrase = target.textContent;
let clip;
const voiceMs = examples.dictation.duration * 1000;
const mascot = get('mascot');
const home = get('home');
const voice = get('voice');
const poster = mascot.querySelector('img');
const surface = mascot.querySelector('canvas');
const brush = surface.getContext('2d');
const sizeSuffix = matchMedia('(max-width: 760px)').matches ? '-small' : '';
let sprint;
let pivot;
let inView = true;
let returnTimer;
const challenge = Number(new URLSearchParams(location.search).get('race'));
const hasChallenge = Number.isSafeInteger(challenge) && challenge >= 10 && challenge <= 3600000;
const time = ms => (ms / 1000).toFixed(2).replace('.', ',') + ' с';
let startedAt;
let frame;
let resultMs;
let noticeTimer;

function setPhase(phase) {
  race.dataset.phase = phase;
  const active = phase === 'ready' || phase === 'running';
  get('start').hidden = phase !== 'idle';
  get('attempt').hidden = get('cancel').hidden = !active;
  get('result').hidden = phase !== 'done';
}

// The Blender rig moves the planted ankle 1.03 units per frame in a 13.98-unit
// square. Advance by distance while travelling, and by time when running in place.
const framesPerWidth = 13.98 / 1.03;
let motionFrame;
let leg;
let lastTime = 0;
let lastX;
let stride = 0;
let displayed = -1;

// Keep the first frame visible until the full gait is decoded. The turn is
// only needed after entering the race and never blocks the first screen.
function loadFrames(name) {
  const image = new Image();
  image.fetchPriority = 'low';
  image.src = 'assets/' + name + sizeSuffix + '.webp';
  return image.decode().then(() => image);
}

function pose(index) {
  if (index === displayed) return;
  displayed = index;
  const sheet = index >= 20 ? pivot : sprint;
  const cell = index % 20;
  const size = surface.width;
  brush.clearRect(0, 0, size, size);
  brush.drawImage(sheet, cell % 5 * size, Math.floor(cell / 5) * size, size, size, 0, 0, size, size);
  const planted = index >= 20 || (index % 10 >= 2 && index % 10 <= 6);
  mascot.style.setProperty('--contact', planted ? 1 : .72);
}

function placeAt(anchor) {
  if (mascot.parentElement !== anchor) anchor.append(mascot);
  home.parentElement.inert = anchor !== home;
  mascot.style.transform = '';
  lastX = undefined;
}

function runTo(anchor, immediate = false) {
  if (immediate || reducedMotion.matches || !sprint) {
    leg = null;
    placeAt(anchor);
    return;
  }
  if (leg?.target === anchor || (!leg && mascot.parentElement === anchor)) return;
  const from = mascot.getBoundingClientRect();
  const exiting = mascot.parentElement !== anchor;
  // Only change scale when completely past the edge. Both runs take place on
  // the local ground plane, so scrolling never adds lift to the footsteps.
  lastX = from.left + from.width / 2;
  leg = {
    target: anchor, exiting, x: lastX, elapsed: 0,
    duration: exiting ? (anchor === voice ? 465 : 340) : 310
  };
  scheduleFrame();
}

function advanceStride(frames) {
  stride = (stride + frames) % 20;
  pose(Math.floor(stride));
}

function enterFromEdge(target) {
  placeAt(target);
  const width = target.offsetWidth;
  const enteringRace = target === voice;
  const x = enteringRace ? race.getBoundingClientRect().left - width / 2
    : document.documentElement.clientWidth + width / 2;
  leg = {target, x, elapsed: 0, duration: enteringRace ? 380 : 510};
  lastX = x;
  mascot.style.transform = enteringRace ? 'translateX(-100vw)' : 'translateX(100vw)';
}

function travel(dt) {
  // Cap each movement step if resizing or opening the keyboard delayed a paint.
  leg.elapsed = Math.min(leg.duration, leg.elapsed + dt);
  const t = leg.elapsed / leg.duration;
  if (leg.pivot) {
    if (t < 1) return pose(20 + Math.floor(t * 10));
    leg = null;
    stride = 13;
    return pose(13);
  }

  const bounds = mascot.parentElement.getBoundingClientRect();
  const center = bounds.left + bounds.width / 2;
  const end = leg.exiting ? document.documentElement.clientWidth + bounds.width / 2 : center;
  const x = leg.x + (end - leg.x) * t;
  const returning = !leg.exiting && leg.target === home && leg.x > center;
  mascot.style.transform = 'translateX(' + (x - center) + 'px)' + (returning ? ' scaleX(-1)' : '');

  if (returning) {
    // Count backwards from heel strike (frame 3) so the turn begins on a planted foot.
    const remaining = (end - x) / bounds.width * framesPerWidth;
    stride = ((3 + remaining) % 20 + 20) % 20;
    pose(Math.floor(stride));
  } else {
    advanceStride(Math.abs(x - lastX) / bounds.width * framesPerWidth);
  }
  lastX = x;
  if (t < 1) return;
  if (leg.exiting) return enterFromEdge(leg.target);
  mascot.style.transform = '';
  lastX = undefined;
  leg = returning && pivot ? {target: home, pivot: true, elapsed: 0, duration: 290} : null;
}

function scheduleFrame() {
  if (!motionFrame && sprint && !reducedMotion.matches && (inView || leg)) {
    motionFrame = requestAnimationFrame(animateMascot);
  }
}

function animateMascot(now) {
  motionFrame = null;
  const dt = Math.min(40, Math.max(0, now - lastTime));
  lastTime = now;
  if (leg) {
    travel(dt);
  } else if (mascot.parentElement === voice) {
    const lane = voice.getBoundingClientRect();
    const distance = lastX === undefined ? 0 : Math.abs(lane.left - lastX);
    advanceStride(distance ? distance / lane.width * framesPerWidth : dt / 32);
    lastX = lane.left;
  } else {
    advanceStride(dt / 32);
  }
  scheduleFrame();
}

async function syncMotion() {
  cancelAnimationFrame(motionFrame);
  motionFrame = null;
  if (leg) placeAt(leg.target);
  leg = null;
  poster.hidden = false;
  surface.hidden = true;
  if (reducedMotion.matches || !brush) return;
  if (!sprint) {
    await poster.decode().catch(() => {});
    if (reducedMotion.matches) return;
    try {
      sprint = await loadFrames('sprint');
    } catch {
      return; // The poster and game still work without animation assets.
    }
    surface.width = surface.height = sprint.naturalWidth / 5;
  }
  if (reducedMotion.matches) return;
  pose(0);
  surface.hidden = false;
  poster.hidden = true;
  scheduleFrame();
}

new IntersectionObserver(([entry]) => {
  inView = entry.isIntersecting;
  scheduleFrame();
}).observe(mascot);
reducedMotion.addEventListener('change', syncMotion);
syncMotion();

function resetRace(next = home, immediate = false) {
  clearTimeout(returnTimer);
  runTo(next, immediate);
  cancelAnimationFrame(frame);
  if (clip) {
    clip.pause();
    clip.currentTime = 0;
  }
  voice.getAnimations().forEach(animation => animation.cancel());
  voice.style.left = get('typist').style.left = '0%';
  typing.value = '';
  target.textContent = phrase;
  get('elapsed').textContent = time(0);
  get('feedback').textContent = '';
  get('race-title').textContent = hasChallenge ? 'Вам бросили вызов' : 'Обгоните голос';
  get('hint').textContent = hasChallenge
    ? 'Время соперника — ' + time(challenge) + '. Голос — 2 секунды. Побьёте оба результата?'
    : 'Успеете напечатать фразу за 2 секунды?';
  setPhase('idle');
}

function prepare() {
  stopDemo();
  if (!pivot && !reducedMotion.matches) {
    loadFrames('pivot').then(image => { pivot = image; }).catch(() => {});
  }
  clip ??= new Audio(examples.dictation.file);
  resetRace(voice);
  setPhase('ready');
  get('race-title').textContent = 'Напечатайте фразу';
  get('hint').textContent = 'С первой буквой зазвучит запись. Можно без заглавной буквы и точки.';
  get('race-status').textContent = get('hint').textContent;
  typing.focus({preventScroll:true});
  race.scrollIntoView({block:'nearest'});
  trackDictoGoal('dicto_race_ready', { challenge: hasChallenge });
}

function tick() {
  const ms = performance.now() - startedAt;
  if (ms > 3600000) {
    resetRace();
    return;
  }
  get('elapsed').textContent = time(ms);
  voice.style.left = Math.min(100, ms / voiceMs * 100) + '%';
  frame = requestAnimationFrame(tick);
}

function celebrate() {
  if (reducedMotion.matches || !race.animate) return;
  const finish = race.querySelector('.finish');
  for (let i = 0; i < 32; i++) {
    const bit = document.createElement('i');
    finish.append(bit);
    const vx = -Math.random() * Math.min(race.clientWidth * .75, 490);
    const vy = -(80 + Math.random() * 300);
    const path = Array.from({length: 19}, (_, n) => {
      const t = n / 18;
      return {
        transform: 'translate(' + vx*t + 'px,' + (vy*t + 450*t*t) + 'px) rotate(' + 540*t + 'deg)',
        opacity: Math.min(1, (1-t)*4)
      };
    });
    const flight = bit.animate(path, {duration: 830 + Math.random() * 340});
    flight.onfinish = () => bit.remove();
  }
}

function finishRace() {
  cancelAnimationFrame(frame);
  resultMs = Math.max(10, Math.round((performance.now() - startedAt) / 10) * 10);
  const won = resultMs < voiceMs;
  const title = resultMs === voiceMs ? 'Фотофиниш! Ничья' : won ? 'Вы обогнали голос!' : 'Голос быстрее на ' + time(resultMs - voiceMs);
  get('race-title').textContent = title;
  const separator = document.createElement('b');
  separator.textContent = ' · ';
  const duration = document.createElement('span');
  duration.textContent = 'Аудиозапись — 2,00 с';
  get('hint').replaceChildren('Ваш набор — ' + time(resultMs), separator, duration);
  const comparison = hasChallenge ? (resultMs < challenge ? 'Вы обошли соперника! ' :
    resultMs === challenge ? 'У вас с соперником ничья. ' : 'Соперник быстрее на ' + time(resultMs - challenge) + '. ') : '';
  get('score').textContent = comparison + 'Сравниваем с длительностью фразы «Пришлю макет в пятницу». Время распознавания на Mac в гонку не входит.';
  if (won && !reducedMotion.matches && voice.animate) {
    voice.animate([{left: voice.style.left}, {left: '100%'}], voiceMs - resultMs);
  }
  voice.style.left = '100%';
  setPhase('done');
  typing.blur();
  get('share').focus({preventScroll:true});
  get('race-status').textContent = [title, get('hint').textContent, comparison].join('. ');
  race.scrollIntoView({block:'nearest'});
  celebrate();
  trackDictoGoal('dicto_race_finished', { challenge: hasChallenge, winner: won ? 'keyboard' : resultMs === voiceMs ? 'draw' : 'voice' });
}

function preventPaste(event) {
  event.preventDefault();
  get('feedback').textContent = 'Для гонки наберите фразу вручную.';
}
typing.addEventListener('paste', preventPaste);
typing.addEventListener('drop', preventPaste);
typing.addEventListener('beforeinput', event => {
  if (['insertFromPaste', 'insertFromDrop'].includes(event.inputType)) preventPaste(event);
});

typing.addEventListener('input', () => {
  const input = typing.value.toLowerCase().trimStart().replace(/\s+/g, ' ');
  if (race.dataset.phase === 'ready' && input) {
    startedAt = performance.now();
    setPhase('running');
    // The voice finishes on its own clock, including when the player wins.
    returnTimer = setTimeout(() => runTo(home), voiceMs);
    clip.play().catch(() => {}); // The timer runs even if sound is unavailable.
    tick();
    trackDictoGoal('dicto_race_started', { challenge: hasChallenge });
  }
  if (race.dataset.phase !== 'running') return;
  const expected = phrase.toLowerCase();
  let count = 0;
  while (count < expected.length && expected[count] === input[count]) count++;
  const matched = document.createElement('span');
  matched.textContent = phrase.slice(0, count);
  target.replaceChildren(matched, phrase.slice(count));
  if (!reducedMotion.matches) {
    document.querySelector('.key').animate([{transform: 'translateY(7%)'}, {transform:'none'}], 120);
  }
  get('typist').style.left = count / expected.length * 100 + '%';
  get('feedback').textContent = count === input.length ? '' :
    /[a-z]/.test(input) ? 'Переключитесь на русскую раскладку.' : 'Исправьте опечатку с позиции ' + (count+1) + '.';
  if (input.trimEnd().replace(/\.$/, '') === expected) finishRace();
});

function cancelRace() {
  resetRace();
  get('start').focus({preventScroll:true});
}
get('start').addEventListener('click', prepare);
get('retry').addEventListener('click', prepare);
get('cancel').addEventListener('click', cancelRace);
typing.addEventListener('keydown', event => {
  if (event.key === 'Escape') cancelRace();
});
document.addEventListener('demo-start', () => {
  if (['running', 'ready'].includes(race.dataset.phase)) resetRace();
  else clip?.pause();
});
window.addEventListener('pagehide', () => resetRace(home, true));

async function copyLink(url, notice = get('notice')) {
  try {
    await navigator.clipboard.writeText(url);
    notice.textContent = 'Ссылка скопирована';
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => notice.textContent = '', 2500);
  } catch {
    const dialog = get('manual');
    const field = dialog.querySelector('input');
    field.value = url;
    dialog.showModal();
    field.select();
  }
}

document.querySelector('[data-copy]').addEventListener('click', () => copyLink('https://dicto.me/'));
const challengeDialog = get('challenge');
const card = challengeDialog.querySelector('canvas');
let challengeUrl;

async function drawCard(ms) {
  // Always export the full stride, regardless of the current animation frame.
  const runner = new Image();
  runner.src = 'assets/stride.webp';
  await Promise.all([runner.decode(), document.fonts.ready]);
  const c = card.getContext('2d');
  const ink = '#100f0e';
  const orange = '#fa5011';
  c.fillStyle = '#fbf9f5';
  c.fillRect(0, 0, 1200, 630);
  c.drawImage(runner, 592, -10, 590, 590);
  c.fillStyle = ink;
  [14, 30, 52, 30, 14].forEach((height, index) => {
    c.beginPath();
    c.roundRect(66 + index*13, 77-height/2, 7, height, 4);
    c.fill();
  });
  function line(text, y, size, weight, color) {
    c.fillStyle = color;
    c.font = weight + ' ' + size + 'px InterTight, sans-serif';
    c.fillText(text, 62, y, 535);
  }
  c.font = '820 52px InterTight, sans-serif';
  c.fillText('Dicto', 139, 96);
  line(ms ? 'Моё время' : 'Обгоните', 252, 102, 830, ink);
  line(ms ? time(ms) : 'голос.', 366, 119, 840, orange);
  line(ms ? 'Голос — 2 секунды.' : 'Успеете напечатать фразу', 442, 39, 560, ink);
  line(ms ? 'А ты быстрее?' : 'за 2 секунды?', 488, 39, 560, ink);
  c.fillStyle = ink;
  c.fillRect(0, 545, 1200, 85);
  line('dicto.me', 601, 38, 720, 'white');
  for (let i = 0; i < 33; i++) c.fillRect(245 + i*25, 586, 13, 3);
  for (let i = 0; i < 4; i++) c.fillRect(1100 + (i%2)*21, 545 + i*21, 21, 21);
}

get('share').addEventListener('click', async () => {
  const base = location.protocol === 'file:' ? 'https://dicto.me/' : location.origin + location.pathname;
  challengeUrl = base + '?race=' + resultMs + '#race';
  get('native-share').hidden = !navigator.share;
  get('copy-status').textContent = '';
  challengeDialog.showModal();
  trackDictoGoal('dicto_challenge_clicked');
  try {
    await drawCard(resultMs);
    get('save').href = card.toDataURL('image/png');
  } catch {
    // When opened directly from disk the canvas can be tainted.
    get('save').hidden = true;
  }
});
get('copy-race').addEventListener('click', () => copyLink(challengeUrl, get('copy-status')));
get('native-share').addEventListener('click', async () => {
  try {
    await navigator.share({title: 'Гонка с Dicto', text: 'Моё время — ' + time(resultMs) + '. А ты обгонишь голос?', url: challengeUrl});
  } catch (error) {
    if (error.name !== 'AbortError') await copyLink(challengeUrl, get('copy-status'));
  }
});

resetRace();
if (hasChallenge) trackDictoGoal('dicto_challenge_opened');
