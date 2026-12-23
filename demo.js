'use strict';
(() => {
  const player = document.querySelector('#demo-player');
  const video = player.querySelector('#paired');
  const canvas = player.querySelector('#geometry');
  const ctx = canvas.getContext('2d', {alpha:true});
  const toggle = player.querySelector('#demo-toggle');
  const speed = player.querySelector('#demo-rate');
  const full = player.querySelector('#demo-full');
  const slider = player.querySelector('#seek');
  const current = player.querySelector('#elapsed');
  const duration = player.querySelector('#total');
  const tabs = Array.from(document.querySelectorAll('[data-demo]'));
  const longer = Array.from(document.querySelectorAll('#movie, #sim'));
  const nextPoster = new Image();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let wanted = !motion.matches && !navigator.connection?.saveData;
  let visible = false, seeking = false, active = 0, rate = 1;
  let animation = 0, frameHandle, pendingSource = 0;

  // RGB and geometry are the two halves of one encoded frame. Keeping a single
  // video element also makes seeking deterministic on low-power mobile devices.
  video.muted = true;
  function displayTime(t) {
    if (!Number.isFinite(video.duration)) return;
    slider.max = video.duration;
    slider.value = t;
    slider.style.setProperty('--done',(100*t/video.duration)+'%');
    current.textContent = t.toFixed(1);
    duration.textContent = video.duration.toFixed(1);
    slider.setAttribute('aria-valuetext', t.toFixed(1)+' seconds of '+duration.textContent);
  }
  function paint() {
    if (video.readyState < 2 || video.videoWidth !== 2*canvas.width || video.videoHeight !== canvas.height) return;
    ctx.drawImage(video,canvas.width,0,canvas.width,canvas.height,0,0,canvas.width,canvas.height);
    if (!seeking) displayTime(video.currentTime);
  }
  function stopLoop() {
    cancelAnimationFrame(animation);
    if (frameHandle!==undefined) video.cancelVideoFrameCallback(frameHandle);
    frameHandle=undefined;
  }
  function loop() {
    paint();
    if (video.paused || video.ended) return;
    if (video.requestVideoFrameCallback) frameHandle=video.requestVideoFrameCallback(loop);
    else animation=requestAnimationFrame(loop);
  }
  function icon(button,id,text) {
    button.querySelector('use').setAttribute('href','#'+id);
    button.title=text;
    button.setAttribute('aria-label',text);
  }
  function update() {
    const paused=video.paused || video.ended;
    icon(toggle,paused?'play':'pause',paused?'Play demo':'Pause demo');
  }
  function sync() {
    if (!wanted || !visible || document.hidden || seeking || longer.some(v=>!v.paused)) {
      video.pause();
      return;
    }
    const source=pendingSource;
    if (video.paused) video.play().catch(error=>{
      if (source!==pendingSource || error.name==='AbortError') return;
      wanted=false;
      update();
    });
  }
  function requestPlay() {
    wanted=true;
    longer.forEach(v=>v.pause());
    visible=true;
    sync();
  }
  function playPause() {
    if (video.paused) requestPlay();
    else {wanted=false;sync();}
  }
  function choose(n,manual) {
    active=n;
    pendingSource++;
    const tab=tabs[n];
    tabs.forEach(t=>t.setAttribute('aria-pressed',String(t===tab)));
    stopLoop();
    const path='assets/demo/'+tab.dataset.demo;
    player.style.setProperty('--still','url('+path+'.webp)');
    video.poster=path+'.webp';
    video.setAttribute('aria-label',tab.innerText.trim()+' in the original video and reconstructed in 3D');
    ctx.clearRect(0,0,canvas.width,canvas.height);
    video.src=path+'.mp4';
    video.playbackRate=rate;
    slider.value=0;
    slider.style.setProperty('--done','0%');
    current.textContent='0.0';
    if (manual) requestPlay(); else sync();
  }
  video.addEventListener('play',()=>{
    update();
    if (!navigator.connection?.saveData) nextPoster.src = 'assets/demo/'+tabs[(active+1)%tabs.length].dataset.demo+'.webp';
  });
  video.addEventListener('playing',()=>{stopLoop();loop();update();});
  video.addEventListener('pause',()=>{stopLoop();paint();update();});
  video.addEventListener('loadedmetadata',()=>{video.playbackRate=rate; displayTime(video.currentTime);});
  video.addEventListener('loadeddata',paint);
  video.addEventListener('seeked',paint);
  video.addEventListener('ended',()=>{
    if (wanted && visible && !document.hidden) choose((active+1)%tabs.length,false);
  });
  toggle.onclick=playPause;
  player.querySelector('.pair').onclick=playPause;
  tabs.forEach((tab,n)=>tab.addEventListener('click',()=>choose(n,true)));
  slider.addEventListener('pointerdown',e=>{
    seeking=true;
    slider.setPointerCapture(e.pointerId);
    video.pause();
  });
  slider.addEventListener('lostpointercapture',()=>{seeking=false;sync();});
  slider.addEventListener('input',()=>{
    if (!Number.isFinite(video.duration)) return;
    const t=Number(slider.value);
    video.currentTime=Math.min(t,video.duration-1/60);
    displayTime(t);
  });
  slider.addEventListener('keydown',e=>{
    if (!Number.isFinite(video.duration)) return;
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) {
      e.preventDefault();
      wanted=false;
      video.pause();
      const step=['ArrowRight','ArrowUp'].includes(e.key)?1:-1;
      video.currentTime=Math.max(0,Math.min(video.duration-1/60,video.currentTime+step/30));
    }
  });
  speed.onclick=()=>{
    rate = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1;
    video.playbackRate=rate;
    speed.textContent=rate+'×';
    speed.setAttribute('aria-label','Playback speed, '+rate+'×');
  };
  longer.forEach(v=>{
    v.addEventListener('play',()=>video.pause());
    v.addEventListener('pause',()=>sync());
  });
  new IntersectionObserver(([entry])=>{
    visible=entry.intersectionRatio>.15;
    sync();
  },{threshold:[0,.15,.25]}).observe(player);
  document.addEventListener('visibilitychange',sync);
  motion.addEventListener('change',()=>{wanted=!motion.matches;sync();});

  function fullState() {
    const enlarged=document.fullscreenElement===player || player.classList.contains('expanded');
    icon(full,enlarged?'exitfull':'full',enlarged?'Exit full screen':'Enter full screen');
  }
  function expandFallback() {
    const expanded=player.classList.toggle('expanded');
    document.body.style.overflow=expanded?'hidden':'';
    fullState();
  }
  full.onclick=async()=>{
    if (document.fullscreenElement===player) return document.exitFullscreen();
    if (!player.requestFullscreen || player.classList.contains('expanded')) return expandFallback();
    try {await player.requestFullscreen();} catch {expandFallback();}
  };
  document.addEventListener('fullscreenchange',fullState);
  document.addEventListener('keydown',e=>{
    if (e.key==='Escape' && player.classList.contains('expanded')) expandFallback();
  });
})();
