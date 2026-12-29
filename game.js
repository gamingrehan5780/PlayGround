(() => {
  'use strict';
  const canvas=document.getElementById('game'),ctx=canvas.getContext('2d',{alpha:false});
  const radar=document.getElementById('radar'),rctx=radar.getContext('2d'),$=id=>document.getElementById(id);
  const mapRows=['##################','#................#','#......#.........#','#......#..###....#','#..##.....#......#','#..##.....#..##..#','#.........#..##..#','#..###...........#','#......###.......#','#...........#....#','#..##.......#....#','#..##..##........#','#......##....##..#','#................#','#....###.........#','##################'];
  const map=mapRows.map(r=>r.split('').map(c=>c==='#'?1:0)),MW=map[0].length,MH=map.length;
  let W=800,H=450,dpr=1,running=false,paused=false,over=false,locked=false,player,enemies,round,ammo,reserve,shots,hits,kills,remaining,lastTime=0,fireTimer=0,recoil=0,toastTimer=0,hitTimer=0,nextWaveTimer=0,startTime=0,keys=Object.create(null),mobileInput={x:0,y:0,fire:false},audioOn=false,audioCtx=null,wallDepth=[];
  const fov=Math.PI/2.8,spawns=[[13.5,12.5],[14.5,4.5],[9.5,2.5],[5.5,5.5],[13.5,8.5],[3.5,2.5],[10.5,13.5],[7.5,9.5]];
  function resize(){dpr=Math.min(devicePixelRatio||1,1.5);W=Math.max(480,Math.min(1000,Math.floor(innerWidth*dpr*.78)));H=Math.floor(W*innerHeight/innerWidth);canvas.width=W;canvas.height=H;canvas.style.width='100%';canvas.style.height='100%';wallDepth=new Array(W)}
  addEventListener('resize',resize);resize();
  function resetGame(){round=1;kills=0;shots=0;hits=0;startTime=performance.now();startRound()}
  function startRound(){player={x:3.5,y:12.5,angle:-.04,health:100,armor:100,walk:0,bob:0};ammo=30;reserve=90;fireTimer=0;recoil=0;over=false;const count=Math.min(4+round,8);enemies=[];for(let i=0;i<count;i++){const p=spawns[(i+round-1)%spawns.length];enemies.push({x:p[0],y:p[1],hp:100,alive:true,phase:Math.random()*4,attack:1.1+Math.random()*1.8,alert:false,flash:0})}remaining=105;running=true;paused=false;$('round-label').textContent=`ROUND ${String(round).padStart(2,'0')}`;$('timer').textContent='01:45';$('mission-title').textContent='ELIMINATE HOSTILES';$('mission-copy').textContent='Clear the site. Leave no one standing.';$('enemy-count').textContent=enemies.length;$('objective-bar').style.width='0%';$('health-value').textContent='100';$('armor-value').textContent='100';$('health-bar').style.width='100%';$('armor-bar').style.width='100%';$('ammo-now').textContent=ammo;$('ammo-reserve').textContent=reserve;$('end-overlay').classList.add('hidden');$('pause-overlay').classList.add('hidden');showMessage(round===1?'HOSTILES INBOUND':`ROUND ${String(round).padStart(2,'0')} — MOVE IN`)}
  function showMessage(text){const el=$('center-message');el.textContent=text;el.classList.add('visible');setTimeout(()=>el.classList.remove('visible'),1800)}
  function toast(text){const el=$('toast');el.textContent=text;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),1600)}
  function wallAt(x,y){const gx=Math.floor(x),gy=Math.floor(y);return gx<0||gy<0||gx>=MW||gy>=MH||map[gy][gx]===1}
  function collides(x,y,r=.22){return wallAt(x-r,y-r)||wallAt(x+r,y-r)||wallAt(x-r,y+r)||wallAt(x+r,y+r)}
  function normalizeAngle(a){while(a>Math.PI)a-=Math.PI*2;while(a< -Math.PI)a+=Math.PI*2;return a}
  function castRay(angle){const dx=Math.cos(angle),dy=Math.sin(angle);let mx=Math.floor(player.x),my=Math.floor(player.y),sx,sy,sideX,sideY;const ddx=Math.abs(1/(dx||.00001)),ddy=Math.abs(1/(dy||.00001));if(dx<0){sx=-1;sideX=(player.x-mx)*ddx}else{sx=1;sideX=(mx+1-player.x)*ddx}if(dy<0){sy=-1;sideY=(player.y-my)*ddy}else{sy=1;sideY=(my+1-player.y)*ddy}let side=0,steps=0;while(steps++<64){if(sideX<sideY){sideX+=ddx;mx+=sx;side=0}else{sideY+=ddy;my+=sy;side=1}if(mx<0||my<0||mx>=MW||my>=MH||map[my][mx])break}let dist=(side===0?sideX-ddx:sideY-ddy)*Math.cos(angle-player.angle);dist=Math.max(.05,dist);const pos=side===0?player.y+Math.tan(angle)*(mx-player.x+(1-sx)/2):player.x+(my-player.y+(1-sy)/2)/Math.tan(angle||.0001);return{dist,side,tex:Math.abs(pos-Math.floor(pos)),cellX:mx,cellY:my}}
  function drawWorld(dt){const sky=ctx.createLinearGradient(0,0,0,H*.53);sky.addColorStop(0,'#77837c');sky.addColorStop(.55,'#a4a28a');sky.addColorStop(1,'#c2ae83');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H*.52);ctx.fillStyle='rgba(224,196,143,.38)';ctx.beginPath();ctx.moveTo(0,H*.48);ctx.lineTo(W*.09,H*.39);ctx.lineTo(W*.2,H*.45);ctx.lineTo(W*.34,H*.36);ctx.lineTo(W*.49,H*.46);ctx.lineTo(W*.67,H*.38);ctx.lineTo(W*.8,H*.44);ctx.lineTo(W*.94,H*.35);ctx.lineTo(W,H*.43);ctx.lineTo(W,H*.56);ctx.lineTo(0,H*.56);ctx.fill();const horizon=H*.47+Math.sin(player.bob)*2;ctx.fillStyle='#5b5a48';ctx.fillRect(0,horizon,W,H-horizon);for(let row=0;row<42;row++){const p=(row+1)/42,y=horizon+p*p*(H-horizon),shade=Math.max(0,1-p*.52),alt=row%2===0?1:.96;ctx.fillStyle=`rgb(${Math.floor(75*shade*alt)},${Math.floor(72*shade*alt)},${Math.floor(57*shade*alt)})`;ctx.fillRect(0,y,W,Math.max(1,H/42*p*2));if(row%3===0){ctx.strokeStyle=`rgba(214,187,133,${.1*shade})`;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}}
    for(let x=0;x<W;x++){const camera=(x/W-.5)*fov,hit=castRay(player.angle+camera);wallDepth[x]=hit.dist;const height=Math.min(H*1.7,H/(hit.dist*.78)),top=horizon-height/2,cell=(hit.cellX*13+hit.cellY*7)%5,bases=[[141,124,91],[130,117,88],[151,137,103],[115,112,93],[139,126,97]],b=bases[cell];let lum=Math.max(.24,1-hit.dist/17)*(hit.side===1?.76:1);if(hit.tex<.035||hit.tex>.965)lum*=.67;ctx.fillStyle=`rgb(${b[0]*lum|0},${b[1]*lum|0},${b[2]*lum|0})`;ctx.fillRect(x,top,Math.ceil(W/Math.min(W,640))+1,height);if(hit.tex<.018||Math.floor(top/Math.max(16,height*.16))%4===0){ctx.fillStyle='rgba(31,34,28,.16)';ctx.fillRect(x,top+height*.23,2,1)}if(hit.dist<4){ctx.fillStyle=`rgba(244,216,160,${.08/(hit.dist*.3)})`;ctx.fillRect(x,top,1,height)}}
    for(let i=0;i<17;i++){const px=(i*137+performance.now()*.008*(i%3+1))%W,py=H*.31+(i*71%(H*.25));ctx.fillStyle='rgba(255,226,171,.15)';ctx.fillRect(px,py,2,2)}drawEnemies(horizon);drawWeapon(dt)}
  function drawEnemies(horizon){const visible=enemies.filter(e=>e.alive).map(e=>({e,dist:Math.hypot(e.x-player.x,e.y-player.y),angle:normalizeAngle(Math.atan2(e.y-player.y,e.x-player.x)-player.angle)})).sort((a,b)=>b.dist-a.dist);for(const {e,dist,angle} of visible){if(Math.abs(angle)>fov*.66||dist<.2)continue;const cx=(.5+angle/fov)*W,size=Math.min(H*1.2,H/(dist*.83)),ix=Math.max(0,Math.min(W-1,Math.floor(cx)));if(dist>wallDepth[ix]+.18)continue;const foot=horizon+size*.52+Math.sin(e.phase*5)*size*.012,bw=size*.36,bh=size*.74,head=size*.17;ctx.globalAlpha=Math.max(.35,1-dist/19);ctx.fillStyle='rgba(11,13,10,.38)';ctx.beginPath();ctx.ellipse(cx,foot+size*.015,bw*.8,size*.06,0,0,Math.PI*2);ctx.fill();const stride=Math.sin(e.phase*7)*size*.045;ctx.fillStyle='#242a26';ctx.fillRect(cx-bw*.38,foot-bh*.25+stride,bw*.3,bh*.24);ctx.fillRect(cx+bw*.08,foot-bh*.25-stride,bw*.3,bh*.24);ctx.fillStyle='#181c19';ctx.fillRect(cx-bw*.46,foot-bh*.04+stride,bw*.4,bh*.055);ctx.fillRect(cx+bw*.02,foot-bh*.04-stride,bw*.4,bh*.055);const top=foot-bh*.78;ctx.fillStyle=e.flash>0?'#a98455':'#45483b';ctx.beginPath();ctx.moveTo(cx-bw*.38,top+head*.36);ctx.lineTo(cx-bw*.5,foot-bh*.25);ctx.lineTo(cx+bw*.48,foot-bh*.25);ctx.lineTo(cx+bw*.36,top+head*.36);ctx.closePath();ctx.fill();ctx.fillStyle='#252d2a';ctx.fillRect(cx-bw*.3,top+head*.4,bw*.6,bh*.28);ctx.fillStyle='#7b6542';ctx.fillRect(cx-bw*.27,top+head*.44,bw*.13,bh*.19);ctx.fillRect(cx+bw*.12,top+head*.44,bw*.13,bh*.19);ctx.strokeStyle='#555143';ctx.lineWidth=Math.max(3,size*.065);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(cx-bw*.34,top+head*.62);ctx.lineTo(cx+bw*.34,top+head*.86);ctx.stroke();ctx.strokeStyle='#242925';ctx.lineWidth=Math.max(2,size*.032);ctx.beginPath();ctx.moveTo(cx-bw*.25,top+head*.85);ctx.lineTo(cx+bw*.35,top+head*.78);ctx.stroke();ctx.fillStyle='#947d5a';ctx.fillRect(cx-head*.23,top+head*.13,head*.46,head*.34);ctx.fillStyle='#876f50';ctx.beginPath();ctx.ellipse(cx,top,head*.43,head*.48,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#363b34';ctx.beginPath();ctx.ellipse(cx,top-head*.13,head*.53,head*.35,0,Math.PI,Math.PI*2);ctx.fill();ctx.fillRect(cx-head*.53,top-head*.14,head*1.06,head*.12);ctx.fillStyle='#d9c99e';ctx.fillRect(cx-head*.23,top+head*.05,head*.46,Math.max(1,head*.055));if(e.hp<100){ctx.fillStyle='#111';ctx.fillRect(cx-bw*.42,top-head*.72,bw*.84,3);ctx.fillStyle='#d9654f';ctx.fillRect(cx-bw*.42,top-head*.72,bw*.84*e.hp/100,3)}ctx.globalAlpha=1}}
  function drawWeapon(dt){recoil=Math.max(0,recoil-dt*3.7);const sway=Math.sin(player.bob*1.7)*Math.min(8,player.walk*3),lift=Math.sin(player.bob*3)*Math.min(3,player.walk*1.4),scale=Math.min(W/900,H/500),x=W*.68+sway,y=H+22+recoil*18+lift;ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);const arm=ctx.createLinearGradient(-10,-160,80,-20);arm.addColorStop(0,'#9a7d5c');arm.addColorStop(1,'#4a4a3d');ctx.fillStyle=arm;ctx.beginPath();ctx.moveTo(-70,18);ctx.lineTo(-27,-88);ctx.lineTo(33,-110);ctx.lineTo(68,-42);ctx.lineTo(28,24);ctx.closePath();ctx.fill();ctx.fillStyle='#252b28';ctx.beginPath();ctx.moveTo(-25,-104);ctx.lineTo(42,-119);ctx.lineTo(70,-72);ctx.lineTo(31,-42);ctx.lineTo(-9,-65);ctx.fill();const metal=ctx.createLinearGradient(-50,-150,85,-45);metal.addColorStop(0,'#4d554d');metal.addColorStop(.4,'#202722');metal.addColorStop(.72,'#6c725f');metal.addColorStop(1,'#222823');ctx.fillStyle='#393f36';ctx.beginPath();ctx.moveTo(-62,-103);ctx.lineTo(-7,-121);ctx.lineTo(4,-94);ctx.lineTo(-41,-73);ctx.lineTo(-75,-82);ctx.closePath();ctx.fill();ctx.fillStyle=metal;ctx.beginPath();ctx.moveTo(-20,-114);ctx.lineTo(47,-118);ctx.lineTo(79,-89);ctx.lineTo(71,-58);ctx.lineTo(6,-58);ctx.lineTo(-13,-77);ctx.closePath();ctx.fill();ctx.fillStyle='#111714';ctx.fillRect(12,-93,38,20);ctx.fillStyle='#8c8b6d';ctx.fillRect(21,-89,12,3);ctx.fillRect(37,-89,10,3);ctx.fillStyle='#292f29';ctx.beginPath();ctx.moveTo(24,-65);ctx.lineTo(54,-63);ctx.lineTo(64,-10);ctx.lineTo(43,-7);ctx.lineTo(21,-48);ctx.closePath();ctx.fill();ctx.strokeStyle='rgba(190,185,151,.28)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(31,-47);ctx.lineTo(48,-15);ctx.stroke();ctx.fillStyle='#252b26';ctx.fillRect(61,-100,134,15);ctx.fillRect(76,-111,99,8);ctx.fillStyle='#697062';ctx.fillRect(70,-85,113,2);ctx.fillStyle='#111713';ctx.fillRect(186,-103,13,21);ctx.fillStyle='#363c35';ctx.fillRect(190,-107,10,4);ctx.fillRect(190,-81,10,4);ctx.fillStyle='#181e1b';ctx.fillRect(72,-113,7,12);ctx.fillRect(167,-115,5,14);ctx.fillStyle='#8b7050';ctx.fillRect(-4,-108,19,5);ctx.fillStyle='#8f7655';ctx.beginPath();ctx.ellipse(71,-59,19,10,-.2,0,Math.PI*2);ctx.fill();ctx.fillStyle='#242b27';ctx.fillRect(58,-65,30,8);ctx.restore()}
  function drawRadar(){const rw=radar.width,rh=radar.height,s=rw/MW;rctx.clearRect(0,0,rw,rh);rctx.fillStyle='rgba(28,38,34,.93)';rctx.fillRect(0,0,rw,rh);for(let y=0;y<MH;y++)for(let x=0;x<MW;x++){rctx.fillStyle=map[y][x]?'#7a7968':((x+y)%2?'#293732':'#2c3a35');rctx.fillRect(x*s,y*s,s-1,s-1)}const px=player.x*s,py=player.y*s;rctx.strokeStyle='rgba(182,220,203,.7)';rctx.lineWidth=2;rctx.beginPath();rctx.moveTo(px,py);rctx.lineTo(px+Math.cos(player.angle)*13,py+Math.sin(player.angle)*13);rctx.stroke();rctx.fillStyle='#a9d4c8';rctx.beginPath();rctx.arc(px,py,3.5,0,Math.PI*2);rctx.fill();for(const e of enemies)if(e.alive){rctx.fillStyle='#dc7159';rctx.beginPath();rctx.arc(e.x*s,e.y*s,3,0,Math.PI*2);rctx.fill()}rctx.strokeStyle='rgba(228,218,184,.25)';rctx.strokeRect(.5,.5,rw-1,rh-1)}
  function addFeed() {
    const feed=document.createElement('div');feed.className='feed-item';feed.innerHTML=`<b>VANGUARD</b> &nbsp;▰&nbsp; <span>HOSTILE</span>`;
    $('kill-feed').prepend(feed);while($('kill-feed').children.length>3)$('kill-feed').lastChild.remove();setTimeout(()=>feed.remove(),4000);
  }
  function tone(freq,duration,type='square',volume=.035) {
    if(!audioOn)return;
    try{audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(volume,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration);o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+duration)}catch(e){}
  }
  function shoot() {
    if(!running||paused||over||fireTimer>0)return;
    if(ammo<=0){tone(180,.04,'square',.012);toast('MAGAZINE EMPTY — PRESS R TO RELOAD');fireTimer=.22;return;}
    ammo--;shots++;fireTimer=.105;recoil=Math.min(1.4,recoil+.72);$('ammo-now').textContent=ammo;$('crosshair').style.opacity='.35';setTimeout(()=>$('crosshair').style.opacity='1',55);
    tone(95,.075,'sawtooth',.05);
    // A little muzzle flash, on top of the weapon.
    const mx=W*.68+W*.18,my=H*.58+recoil*11;ctx.fillStyle='rgba(255,219,128,.8)';ctx.beginPath();ctx.moveTo(mx,my);ctx.lineTo(mx-12,my+14);ctx.lineTo(mx+3,my+12);ctx.lineTo(mx+12,my+3);ctx.fill();
    let target=null,best=Infinity;
    for(const e of enemies){if(!e.alive)continue;const dx=e.x-player.x,dy=e.y-player.y,dist=Math.hypot(dx,dy),a=Math.abs(normalizeAngle(Math.atan2(dy,dx)-player.angle));const tolerance=Math.max(.018,.075-dist*.0028);if(a<tolerance&&dist<best){const wall=castRay(Math.atan2(dy,dx)).dist;if(dist<wall+.16){target=e;best=dist;}}}
    if(target){hits++;target.hp-=44;target.flash=.13;target.alert=true;hitTimer=.16;$('hit-marker').classList.add('show');setTimeout(()=>$('hit-marker').classList.remove('show'),130);tone(660,.035,'sine',.025);
      if(target.hp<=0){target.alive=false;kills++;$('enemy-count').textContent=enemies.filter(e=>e.alive).length;$('objective-bar').style.width=`${(kills/(kills+enemies.filter(e=>e.alive).length))*100}%`;addFeed();toast('HOSTILE ELIMINATED');tone(420,.16,'sine',.03);if(enemies.every(e=>!e.alive))completeRound();}
    }
  }
  function reload() {
    if(!running||paused||ammo===30||reserve<=0)return;
    const take=Math.min(30-ammo,reserve);reserve-=take;ammo+=take;$('ammo-now').textContent=ammo;$('ammo-reserve').textContent=reserve;fireTimer=1.05;toast('RELOADING');tone(260,.08,'triangle',.018);setTimeout(()=>tone(340,.08,'triangle',.018),450);
  }
  function damage(amount) {
    if(over||paused)return;
    const blocked=Math.min(player.armor,Math.ceil(amount*.65));player.armor-=blocked;player.health=Math.max(0,player.health-(amount-blocked));
    $('health-value').textContent=player.health;$('armor-value').textContent=player.armor;$('health-bar').style.width=player.health+'%';$('armor-bar').style.width=player.armor+'%';
    $('damage-flash').classList.add('show');setTimeout(()=>$('damage-flash').classList.remove('show'),120);tone(68,.12,'sawtooth',.03);
    if(player.health<=0)endGame(false);
  }
  function completeRound() {
    if(over)return;
    if(round>=3){endGame(true);return;}
    round++;running=false;nextWaveTimer=2.8;showMessage('SITE SECURED');toast('ROUND WON — NEXT ROUND INBOUND');
    setTimeout(()=>{if(!over){startRound();if(document.pointerLockElement!==canvas&&innerWidth>700)canvas.requestPointerLock?.();}},2800);
  }
  function endGame(won) {
    over=true;running=false;document.exitPointerLock?.();
    $('end-eyebrow').innerHTML=won?'<span></span> OPERATION COMPLETE':'<span></span> SIGNAL LOST';
    $('end-title').textContent=won?'SITE SECURED.':'MISSION FAILED.';
    $('end-copy').textContent=won?'The Dustline is yours. For now.':'Vanguard is down. The compound is lost.';
    $('final-kills').textContent=String(kills).padStart(2,'0');$('final-accuracy').textContent=shots?`${Math.round(hits/shots*100)}%`:'—';
    const sec=Math.max(0,Math.floor((performance.now()-startTime)/1000));$('final-time').textContent=`${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;
    $('end-overlay').classList.remove('hidden');
  }
  function update(dt) {
    if(!running||paused||over)return;
    fireTimer=Math.max(0,fireTimer-dt);player.walk=0;
    if(remaining>0)remaining-=dt;else{endGame(false);return;}
    const secs=Math.ceil(remaining);$('timer').textContent=`${String(Math.floor(secs/60)).padStart(2,'0')}:${String(secs%60).padStart(2,'0')}`;
    let forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)+mobileInput.y;
    let strafe=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+mobileInput.x;
    const mag=Math.hypot(forward,strafe);if(mag>1){forward/=mag;strafe/=mag;}
    const speed=(keys.ShiftLeft||keys.ShiftRight?4.25:2.65);
    const vx=(Math.cos(player.angle)*forward-Math.sin(player.angle)*strafe)*speed*dt;
    const vy=(Math.sin(player.angle)*forward+Math.cos(player.angle)*strafe)*speed*dt;
    if(!collides(player.x+vx,player.y))player.x+=vx;if(!collides(player.x,player.y+vy))player.y+=vy;
    if(mag){player.walk=1;player.bob+=dt*9;}
    for(const e of enemies){if(!e.alive)continue;e.phase+=dt;e.attack-=dt;e.flash=Math.max(0,e.flash-dt);
      const dx=player.x-e.x,dy=player.y-e.y,dist=Math.hypot(dx,dy);
      if(dist<8)e.alert=true;
      if(e.alert&&dist>2.25){const speedE=.57*dt,ex=dx/dist*speedE,ey=dy/dist*speedE;if(!collides(e.x+ex,e.y,.22))e.x+=ex;if(!collides(e.x,e.y+ey,.22))e.y+=ey;}
      if(e.alert&&dist<9&&e.attack<=0){e.attack=1.4+Math.random()*1.35;if(Math.abs(normalizeAngle(Math.atan2(dy,dx)-player.angle))<1.3){damage(7+Math.floor(Math.random()*7));}}
    }
    if(mobileInput.fire)shoot();
    $('enemy-count').textContent=enemies.filter(e=>e.alive).length;
  }
  function loop(now) {
    const dt=Math.min(.04,(now-lastTime)/1000||0);lastTime=now;
    if(player){update(dt);drawWorld(dt);drawRadar();}
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  canvas.addEventListener('click',()=>{if(running&&!paused&&!over){if(innerWidth>700&&!locked)canvas.requestPointerLock?.();else shoot();}});
  document.addEventListener('pointerlockchange',()=>{locked=document.pointerLockElement===canvas;});
  document.addEventListener('mousemove',e=>{if(locked&&running&&!paused){player.angle+=e.movementX*.0024;}});
  document.addEventListener('mousedown',e=>{if(e.button===0&&locked)shoot();});
  document.addEventListener('keydown',e=>{
    keys[e.code]=true;
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
    if(e.code==='KeyR')reload();if(e.code==='Escape'&&running&&!over)togglePause();
    if(e.code==='Enter'&&over)restart();
    if(e.code==='Digit1')toast('VX-9 · RANGER EQUIPPED');
  });
  document.addEventListener('keyup',e=>keys[e.code]=false);
  document.addEventListener('contextmenu',e=>e.preventDefault());
  function togglePause(){if(!running&&!paused)return;paused=!paused;$('pause-overlay').classList.toggle('hidden',!paused);if(paused)document.exitPointerLock?.();}
  function restart(){ $('end-overlay').classList.add('hidden');resetGame();if(innerWidth>700)canvas.requestPointerLock?.(); }
  $('start-btn').addEventListener('click',()=>{resetGame();$('start-overlay').classList.add('hidden');if(innerWidth>700)canvas.requestPointerLock?.();});
  $('pause-btn').addEventListener('click',togglePause);$('resume-btn').addEventListener('click',()=>{paused=false;$('pause-overlay').classList.add('hidden');if(innerWidth>700)canvas.requestPointerLock?.();});
  $('restart-btn').addEventListener('click',restart);$('again-btn').addEventListener('click',restart);
  $('sound-toggle').addEventListener('click',e=>{audioOn=!audioOn;e.currentTarget.textContent=audioOn?'♫':'♪';toast(audioOn?'AUDIO ENABLED':'AUDIO MUTED');if(audioOn)tone(440,.08,'sine',.03);});
  // Touch controls: left-side virtual stick, right-side drag aim, dedicated fire button.
  if('ontouchstart' in window || navigator.maxTouchPoints>0){
    const controls=document.createElement('div');controls.className='touch-controls';controls.innerHTML='<div class="touch-stick"><i></i><b></b></div><button class="touch-fire">FIRE</button><button class="touch-reload">↻</button>';
    document.querySelector('.game-shell').appendChild(controls);
    const stick=controls.querySelector('.touch-stick'), knob=stick.querySelector('b');let stickId=null,aimId=null,lastX=0;
    stick.addEventListener('pointerdown',e=>{stickId=e.pointerId;stick.setPointerCapture(stickId);moveStick(e);});
    stick.addEventListener('pointermove',e=>{if(e.pointerId===stickId)moveStick(e);});
    function moveStick(e){const r=stick.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),m=Math.max(1,Math.hypot(dx,dy)),n=Math.min(1,m/42);mobileInput.x=dx/m*n;mobileInput.y=-dy/m*n;knob.style.transform=`translate(${mobileInput.x*24}px,${-mobileInput.y*24}px)`;}
    stick.addEventListener('pointerup',()=>{stickId=null;mobileInput.x=0;mobileInput.y=0;knob.style.transform='translate(0,0)';});
    canvas.addEventListener('pointerdown',e=>{if(e.clientX>innerWidth*.42){aimId=e.pointerId;lastX=e.clientX;canvas.setPointerCapture(aimId);}});
    canvas.addEventListener('pointermove',e=>{if(e.pointerId===aimId){player.angle+=(e.clientX-lastX)*.009;lastX=e.clientX;}});
    canvas.addEventListener('pointerup',e=>{if(e.pointerId===aimId)aimId=null;});
    controls.querySelector('.touch-fire').addEventListener('pointerdown',e=>{e.preventDefault();mobileInput.fire=true;});
    controls.querySelector('.touch-fire').addEventListener('pointerup',()=>mobileInput.fire=false);
    controls.querySelector('.touch-reload').addEventListener('click',reload);
  }
  $('start-overlay').addEventListener('click',e=>{if(e.target.id==='start-overlay')$('start-btn').click();});
})();
