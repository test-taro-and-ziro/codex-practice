const horsePool = [
  { name: 'アカツキ', nick: '先頭を走り続ける逃げ馬', style: '逃げ', strategy: 'front', color: '#d28b52', emoji: '🐎', best: '短距離' },
  { name: 'ミドリノカゼ', nick: '中盤で脚をためる差し馬', style: '差し', strategy: 'chaser', color: '#91b798', emoji: '🐎', best: '中距離' },
  { name: 'シロクラウン', nick: '白銀の追い込み', style: '追込', strategy: 'closer', color: '#d8d5bd', emoji: '🐎', best: '長距離' },
  { name: 'ブルーフレア', nick: 'ゴール前で抜け出す先行馬', style: '先行', strategy: 'pace', color: '#83a9c3', emoji: '🐎', best: '短距離' },
  { name: 'ハヤテノボル', nick: '序盤から逃げる風雲児', style: '大逃げ', strategy: 'bigFront', color: '#df8a61', emoji: '🐎', best: '短距離' },
  { name: 'ジザイノホシ', nick: '展開自在の万能馬', style: '自在', strategy: 'versatile', color: '#ad91cb', emoji: '🐎', best: '中距離' },
  { name: 'カゲシノビ', nick: '好位から直線で差す馬', style: '好位差し', strategy: 'positionChaser', color: '#e0a273', emoji: '🐎', best: '中距離' },
  { name: 'サクラマクリ', nick: '中盤からまくる勝負師', style: 'まくり', strategy: 'move', color: '#da88a4', emoji: '🐎', best: '長距離' },
  { name: 'ナガレボシ', nick: '終盤に伸びる追走型', style: '追走型', strategy: 'stalker', color: '#75b6c4', emoji: '🐎', best: '長距離' }
];

const raceDistances = [1000, 1200, 1400, 1800, 2000, 2200, 2400, 2800, 3200];
const venueLapMeters = 1800;
const raceSpeedMultiplier = 0.5;
const trackBorder = 8;
const outerCourseInsetX = 18;
const outerCourseInsetY = 6;
const courseLaneStepY = 10;
const formatRaceDistance = meters => `${meters.toLocaleString('ja-JP')}m`;
const formatRaceDistanceLabel = meters => `レース<ruby>距離<rt>きょり</rt></ruby>：${formatRaceDistance(meters)}`;
const distanceNames = {
  1000: '短距離',
  1200: '短距離',
  1400: '短距離',
  1800: '中距離',
  2000: '中距離',
  2200: '中距離',
  2400: '長距離',
  2800: '長距離',
  3200: '長距離'
};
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
let finishOrder = [];

const horseCards = document.getElementById('horseCards');
const raceButton = document.getElementById('raceButton');
const racePanel = document.getElementById('racePanel');
const track = document.getElementById('track');
const resultPanel = document.getElementById('resultPanel');
const selectedDistanceElement = document.getElementById('selectedDistance');
const liveRanking = document.getElementById('liveRanking');

function pickRaceHorses() {
  return [...horsePool].sort(() => Math.random() - 0.5).slice(0, 6);
}

function prepareNextRace() {
  selectedRaceMeters = raceDistances[Math.floor(Math.random() * raceDistances.length)];
  selectedDistance = distanceNames[selectedRaceMeters];
  selectedDistanceElement.innerHTML = formatRaceDistanceLabel(selectedRaceMeters);
}

function renderHorseCards() {
  horseCards.innerHTML = horses.map((horse, index) => `
    <article class="horse-card ${selectedHorse === index ? 'selected' : ''}" data-horse="${index}">
      <span class="horse-number">${String(index + 1).padStart(2, '0')}</span>
      <span class="horse-avatar" style="background:${horse.color}">${horse.emoji}</span>
      <h3>${horse.name}</h3><span class="nickname">${horse.nick}</span>
      <div class="horse-info"><div><strong>脚質</strong>${horse.style}</div><div><strong>得意</strong>${horse.best}</div></div>
    </article>`).join('');
  document.querySelectorAll('.horse-card').forEach(card => card.addEventListener('click', () => {
    selectedHorse = Number(card.dataset.horse); renderHorseCards(); raceButton.disabled = false;
  }));
}

function getCourseStrength(horse) {
  const distanceBonus = horse.best === selectedDistance ? 1.06 : 0.99;
  const styleBonus = selectedDistance === '短距離' && ['front', 'bigFront', 'pace'].includes(horse.strategy) ? 1.02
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

function getDistancePaceMultiplier(horse, ratio) {
  if (selectedDistance !== '中距離') return 1;
  if (horse.best === '短距離') return ratio < 0.5 ? 1.05 : ratio > 0.72 ? 0.86 : 0.97;
  if (horse.best === '長距離') return ratio < 0.45 ? 0.91 : ratio > 0.75 ? 1.04 : 0.98;
  return 1.03;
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

function rankingDuringRace(progress) {
  const finished = finishOrder.map(index => ({ horse: horses[index], index, progress: progress[index] }));
  const finishedSet = new Set(finishOrder);
  const running = rankingOf(progress).filter(entry => !finishedSet.has(entry.index));
  return [...finished, ...running];
}

function updateLiveRanking(ranking) {
  liveRanking.innerHTML = ranking.map((entry, index) => `
    <div class="live-rank-item rank-${index + 1} ${index === 0 ? 'leader' : ''}">
      <b>${index + 1}</b><span class="live-rank-icon" style="background:${entry.horse.color}">${entry.horse.emoji}</span><span>${entry.horse.name}</span>${entry.index === selectedHorse ? '<span class="prediction-mark">★</span>' : ''}
    </div>`).join('');
}

function updateCommentary(progress, ratio, message) {
  const ranking = rankingDuringRace(progress);
  updateLiveRanking(ranking);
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
    pace: ratio > 0.76 ? 1.20 : 1.03,
    versatile: ratio > 0.68 ? 1.17 : 1.02,
    positionChaser: ratio > 0.62 ? 1.16 : 1.02,
    chaser: ratio < 0.3 ? 0.98 : ratio > 0.6 ? 1.15 : 1.08,
    stalker: ratio < 0.38 ? 0.97 : ratio > 0.68 ? 1.14 : 1.05,
    move: ratio < 0.45 ? 0.92 : ratio > 0.58 ? 1.2 : 1.04,
    closer: ratio < 0.48 ? 0.82 : ratio > 0.66 ? 1.34 : 0.98
  }[horse.strategy];
  const rhythm = Math.sin(time / (460 + index * 70) + index * 1.8) * 0.035;
  const surge = ratio > 0.55 && Math.sin(time / 930 + index * 2.7) > 0.88 ? traits.surge : 0;
  const form = traits.form + (['closer', 'move', 'positionChaser'].includes(horse.strategy) && ratio > 0.58 ? traits.kick : 0);
  return Math.max(0.72, (strength + form) * styleMultiplier * getDistancePaceMultiplier(horse, ratio) + rhythm + surge);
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
  celebrating = false; racing = true; lastRanking = []; lastPassAt = 0; orderChanges = 0; leadChanges = 0; leaderFinished = false; firstFinisher = null; finishOrder = [];
  startOffset = Math.random() * Math.PI * 2;
  const targetLaps = selectedRaceMeters / venueLapMeters; goalOffset = startOffset + targetLaps * Math.PI * 2;
  document.getElementById('setupPanel').classList.add('hidden'); racePanel.classList.remove('hidden'); resultPanel.classList.add('hidden');
  document.getElementById('raceTitle').innerHTML = formatRaceDistanceLabel(selectedRaceMeters);
  buildTrack(); placeMarkers();
  const strengths = horses.map(getCourseStrength);
  const raceTraits = horses.map(() => ({
    form: -0.035 + Math.random() * 0.07,
    kick: -0.02 + Math.random() * 0.08,
    surge: 0.04 + Math.random() * 0.13
  }));
  // スタート時点でも脚質らしい隊列にする（逃げ→先行→差し→追込）。
  const progress = horses.map(getStartingProgress); const totalTime = 12000 * targetLaps / raceSpeedMultiplier;
  lanePositions = horses.map(getInitialLanePosition);
  updateLiveRanking(rankingOf(progress));
  const message = document.getElementById('raceMessage'); raceButton.disabled = true; message.textContent = '出走準備中…'; track.classList.add('starting'); placeRunners(progress);
  startSequenceTimeout = window.setTimeout(() => {
    startSequenceTimeout = null; track.classList.remove('starting'); track.classList.add('started');
    const startTime = performance.now(); let previous = startTime;
    const tick = now => {
      const elapsed = now - startTime; const delta = Math.min(40, now - previous); previous = now; const ratio = Math.min(1, elapsed / totalTime);
      horses.forEach((horse, index) => {
        progress[index] += paceFor(horse, ratio, elapsed, strengths[index], index, raceTraits[index])
          * delta / totalTime * targetLaps;
      });
      const newlyFinished = horses.map((horse, index) => index)
        .filter(index => progress[index] >= targetLaps && !finishOrder.includes(index))
        .sort((a, b) => progress[b] - progress[a]);
      finishOrder.push(...newlyFinished);
      if (!leaderFinished && finishOrder.length) {
        leaderFinished = true;
        firstFinisher = horses[finishOrder[0]];
        message.textContent = `1着 ${firstFinisher.name} がゴールイン！後続も続々とゴールを目指します！`;
      }
      updateLanePositions(progress, ratio);
      placeRunners(progress); updateCommentary(progress, ratio, message);
      // 先頭がゴールしても走行を続け、最後の馬がゴールしてから結果を表示する。
      if (Math.min(...progress) < targetLaps) requestAnimationFrame(tick); else finishRace(progress);
    };
    requestAnimationFrame(tick);
  }, 2200);
}

function finishRace(finishProgress) {
  racing = false;
  const ranking = finishOrder.map(index => ({ horse: horses[index], index, progress: finishProgress[index] }));
  const winner = ranking[0].index;
  const winnerHorse = horses[winner];
  const finishComment = orderChanges === 0
    ? `${winnerHorse.name} が先頭を守り切る見事な逃げ切り！`
    : leadChanges === 0
      ? `${winnerHorse.name} が最後まで先頭を譲らず、そのままゴールイン！`
      : leadChanges >= 3
        ? '何度も順位が入れ替わる大接戦！最後に抜け出したのは ' + winnerHorse.name + '！'
        : `終盤の逆転劇！ ${winnerHorse.name} が最後に差し切りました！`;
  document.getElementById('raceMessage').textContent = finishComment;
  const winnerNameElement = document.getElementById('winnerName');
  const hitMark = document.getElementById('hitMark');
  winnerNameElement.textContent = horses[winner].name;
  hitMark.classList.toggle('hidden', winner !== selectedHorse);
  winnerNameElement.appendChild(hitMark);
  document.getElementById('resultText').textContent = finishComment;
  updateLiveRanking(ranking);
  resultPanel.classList.remove('hidden'); celebrating = true; const celebrationStart = performance.now();
  const celebrate = now => { if (!celebrating) return; placeRunners(finishProgress.map(progress => progress + (now - celebrationStart) / 26000)); requestAnimationFrame(celebrate); };
  requestAnimationFrame(celebrate);
}

raceButton.addEventListener('click', runRace);
document.getElementById('againButton').addEventListener('click', () => {
  celebrating = false; if (startSequenceTimeout !== null) { window.clearTimeout(startSequenceTimeout); startSequenceTimeout = null; }
  racePanel.classList.add('hidden'); document.getElementById('setupPanel').classList.remove('hidden'); selectedHorse = null; horses = pickRaceHorses(); raceButton.disabled = true;
  prepareNextRace(); renderHorseCards();
});
horses = pickRaceHorses();
prepareNextRace();
renderHorseCards();
