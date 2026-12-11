const horses = [
  {
    name: 'アカツキ',
    nick: '紅い逃げ馬',
    style: '逃げ',
    color: '#b87143',
    emoji: '♞',
    best: '短距離',
    plan: '序盤から一気に先頭へ'
  },
  {
    name: 'ミドリノカゼ',
    nick: '静かな差し馬',
    style: '差し',
    color: '#749275',
    emoji: '♞',
    best: '中距離',
    plan: '中団で脚をためて直線勝負'
  },
  {
    name: 'スノークラウン',
    nick: '白銀の追込',
    style: '追込',
    color: '#b8b7a1',
    emoji: '♞',
    best: '長距離',
    plan: '最後の直線で末脚を爆発'
  },
  {
    name: 'ブルーフレア',
    nick: '万能の先行馬',
    style: '先行',
    color: '#66879a',
    emoji: '♞',
    best: '中距離',
    plan: '好位をキープして抜け出す'
  }
];

const raceDistances = [1200, 2400, 3000];
const venueLapMeters = 1800;
const formatRaceDistance = meters => `${meters.toLocaleString('ja-JP')}m`;

let selectedDistance = '短距離';
let selectedRaceMeters = 1200;
let selectedHorse = null;
let racing = false;
let celebrating = false;
let startSequenceTimeout = null;
let startOffset = Math.PI;
let goalOffset = Math.PI;

const horseCards = document.getElementById('horseCards');
const raceButton = document.getElementById('raceButton');
const racePanel = document.getElementById('racePanel');
const track = document.getElementById('track');
const resultPanel = document.getElementById('resultPanel');
const selectedDistanceElement = document.getElementById('selectedDistance');

function renderHorseCards() {
  horseCards.innerHTML = horses
    .map(
      (horse, index) => `
        <article class="horse-card ${selectedHorse === index ? 'selected' : ''}" data-horse="${index}">
          <span class="horse-number">${String(index + 1).padStart(2, '0')}</span>
          <span class="horse-avatar" style="background:${horse.color}">${horse.emoji}</span>
          <h3>${horse.name}</h3>
          <span class="nickname">${horse.nick}</span>
          <div class="horse-info">
            <div><strong>脚質：</strong>${horse.style}</div>
            <div><strong>得意：</strong>${horse.best}</div>
            <div><strong>作戦：</strong>${horse.plan}</div>
          </div>
        </article>
      `
    )
    .join('');

  document.querySelectorAll('.horse-card').forEach(card => {
    card.addEventListener('click', () => {
      selectedHorse = Number(card.dataset.horse);
      renderHorseCards();
      raceButton.disabled = false;
    });
  });
}

function getCourseStrength(horse) {
  const distanceBonus = horse.best === selectedDistance ? 1.13 : 0.96;
  const middleDistanceBonus =
    horse.best === '中距離' || selectedDistance === '中距離' ? 1.02 : 1;
  const styleBonus =
    (selectedDistance === '短距離' && horse.style === '逃げ') ||
    (selectedDistance === '長距離' && horse.style === '追込')
      ? 1.12
      : 1;

  return distanceBonus * middleDistanceBonus * styleBonus * (0.84 + Math.random() * 0.32);
}

function buildTrack() {
  const result = document.getElementById('resultPanel');

  track.innerHTML = `
    <div class="race-marker start-marker">START</div>
    <div class="race-marker goal-marker">GOAL</div>
    <div class="start-effect" aria-hidden="true">
      <span class="ready-label">READY</span>
      <strong class="go-label">GO!</strong>
    </div>
    ${horses
      .map(
        (horse, index) => `
          <div class="lane" style="inset:${22 + index * 14}px ${18 + index * 10}px">
            <div class="runner" id="runner-${index}">
              <span class="runner-emoji" style="background:${horse.color}">${horse.emoji}</span>
              <span class="runner-name">${horse.name}</span>
            </div>
          </div>
        `
      )
      .join('')}
  `;

  track.appendChild(result);
  result.classList.add('hidden');
}

function placeMarkers() {
  const startX = 50 + Math.cos(startOffset) * 41;
  const startY = 50 + Math.sin(startOffset) * 41;
  const goalX = 50 + Math.cos(goalOffset) * 41;
  const goalY = 50 + Math.sin(goalOffset) * 41;
  const startMarker = track.querySelector('.start-marker');
  const goalMarker = track.querySelector('.goal-marker');

  startMarker.style.left = `${startX}%`;
  startMarker.style.top = `${startY}%`;
  startMarker.style.transform = 'translate(-50%, -50%)';
  goalMarker.style.left = `${goalX}%`;
  goalMarker.style.top = `${goalY}%`;
  goalMarker.style.transform = 'translate(-50%, -50%)';
}

function placeRunners(progress) {
  const lanes = track.querySelectorAll('.lane');

  horses.forEach((horse, index) => {
    const lane = lanes[index];
    const angle = startOffset + progress[index] * Math.PI * 2;
    const x = 50 + Math.cos(angle) * 50;
    const y = 50 + Math.sin(angle) * 50;
    const runner = document.getElementById(`runner-${index}`);
    const horseImage = runner.querySelector('.runner-emoji');

    runner.style.left = `${x}%`;
    runner.style.top = `${y}%`;
    runner.style.transform = 'translate(-50%, -50%)';

    // 楕円の上側では右向き、下側では左向きにする。
    horseImage.style.transform = Math.sin(angle) < 0 ? 'scaleX(-1)' : 'scaleX(1)';
  });
}

function updateCommentary(progress, ratio, message) {
  const ranking = horses
    .map((horse, index) => ({ horse, index, progress: progress[index] }))
    .sort((a, b) => b.progress - a.progress);
  const leader = ranking[0].horse;
  const chaser = ranking[1].horse;
  const gap = ranking[0].progress - ranking[1].progress;

  if (ratio < 0.18) {
    message.textContent = 'ゲートが開きました！';
  } else if (ratio < 0.3) {
    message.textContent = '各馬、出走しました！';
  } else if (ratio < 0.5) {
    message.textContent = `1位は${leader.name}！`;
  } else if (gap < 0.12) {
    message.textContent = `${chaser.name}が追い上げています！`;
  } else if (ratio < 0.82) {
    message.textContent = `1位は${leader.name}、${chaser.name}も続いています！`;
  } else {
    message.textContent = `最後の直線、${leader.name}が先頭！`;
  }
}

function runRace() {
  if (racing) return;

  celebrating = false;
  racing = true;
  selectedRaceMeters = raceDistances[Math.floor(Math.random() * raceDistances.length)];
  selectedDistance =
    selectedRaceMeters === 1200
      ? '短距離'
      : selectedRaceMeters === 2400
        ? '中距離'
        : '長距離';

  selectedDistanceElement.textContent = `今回のレース距離：${formatRaceDistance(selectedRaceMeters)}`;
  startOffset = Math.random() * Math.PI * 2;

  // 会場1周の長さに対して、今回のレース距離が何周分かを計算する。
  const targetLaps = selectedRaceMeters / venueLapMeters;
  goalOffset = startOffset + targetLaps * Math.PI * 2;

  document.getElementById('setupPanel').classList.add('hidden');
  racePanel.classList.remove('hidden');
  resultPanel.classList.add('hidden');
  document.getElementById('raceTitle').textContent =
    `今回のレース距離：${formatRaceDistance(selectedRaceMeters)}`;

  buildTrack();
  placeMarkers();

  const scores = horses.map(getCourseStrength);
  const progress = [0, 0.002, 0.004, 0.006];
  const totalTime = 14000 * targetLaps;
  const message = document.getElementById('raceMessage');
  const startDelay = 2200;

  // 馬をゲートに並べてから少し待ち、スタート演出の後に走り始める。
  placeRunners(progress);
  raceButton.disabled = true;
  message.textContent = '出走準備中…';
  track.classList.add('starting');

  startSequenceTimeout = window.setTimeout(() => {
    startSequenceTimeout = null;
    track.classList.remove('starting');
    track.classList.add('started');
    message.textContent = 'スタート！';

    const startTime = performance.now();
    const tick = now => {
      const elapsed = now - startTime;
      const ratio = elapsed / totalTime;

      horses.forEach((horse, index) => {
        const wobble = Math.sin(elapsed / 400 + index) * 0.0015;
        progress[index] = ratio * scores[index] * targetLaps + wobble * ratio;
      });

      placeRunners(progress);

      if (Math.max(...progress) < targetLaps) {
        updateCommentary(progress, ratio, message);
        requestAnimationFrame(tick);
      } else {
        finishRace(scores, progress);
      }
    };

    requestAnimationFrame(tick);
  }, startDelay);
}

function finishRace(scores, finishProgress) {
  racing = false;
  const winner = scores.indexOf(Math.max(...scores));

  document.getElementById('raceMessage').textContent =
    'ゴールイン！ 全馬、そのまま走り抜けています。';
  document.getElementById('winnerName').textContent = horses[winner].name;
  document.getElementById('resultText').textContent =
    selectedHorse === winner
      ? `予想的中！ ${horses[winner].style}の作戦が見事に決まりました。`
      : `予想は ${horses[selectedHorse].name}。勝負を制したのは ${horses[winner].name} でした。`;

  resultPanel.classList.remove('hidden');
  celebrating = true;
  const celebrationStart = performance.now();

  const celebrate = now => {
    if (!celebrating) return;

    const slowProgress = (now - celebrationStart) / 26000;
    placeRunners(finishProgress.map(progress => progress + slowProgress));
    requestAnimationFrame(celebrate);
  };

  requestAnimationFrame(celebrate);
}

raceButton.addEventListener('click', runRace);

document.getElementById('againButton').addEventListener('click', () => {
  celebrating = false;
  if (startSequenceTimeout !== null) {
    window.clearTimeout(startSequenceTimeout);
    startSequenceTimeout = null;
  }
  racePanel.classList.add('hidden');
  document.getElementById('setupPanel').classList.remove('hidden');
  selectedHorse = null;
  raceButton.disabled = true;
  selectedDistanceElement.textContent = 'レース距離：ランダム';
  renderHorseCards();
});

renderHorseCards();
