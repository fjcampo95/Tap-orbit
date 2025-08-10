
/*
  Tap Orbit - Enhanced PWA
  - audio via WebAudio (no external files)
  - particles on collect and on hit
  - multiplier combo for collecting stars in quick succession
  - settings: sound/vibration
  - tutorial and menu
*/

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const particleLayer = document.getElementById('particleLayer');

let w = Math.min(window.innerWidth - 24, 720);
canvas.width = w;
canvas.height = w;

window.addEventListener('resize', ()=> {
  let newSize = Math.min(window.innerWidth - 24, 720);
  canvas.width = newSize;
  canvas.height = newSize;
  w = newSize;
});

const center = ()=>({x: canvas.width/2, y: canvas.height/2});
let running = false;
let angle = 0;
let radius = canvas.width * 0.26;
let dir = 1;
let speed = 0.018;
let score = 0;
let best = parseInt(localStorage.getItem('tap_orbit_best')||'0',10);
document.getElementById('bestScore').innerText = best;

let obstacles = [];
let stars = [];
let spawnTimer = 0;
const maxObstacles = 5;

// multiplier combo
let mult = 1;
let lastCollectTime = 0;

// settings
let soundOn = true;
let vibOn = true;

const soundToggle = document.getElementById('soundToggle');
const vibToggle = document.getElementById('vibToggle');
const showTutorial = document.getElementById('showTutorial');

soundToggle && soundToggle.addEventListener('change', (e)=> soundOn = e.target.checked);
vibToggle && vibToggle.addEventListener('change', (e)=> vibOn = e.target.checked);

if(localStorage.getItem('tap_orbit_sound') !== null){
  soundOn = localStorage.getItem('tap_orbit_sound') === '1';
  soundToggle.checked = soundOn;
}
if(localStorage.getItem('tap_orbit_vib') !== null){
  vibOn = localStorage.getItem('tap_orbit_vib') === '1';
  vibToggle.checked = vibOn;
}

document.getElementById('closeMenu').addEventListener('click', ()=> {
  document.getElementById('menu').style.display = 'none';
  localStorage.setItem('tap_orbit_sound', soundOn ? '1' : '0');
  localStorage.setItem('tap_orbit_vib', vibOn ? '1' : '0');
});

document.getElementById('menuBtn').addEventListener('click', ()=> {
  document.getElementById('menu').style.display = 'flex';
});

document.getElementById('playBtn').addEventListener('click', ()=>{ startGame(); });

document.getElementById('gotIt').addEventListener('click', ()=> {
  document.getElementById('tutorial').style.display = 'none';
  startGame();
});

if(showTutorial && showTutorial.checked){
  document.getElementById('tutorial').style.display = 'flex';
} else {
  // optionally show tutorial first time
  if(!localStorage.getItem('tap_orbit_seen_tutorial')){
    document.getElementById('tutorial').style.display = 'flex';
    localStorage.setItem('tap_orbit_seen_tutorial','1');
  }
}

// audio setup
let audioCtx = null;
function ensureAudio(){
  if(audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}
function beep(freq, duration=0.06, type='sine', gain=0.12){
  if(!soundOn) return;
  ensureAudio();
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.value = gain;
  o.connect(g); g.connect(audioCtx.destination);
  o.start();
  o.stop(audioCtx.currentTime + duration);
}
function clickSound(){ beep(880, 0.04, 'square', 0.08); }
function collectSound(){ beep(1320, 0.08, 'sine', 0.18); }
function hitSound(){ beep(220, 0.15, 'sawtooth', 0.22); }

// particles
function spawnParticles(x,y, color='#ffcc00', n=12){
  for(let i=0;i<n;i++){
    const el = document.createElement('div');
    el.className = 'p';
    el.style.left = (x - 6) + 'px';
    el.style.top = (y - 6) + 'px';
    el.style.background = color;
    particleLayer.appendChild(el);
    const vx = (Math.random()-0.5) * 6;
    const vy = (Math.random()-0.9) * 6;
    const life = 500 + Math.random()*700;
    el.animate([
      { transform: `translate(0px,0px) scale(1)`, opacity:1 },
      { transform: `translate(${vx*20}px,${vy*20}px) scale(0.3)`, opacity:0 }
    ], {duration: life, easing:'cubic-bezier(.2,.7,.2,1)'});
    setTimeout(()=> el.remove(), life+40);
  }
}

// game control and logic
function resetGame(){
  angle = 0;
  radius = canvas.width * 0.26;
  dir = 1;
  speed = 0.018;
  score = 0;
  mult = 1;
  obstacles = [];
  stars = [];
  spawnTimer = 0;
  running = true;
  document.getElementById('score').innerText = 0;
  document.getElementById('mult').innerText = 'x1';
  document.getElementById('gameOver').style.display = 'none';
}

function startGame(){
  resetGame();
  loop();
  if(soundOn) clickSound();
}

function spawn(){
  spawnTimer += 1;
  if(spawnTimer % Math.max(40, Math.floor(120 - speed*2000)) === 0){
    obstacles.push({
      r: 12 + Math.random()*22,
      orbit: Math.random()*Math.PI*2,
      distance: radius + 42 + Math.random()* (canvas.width*0.38),
      speed: 0.006 + Math.random()*0.02,
      hue: Math.floor(10 + Math.random()*30)
    });
  }
  if(spawnTimer % 140 === 0){
    stars.push({
      orbit: Math.random()*Math.PI*2,
      distance: radius + 36 + Math.random()*(canvas.width*0.45),
      collected:false
    });
  }
  if(obstacles.length > maxObstacles) obstacles.shift();
}

function update(){
  if(!running) return;
  angle += dir * speed;
  // gentle radius oscillation to feel alive
  radius += Math.sin(spawnTimer * 0.02) * 0.02;
  speed *= 1.0007; // gradual speed-up
  obstacles.forEach(o=>{
    o.orbit -= o.speed + Math.sin(spawnTimer*0.01)*0.001;
  });
  stars.forEach(s=>{
    s.orbit -= 0.006;
  });
  // collision check
  const p = playerPos();
  for(let o of obstacles){
    const ox = center().x + Math.cos(o.orbit) * o.distance;
    const oy = center().y + Math.sin(o.orbit) * o.distance;
    const dist = Math.hypot(ox - p.x, oy - p.y);
    if(dist < o.r + 9){
      // hit
      gameOver();
      return;
    }
  }
  let collectedNow = 0;
  const now = Date.now();
  for(let s of stars){
    if(s.collected) continue;
    const sx = center().x + Math.cos(s.orbit) * s.distance;
    const sy = center().y + Math.sin(s.orbit) * s.distance;
    const dist = Math.hypot(sx - p.x, sy - p.y);
    if(dist < 14){
      s.collected = true;
      collectedNow++;
      score += 10 * mult;
      collectSound();
      spawnParticles(sx, sy, '#ffcc00', 14);
      lastCollectTime = now;
      // increase multiplier if collecting quickly
      if(now - lastCollectTime < 800){
        mult = Math.min(8, mult + 1);
      } else {
        mult = Math.max(1, mult);
      }
      document.getElementById('score').innerText = Math.floor(score);
      document.getElementById('mult').innerText = 'x' + mult;
    }
  }

  // decay multiplier slowly
  if(now - lastCollectTime > 1800){
    mult = Math.max(1, mult - 0.005);
    document.getElementById('mult').innerText = 'x' + Math.floor(mult);
  }

  score += 0.05; // passive score
  document.getElementById('score').innerText = Math.floor(score);
  spawn();
}

function playerPos(){
  const c = center();
  const x = c.x + Math.cos(angle) * radius;
  const y = c.y + Math.sin(angle) * radius;
  return {x,y};
}

function draw(){
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const c = center();
  // background glow
  const g = ctx.createRadialGradient(c.x, c.y, 10, c.x, c.y, radius*1.6);
  g.addColorStop(0, 'rgba(0,123,255,0.06)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0,0,canvas.width,canvas.height);

  // core
  ctx.beginPath();
  ctx.fillStyle = '#041827';
  ctx.arc(c.x, c.y, 36, 0, Math.PI*2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#06304a';
  ctx.stroke();

  // orbit ring
  ctx.beginPath();
  ctx.strokeStyle = '#083a6b';
  ctx.lineWidth = 2;
  ctx.arc(c.x, c.y, radius, 0, Math.PI*2);
  ctx.stroke();

  // obstacles
  obstacles.forEach(o=>{
    const ox = c.x + Math.cos(o.orbit) * o.distance;
    const oy = c.y + Math.sin(o.orbit) * o.distance;
    ctx.beginPath();
    ctx.fillStyle = 'hsl(' + o.hue + ',80%,56%)';
    ctx.shadowBlur = 8;
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.arc(ox, oy, o.r, 0, Math.PI*2);
    ctx.fill();
    ctx.shadowBlur = 0;
  });

  // stars
  stars.forEach(s=>{
    if(s.collected) return;
    const sx = c.x + Math.cos(s.orbit) * s.distance;
    const sy = c.y + Math.sin(s.orbit) * s.distance;
    ctx.beginPath();
    ctx.fillStyle = '#ffcc00';
    ctx.arc(sx, sy, 6, 0, Math.PI*2);
    ctx.fill();
    // tiny twinkle
    ctx.beginPath();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.arc(sx+3, sy-3, 2, 0, Math.PI*2);
    ctx.fill();
  });

  // player
  const p = playerPos();
  ctx.beginPath();
  ctx.fillStyle = '#00d4ff';
  ctx.arc(p.x, p.y, 9, 0, Math.PI*2);
  ctx.fill();
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(0,212,255,0.2)';
  ctx.lineWidth = 2;
  ctx.arc(p.x, p.y, 14, 0, Math.PI*2);
  ctx.stroke();
}

function loop(){
  update();
  draw();
  requestAnimationFrame(loop);
}

canvas.addEventListener('pointerdown', (e)=>{
  dir *= -1;
  speed += 0.0018; // boost
  if(soundOn) clickSound();
  if(vibOn && navigator.vibrate) navigator.vibrate(18);
});

document.getElementById('retryBtn').addEventListener('click', ()=> { startGame(); });
document.getElementById('shareBtn').addEventListener('click', ()=>{
  const url = location.href;
  if(navigator.share){
    navigator.share({title:'Tap Orbit', text:'Mira este juego!', url});
  } else {
    navigator.clipboard.writeText(url);
    alert('Enlace copiado al portapapeles');
  }
});

function gameOver(){
  running = false;
  const final = Math.floor(score);
  document.getElementById('finalScore').innerText = final;
  document.getElementById('finalMult').innerText = 'x' + Math.floor(mult);
  document.getElementById('gameOver').style.display = 'flex';
  spawnParticles(center().x, center().y, '#d94a4a', 36);
  hitSound();
  if(vibOn && navigator.vibrate) navigator.vibrate([60,20,40]);
  if(final > best){
    best = final;
    localStorage.setItem('tap_orbit_best', String(best));
    document.getElementById('bestScore').innerText = best;
  }
}

// install prompt handling
let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  document.getElementById('installPrompt').style.display = 'block';
});
document.getElementById('installBtn').addEventListener('click', async ()=>{
  if(!deferredPrompt) return;
  deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  deferredPrompt = null;
  document.getElementById('installPrompt').style.display = 'none';
});

// service worker registration
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('sw.js').catch(()=>{console.warn('SW failed')});
}

// analytics placeholder (replace with your analytics ID)
(function(){ /* analytics placeholder - replace with GA/Plausible snippet */ })();
