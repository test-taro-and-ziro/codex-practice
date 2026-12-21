const horsePool = [
  { name: 'アカツキ', nick: '先頭を譲らない逃げ馬', style: '逃げ', strategy: 'front', color: '#b87143', emoji: '🐎', best: '短距離', plan: '最初から先頭を狙い、そのままゴールへ' },
  { name: 'ミドリノカゼ', nick: '静かな差し脚', style: '差し', strategy: 'chaser', color: '#749275', emoji: '🐎', best: '中距離', plan: '中盤をキープし、タイミングを見て前へ' },
  { name: 'シロクラウン', nick: '白銀の追い込み', style: '追込', strategy: 'closer', color: '#b8b7a1', emoji: '🐎', best: '長距離', plan: '後方で力をため、最後の直線で一気に抜く' },
  { name: 'ブルーフレア', nick: '未知の先行策', style: '先行', strategy: 'pace', color: '#66879a', emoji: '🐎', best: '中距離', plan: '先頭前後をキープし、ゴール直前で前へ' },
  { name: 'ハヤテノボル', nick: '大逃げの風雲児', style: '大逃げ', strategy: 'bigFront', color: '#a95f47', emoji: '🐎', best: '短距離', plan: '大きくリードを広げ、粘り込む' },
  { name: 'ジザイノホシ', nick: '展開自在の万能馬', style: '自在', strategy: 'versatile', color: '#8b70a8', emoji: '🐎', best: '中距離', plan: '展開を見ながら最適な位置へ動く' },
  { name: 'カゲシノビ', nick: '好位からの鋭い差し', style: '好位差し', strategy: 'positionChaser', color: '#c4875a', emoji: '🐎', best: '中距離', plan: '好位を保ち、直線で差し切る' },
  { name: 'サクラマクリ', nick: '勝負どころのまくり屋', style: 'まくり', strategy: 'move', color: '#bd6e88', emoji: '🐎', best: '長距離', plan: '勝負どころで一気に順位を上げる' },
  { name: 'ナガレボシ', nick: '流れに乗る追走型', style: '追走型', strategy: 'stalker', color: '#5d8e9b', emoji: '🐎', best: '長距離', plan: '前の馬についていき、終盤に伸びる' }
];

const raceDistances = [1200, 2400, 3000];
const venueLapMeters = 1800;
const raceSpeedMultiplier = 0.5;
const trackBorder = 8;
const outerCourseInsetX = 18;
const outerCourseInsetY = 6;
const courseLaneStepY = 10;
const formatRaceDistance = meters => `${meters.toLocaleString('ja-JP')}m`;
const distanceNames = { 1200: '短距離', 2400: '中距離', 3000: '長距離' };
let selectedDistance = '短距離';
let selectedRaceMeters = 1200;
let selectedHorse = null;
let horses = [];
let racing = false;
let celebrating = false;
let startSequenceTimeout = null;
let startOffset = Math.PI;
let goalOffset = Math.PI;
let lastRanking = [];
let lastPassAt = 0;
let orderChanges = 0;
let leadChanges = 0;
let lanePositions = [];
let leaderFinished = false;
let firstFinisher = null;

const horseCards = document.getElementById('horseCards');
const raceButton = document.getElementById('raceButton');
const racePanel = document.getElementById('racePanel');
const track = document.getElementById('track');
const resultPanel = document.getElementById('resultPanel');
const selectedDistanceElement = document.getElementById('selectedDistance');

function pickRaceHorses() {
  return [...horsePool].sort(() => Math.random() - 0.5).slice(0, 6);
}

function renderHorseCards() {
  horseCards.innerHTML = horses.map((horse, index) => `
    <article class="horse-card ${selectedHorse === index ? 'selected' : ''}" data-horse="${index}">
      <span class="horse-number">${String(index + 1).padStart(2, '0')}</span>
      <span class="horse-avatar" style="background:${horse.color}">${horse.emoji}</span>
      <h3>${horse.name}</h3><span class="nickname">${horse.nick}</span>
      <div class="horse-info"><div><strong>脚質</strong>${horse.style}</div><div><strong>得意</strong>${horse.best}</div><div><strong>作戦</strong>${horse.plan}</div></div>
    </article>`).join('');
  document.querySelectorAll('.horse-card').forEach(card => card.addEventListener('click', () => {
    selectedHorse = Number(card.dataset.horse); renderHorseCards(); raceButton.disabled = false;
  }));
}

function getCourseStrength(horse) {
  const distanceBonus = horse.best === selectedDistance ? 1.11 : 0.97;
  const styleBonus = selectedDistance === '短距離' && ['front', 'bigFront'].includes(horse.strategy) ? 1.02
    : selectedDistance === '長距離' && ['closer', 'move', 'stalker'].includes(horse.strategy) ? 1.03 : 1;
  // 同じ脚質でも、当日の調子と能力には毎回ばらつきがある。
  return distanceBonus * styleBonus * (0.88 + Math.random() * 0.24);
}

function buildTrack() {
  track.innerHTML = `<div class="race-marker start-marker">START</div><div class="race-marker goal-marker">GOAL</div>
    <div class="start-effect" aria-hidden="true"><span class="ready-label">READY</span><strong class="go-label">GO!</strong></div>
    ${Array.from({ length: horses.length }, (_, index) => `<div class="lane" style="inset:${outerCourseInsetY + index * courseLaneStepY}px ${outerCourseInsetX + index * 10}px"></div>`).join('')}
    ${horses.map((horse, index) => `<div class="runner" id="runner-${index}">
      <span class="runner-emoji" style="background:${horse.color}">${horse.emoji}</span><span class="runner-name">${horse.name}</span></div>`).join('')}`;
  track.appendChild(resultPanel); resultPanel.classList.add('hidden');
}

function getCoursePoint(angle, lane) {
  const courseWidth = Math.max(0, track.clientWidth - trackBorder * 2);
  const courseHeight = Math.max(0, track.clientHeight - trackBorder * 2);
  const insetX = outerCourseInsetX + lane * 10;
  const insetY = outerCourseInsetY + lane * courseLaneStepY;
  return {
    x: ((trackBorder + courseWidth / 2 + Math.cos(angle) * Math.max(20, courseWidth / 2 - insetX)) / track.clientWidth) * 100,
    y: ((trackBorder + courseHeight / 2 + Math.sin(angle) * Math.max(20, courseHeight / 2 - insetY)) / track.clientHeight) * 100
  };
}

function placeMarkers() {
  const startMarker = track.querySelector('.start-marker');
  const goalMarker = track.querySelector('.goal-marker');
  const startPoint = getCoursePoint(startOffset, 3.5);
  const goalPoint = getCoursePoint(goalOffset, 3.5);
  startMarker.style.left = `${startPoint.x}%`;
  startMarker.style.top = `${startPoint.y}%`;
  goalMarker.style.left = `${goalPoint.x}%`;
  goalMarker.style.top = `${goalPoint.y}%`;
  startMarker.style.transform = goalMarker.style.transform = 'translate(-50%, -50%)';
}

function getInitialLanePosition(horse) {
  return {
    bigFront: 6.5,
    front: 7,
    pace: 6,
    versatile: 4.5,
    positionChaser: 5,
    chaser: 4,
    stalker: 3,
    move: 2.5,
    closer: 1.5
  }[horse.strategy] ?? 4;
}

function updateLanePositions(progress, ratio) {
  horses.forEach((horse, index) => {
    const target = horse.strategy === 'closer'
      ? (ratio > 0.62 ? 5.5 : 1.5)
      : horse.strategy === 'move'
        ? (ratio > 0.48 ? 5 : 2.5)
        : horse.strategy === 'positionChaser'
          ? (ratio > 0.65 ? 6 : 5)
          : getInitialLanePosition(horse);
    const moveAmount = (target - lanePositions[index]) * 0.035;
    const randomMove = Math.random() < 0.012 ? (Math.random() - 0.35) * 0.8 : 0;
    lanePositions[index] = Math.max(0.5, Math.min(7, lanePositions[index] + moveAmount + randomMove));
  });
}

function placeRunners(progress) {
  const courseWidth = Math.max(0, track.clientWidth - trackBorder * 2);
  const courseHeight = Math.max(0, track.clientHeight - trackBorder * 2);
  horses.forEach((horse, index) => {
    const angle = startOffset + progress[index] * Math.PI * 2; const runner = document.getElementById(`runner-${index}`);
    if (!runner) return;
    const lane = lanePositions[index] ?? getInitialLanePosition(horse);
    const insetX = outerCourseInsetX + lane * 10;
    const insetY = outerCourseInsetY + lane * courseLaneStepY;
    const x = trackBorder + courseWidth / 2 + Math.cos(angle) * Math.max(20, courseWidth / 2 - insetX);
    const y = trackBorder + courseHeight / 2 + Math.sin(angle) * Math.max(20, courseHeight / 2 - insetY);
    const safeX = Math.max(runner.offsetWidth / 2 + trackBorder, Math.min(courseWidth + trackBorder - runner.offsetWidth / 2, x));
    const safeY = Math.max(runner.offsetHeight / 2 + trackBorder, Math.min(courseHeight + trackBorder - runner.offsetHeight / 2, y));
    runner.style.left = `${safeX}px`; runner.style.top = `${safeY}px`;
    runner.style.transform = 'translate(-50%, -50%)';
    runner.querySelector('.runner-emoji').style.transform = Math.sin(angle) < 0 ? 'scaleX(-1)' : 'scaleX(1)';
  });
}

function rankingOf(progress) {
  return horses.map((horse, index) => ({ horse, index, progress: progress[index] })).sort((a, b) => b.progress - a.progress);
}

function updateCommentary(progress, ratio, message) {
  const ranking = rankingOf(progress);
  const order = ranking.map(entry => entry.index).join(','); const previous = lastRanking.join(',');
  if (lastRanking.length && order !== previous) {
    orderChanges += 1;
    if (ranking[0].index !== lastRanking[0]) leadChanges += 1;
  }
  if (leaderFinished) {
    const remaining = progress.filter(value => value < selectedRaceMeters / venueLapMeters).length;
    message.textContent = `1着 ${firstFinisher.name} がゴールイン！残り${remaining}頭がゴールを目指しています！`;
    lastRanking = ranking.map(entry => entry.index);
    return;
  }
  if (lastRanking.length && order !== previous && performance.now() - lastPassAt > 700) {
    message.textContent = `順位交代！ ${ranking[0].horse.name} が前の馬をかわした！`; lastPassAt = performance.now();
  } else if (ratio < 0.18) message.textContent = 'ゲートが開いた！各馬いっせいにスタート！';
  else if (ratio < 0.42) message.textContent = `${ranking[0].horse.name} が先頭。後続もまだ射程圏内！`;
  else if (ratio < 0.78) message.textContent = `${ranking[1].horse.name} がじわじわ接近！流れが変わるか！`;
  else message.textContent = `最後の直線！ ${ranking[0].horse.name} が先頭で粘っている！`;
  lastRanking = ranking.map(entry => entry.index);
}

function paceFor(horse, ratio, time, strength, index, traits) {
  const styleMultiplier = {
    front: ratio < 0.36 ? 1.15 : 1.02,
    bigFront: ratio < 0.45 ? 1.23 : ratio > 0.76 ? 0.91 : 1.01,
    pace: ratio > 0.76 ? 1.16 : 1.03,
    versatile: ratio > 0.68 ? 1.17 : 1.02,
    positionChaser: ratio > 0.62 ? 1.16 : 1.02,
    chaser: ratio < 0.3 ? 0.95 : ratio > 0.6 ? 1.12 : 1.04,
    stalker: ratio < 0.38 ? 0.97 : ratio > 0.68 ? 1.14 : 1.05,
    move: ratio < 0.45 ? 0.92 : ratio > 0.58 ? 1.2 : 1.04,
    closer: ratio < 0.48 ? 0.82 : ratio > 0.66 ? 1.28 : 0.98
  }[horse.strategy];
  const rhythm = Math.sin(time / (460 + index * 70) + index * 1.8) * 0.035;
  const surge = ratio > 0.55 && Math.sin(time / 930 + index * 2.7) > 0.88 ? traits.surge : 0;
  const form = traits.form + (['closer', 'move', 'positionChaser'].includes(horse.strategy) && ratio > 0.58 ? traits.kick : 0);
  return Math.max(0.72, (strength + form) * styleMultiplier + rhythm + surge);
}

function getStartingProgress(horse) {
  return {
    bigFront: 0.008,
    front: 0.006,
    pace: 0.004,
    versatile: 0.003,
    positionChaser: 0.002,
    stalker: 0.001,
    chaser: 0,
    move: 0,
    closer: 0
  }[horse.strategy] ?? 0;
}

function runRace() {
  if (racing) return;
  celebrating = false; racing = true; lastRanking = []; lastPassAt = 0; orderChanges = 0; leadChanges = 0; leaderFinished = false; firstFinisher = null;
  selectedRaceMeters = raceDistances[Math.floor(Math.random() * raceDistances.length)]; selectedDistance = distanceNames[selectedRaceMeters];
  selectedDistanceElement.textContent = `今回のレース距離：${formatRaceDistance(selectedRaceMeters)}`; startOffset = Math.random() * Math.PI * 2;
  const targetLaps = selectedRaceMeters / venueLapMeters; goalOffset = startOffset + targetLaps * Math.PI * 2;
  document.getElementById('setupPanel').classList.add('hidden'); racePanel.classList.remove('hidden'); resultPanel.classList.add('hidden');
  document.getElementById('raceTitle').textContent = `今回のレース距離：${formatRaceDistance(selectedRaceMeters)}`;
  buildTrack(); placeMarkers();
  const strengths = horses.map(getCourseStrength);
  const raceTraits = horses.map(() => ({
    form: -0.035 + Math.random() * 0.07,
    kick: -0.02 + Math.random() * 0.08,
    surge: 0.04 + Math.random() * 0.13
  }));
  // スタート時点でも脚質らしい隊列にする（逃げ→先行→差し→追込）。
  const progress = horses.map(getStartingProgress); const totalTime = 12000 * targetLaps;
  lanePositions = horses.map(getInitialLanePosition);
  const message = document.getElementById('raceMessage'); raceButton.disabled = true; message.textContent = '出走準備中…'; track.classList.add('starting'); placeRunners(progress);
  startSequenceTimeout = window.setTimeout(() => {
    startSequenceTimeout = null; track.classList.remove('starting'); track.classList.add('started');
    const startTime = performance.now(); let previous = startTime;
    const tick = now => {
      const elapsed = now - startTime; const delta = Math.min(40, now - previous); previous = now; const ratio = Math.min(1, elapsed / totalTime);
      horses.forEach((horse, index) => {
        progress[index] += paceFor(horse, ratio, elapsed, strengths[index], index, raceTraits[index])
          * raceSpeedMultiplier * delta / totalTime * targetLaps;
      });
      updateLanePositions(progress, ratio);
      placeRunners(progress); updateCommentary(progress, ratio, message);
      if (!leaderFinished && Math.max(...progress) >= targetLaps) {
        leaderFinished = true;
        firstFinisher = horses[progress.indexOf(Math.max(...progress))];
        message.textContent = `1着 ${firstFinisher.name} がゴールイン！後続も続々とゴールを目指します！`;
      }
      // 先頭がゴールしても走行を続け、最後の馬がゴールしてから結果を表示する。
      if (Math.min(...progress) < targetLaps) requestAnimationFrame(tick); else finishRace(progress);
    };
    requestAnimationFrame(tick);
  }, 2200);
}

function finishRace(finishProgress) {
  racing = false; const ranking = rankingOf(finishProgress); const winner = ranking[0].index;
  const winnerHorse = horses[winner];
  const finishComment = orderChanges === 0
    ? `${winnerHorse.name} が先頭を守り切る見事な逃げ切り！`
    : leadChanges === 0
      ? `${winnerHorse.name} が最後まで先頭を譲らず、そのままゴールイン！`
      : leadChanges >= 3
        ? '何度も順位が入れ替わる大接戦！最後に抜け出したのは ' + winnerHorse.name + '！'
        : `終盤の逆転劇！ ${winnerHorse.name} が最後に差し切りました！`;
  document.getElementById('raceMessage').textContent = finishComment;
  document.getElementById('winnerName').textContent = horses[winner].name;
  document.getElementById('resultText').textContent = finishComment;
  resultPanel.classList.remove('hidden'); celebrating = true; const celebrationStart = performance.now();
  const celebrate = now => { if (!celebrating) return; placeRunners(finishProgress.map(progress => progress + (now - celebrationStart) / 26000)); requestAnimationFrame(celebrate); };
  requestAnimationFrame(celebrate);
}

raceButton.addEventListener('click', runRace);
document.getElementById('againButton').addEventListener('click', () => {
  celebrating = false; if (startSequenceTimeout !== null) { window.clearTimeout(startSequenceTimeout); startSequenceTimeout = null; }
  racePanel.classList.add('hidden'); document.getElementById('setupPanel').classList.remove('hidden'); selectedHorse = null; horses = pickRaceHorses(); raceButton.disabled = true;
  selectedDistanceElement.textContent = 'レース距離：ランダム'; renderHorseCards();
});
horses = pickRaceHorses();
renderHorseCards();
