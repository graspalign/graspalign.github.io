'use strict';
const q = s => document.querySelector(s);
const all = s => Array.from(document.querySelectorAll(s));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const asset = (dir, n) => 'assets/' + dir + '/' + String(n).padStart(2,'0') + '.webp';

// Keep image requests local and bounded. On a slow link, load the requested view first.
function frames(dir, count, start, elem) {
  const cache = new Map();
  let current = start;
  function load(n) {
    if (!cache.has(n)) {
      const img = new Image();
      img.src = asset(dir, n);
      cache.set(n, img);
      img.onload = () => { if (current === n) elem.src = img.src; };
      img.onerror = () => cache.delete(n);
    }
    return cache.get(n);
  }
  async function preload() {
    const ids = Array.from({length:count},(_,i)=>i);
    while (ids.length) {
      ids.sort((a,b)=>Math.abs(a-current)-Math.abs(b-current));
      await Promise.all(ids.splice(0,4).map(n=>load(n).decode().catch(()=>{})));
    }
  }
  const observer = new IntersectionObserver(entries=>{
    if (entries.some(e=>e.isIntersecting)) {
      observer.disconnect();
      if (!navigator.connection?.saveData) preload();
    }
  },{rootMargin:'350px'});
  observer.observe(elem);
  return n => {
    current = n;
    const img = load(n);
    if (img.complete && img.naturalWidth) elem.src = img.src;
  };
}
const turn = q('#turn');
const rotateTo = frames('orbit',41,20,q('#object'));
let frame = 20, drag;
function rotate(n) {
  frame = clamp(Math.round(n),0,40);
  rotateTo(frame);
  turn.setAttribute('aria-valuenow', frame * 2);
  turn.setAttribute('aria-valuetext', frame * 2 + ' degrees');
  q('#reset').textContent = frame * 2 + '°';
}
turn.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button !== 0) return;
  turn.setPointerCapture(e.pointerId);
  drag = {x:e.clientX, frame, id:e.pointerId};
});
turn.addEventListener('pointermove', e => {
  if (drag?.id === e.pointerId) rotate(drag.frame + (e.clientX-drag.x)*48/turn.clientWidth);
});
turn.addEventListener('lostpointercapture',()=>{drag=null;});
turn.addEventListener('keydown', e => {
  const target = {ArrowRight:frame+1,ArrowLeft:frame-1,ArrowUp:frame+1,ArrowDown:frame-1,Home:0,End:40}[e.key];
  if (target !== undefined) {e.preventDefault();rotate(target);}
});
q('#reset').onclick = () => rotate(20);

const movie = q('#movie'), sim = q('#sim');
function play(video, t) {
  const other = video === movie ? sim : movie;
  other.pause();
  if (t !== undefined) video.currentTime = t;
  video.play().catch(() => { video.controls = true; });
}
q('#watch').onclick = () => play(movie,0);
const chapters=all('[data-time]');
chapters.forEach(b=>b.onclick=()=>play(movie,Number(b.dataset.time)));
movie.addEventListener('timeupdate',()=>{
  const active = chapters.filter(b=>Number(b.dataset.time)<=movie.currentTime).pop();
  chapters.forEach(b=>b.classList.toggle('active',b===active));
});
movie.addEventListener('play',()=>sim.pause());
sim.addEventListener('play',()=>movie.pause());

const showDepth = frames('depth',46,20,q('#depth'));
const scale = q('#scale');
function setScale(n) {
  scale.value=n;
  showDepth(n-80);
  const label=(n/100).toFixed(2)+'×';
  q('#scaleText').textContent=label;
  scale.setAttribute('aria-valuetext', label + (n===100?' at the estimated grasp':n<100?' closer to the camera':' farther from the camera'));
}
scale.addEventListener('input',()=>setScale(Number(scale.value)));
all('[data-scale]').forEach(b=>b.onclick=()=>setScale(Number(b.dataset.scale)));
q('#anchor').onclick=e=>{e.preventDefault();setScale(100);};

function group(id, select) {
  const buttons=all('#'+id+' button');
  buttons.forEach(b=>b.onclick=()=>{
    buttons.forEach(t=>t.setAttribute('aria-pressed',String(b===t)));
    select(b.dataset.key,b.textContent);
  });
}
const caption = {can:'HO3D · GPMF14 · Frame 360',drill:'HO3D · MDF14 · Frame 755',box:'HO3D · MC4 · Frame 270',bottle:'HOLD · Bottle 2 · Frame 110'};
const selection=q('#selection').textContent;
let scene='can', view='side';
function compare() {
  const path='assets/compare/'+scene+'-';
  for (const [id,tag] of [['input','input'],['agile','agile_'+view],['ours','ours_'+view]]) {
    const img=q('#'+id);
    img.src=path+tag+'.webp';
    img.alt=caption[scene]+' · '+(id==='input'?'input frame':(id==='ours'?'GraspAlign':'AGILE')+(view==='side'?' side view':' camera overlay'));
  }
  q('#scene').textContent=caption[scene];
  q('#selection').textContent=scene==='bottle'?
  'Selected in-the-wild frame with matching estimated camera intrinsics. We compare an AGILE re-run with the first GraspAlign run. This clip has no 3D ground truth.':selection;
}
group('objects', key=>{scene=key;compare();});
group('views', key=>{view=key;compare();});
const restarts={mug1:0,bottle1:0,bottle2:0,kettle1:1,toycar1:3,toycar2:0,rubricube1:74,rubricube2:5};
group('clips',(key,label)=>{
  const base='assets/sim/'+key, count=restarts[key];
  const status=q('#status');
  status.textContent=count+(count===1?' restart':' restarts')+(key==='rubricube1'?' · failed':'');
  status.classList.toggle('issue',count>0);
  sim.setAttribute('aria-label',label+' simulation, '+status.textContent);
  sim.poster=base+'.jpg';
  sim.src=base+'.mp4';
  play(sim);
});
