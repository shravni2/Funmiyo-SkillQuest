/**
 * Funmiyo SkillQuest — Adaptive Engine
 * Kid-friendly adaptive difficulty for KG–Grade 5
 */
class AdaptiveEngine {
  constructor(gameType) {
    this.gameType = gameType;
    this.mode = 'easy';
    this.serverProfile = null;
    this.window = [];
    this.windowSize = 15;
    this.adaptiveLevel = 0;       // 0=easiest .. 2=hardest
    this.consecutiveCorrect = 0;
    this.consecutiveWrong = 0;
    this.reactionTimes = [];
    this.avgReactionTime = 8.0;
    this.PROMOTE = 3;             // correct streak before harder
    this.DEMOTE  = 2;             // wrong streak before easier (gentler for kids)
    this.onLevelChange = null;
    this.onFeedback    = null;
    this.grade = 'KG';
  }

  async loadProfile() {
    try {
      const res = await fetch('/api/adaptive/settings');
      this.serverProfile = await res.json();
      if (!res.ok && !this.serverProfile.grade) throw new Error('Profile unavailable');
      if (!res.ok) console.warn('Using grade defaults: profile unavailable');
      this.grade = this.serverProfile.grade || 'KG';
      if (this.mode === 'adaptive' && this.serverProfile.difficulty) {
        this.adaptiveLevel = { easy:0, medium:1, hard:2 }[this.serverProfile.difficulty] ?? 0;
      }
    } catch (e) { this.serverProfile = null; }
    return this.serverProfile;
  }

  async loadGradeConfig() {
    try {
      const res = await fetch('/api/grade/config');
      if (!res.ok) throw new Error('Grade unavailable');
      return await res.json();
    } catch (e) { return null; }
  }

  record(correct, reactionTime, operator) {
    this.window.push({ correct, reactionTime, ts: Date.now() });
    if (this.window.length > this.windowSize) this.window.shift();
    if (reactionTime > 0 && reactionTime < 60) {
      this.reactionTimes.push(reactionTime);
      if (this.reactionTimes.length > 12) this.reactionTimes.shift();
      this.avgReactionTime = this.reactionTimes.reduce((a,b)=>a+b,0) / this.reactionTimes.length;
    }
    if (correct) { this.consecutiveCorrect++; this.consecutiveWrong = 0; }
    else         { this.consecutiveWrong++;   this.consecutiveCorrect = 0; }
    if (this.mode !== 'adaptive') return null;
    const result=this.serverProfile?.learner_model==='skill-state-v1' ? this._skillEvaluate(correct,reactionTime,operator) : this._evaluate();
    if(typeof document!=='undefined')updateAdaptiveHUD(this.getCurrentSettings());
    return result;
  }

  _skillReset() {
    this.skillStates = {};
    this.skillRecent = {};
    this.skillCooldown = 0;
    const history = this.serverProfile?.skill_state || {};
    for(const [k,v] of Object.entries(history)) {
      if(v && Number.isFinite(v.a) && Number.isFinite(v.b) && v.a>=2 && v.b>=2 && Number.isInteger(v.n) && v.n>=0) this.skillStates[k]={...v};
    }
    const keys=this.gameType==='bubble'?['bubble']:(this.serverProfile?.ops||['+']);
    // Start conservatively when the next operation is not yet known.
    this.adaptiveLevel=Math.min(...keys.map(k=>this._skillRecommend(this.skillStates[k]||{a:2,b:2,n:0})));
  }
  _skillRecommend(s) {
    const p=s.a/(s.a+s.b), sd=Math.sqrt(s.a*s.b/((s.a+s.b)**2*(s.a+s.b+1)));
    const lower=p-.75*sd;
    return s.n>=8 && lower>=.72?2:s.n>=4 && lower>=.50?1:0;
  }
  _skillEvaluate(correct, reactionTime, operator) {
    const k=this.gameType==='bubble'?'bubble':operator;
    if(!k || (k!=='bubble' && !(this.serverProfile?.ops||['+']).includes(k)))return null;
    if(!this.skillStates)this._skillReset();
    const s=this.skillStates[k]||{a:2,b:2,n:0};
    const y=correct?1:0;
    const next={a:2+(s.a-2)*.98+y,b:2+(s.b-2)*.98+1-y,n:s.n+1};
    this.skillStates[k]=next;
    const recent=this.skillRecent[k]||[]; recent.push({correct:!!correct,reactionTime}); if(recent.length>8)recent.shift();this.skillRecent[k]=recent;
    this.skillCooldown=Math.max(0,this.skillCooldown-1);
    if(recent.length<4||this.skillCooldown)return null;
    const acc=recent.filter(x=>x.correct).length/recent.length;
    const times=recent.filter(x=>x.correct&&Number.isFinite(x.reactionTime)&&x.reactionTime>0&&x.reactionTime<60).map(x=>x.reactionTime);
    const before=this.adaptiveLevel;let reason=null;
    if(acc<.45||(!recent.at(-1).correct&&!recent.at(-2).correct)){this.adaptiveLevel=Math.max(0,before-.5);reason='demote';}
    else if(this._skillRecommend(next)>before&&acc>=.75&&times.length>=3&&times.reduce((a,b)=>a+b,0)/times.length<=this.responseBudget()){this.adaptiveLevel=Math.min(2,before+.5);reason='promote';}
    if(before===this.adaptiveLevel)return null;
    this.skillCooldown=3;
    const settings=this.getCurrentSettings(),feedback=reason==='promote'?this._praise():this._encourage();
    if(this.onLevelChange)this.onLevelChange(settings,reason,feedback);
    return {settings,reason,feedback};
  }

  _evaluate() {
    if (this.window.length < 4) return null;
    const recent = this.window.slice(-8);
    const accuracy = recent.filter(a=>a.correct).length / recent.length;
    const times = recent.filter(a=>a.correct && Number.isFinite(a.reactionTime) && a.reactionTime>0 && a.reactionTime<60).map(a=>a.reactionTime);
    const baseline = this.responseBudget();
    const timely = this.correctnessOnly || (times.length>=3 && times.reduce((a,b)=>a+b,0)/times.length<=baseline);
    const before = this.adaptiveLevel;
    let reason = null, feedback = null;
    if (this.consecutiveWrong >= this.DEMOTE || accuracy < 0.30) {
      this.adaptiveLevel = Math.max(0, before - 0.5);
      this.consecutiveWrong = 0;
      reason = 'demote'; feedback = this._encourage();
    } else if (this.consecutiveCorrect >= this.PROMOTE && accuracy >= 0.75 && timely) {
      this.adaptiveLevel = Math.min(2, before + 0.5);
      this.consecutiveCorrect = 0;
      reason = 'promote'; feedback = this._praise();
    } else if (recent.length >= 8 && accuracy >= 0.88 && timely) {
      this.adaptiveLevel = Math.min(2, before + 0.25);
      reason = 'sustain_high';
    } else if (recent.length >= 8 && accuracy < 0.45) {
      this.adaptiveLevel = Math.max(0, before - 0.25);
      reason = 'sustain_low';
    }
    if (this.adaptiveLevel === before) return null;
    const s = this.getCurrentSettings();
    if (this.onLevelChange) this.onLevelChange(s, reason, feedback);
    return {settings:s, reason, feedback};
  }
  responseBudget() {
    const base = {bubble:12, blaster:8, sprint:8, boss:15}[this.gameType] || 10;
    const time = {'KG':120,'Grade 1':100,'Grade 2':90,'Grade 3':80,'Grade 4':70,'Grade 5':60}[this.grade] || 90;
    return base * Math.max(0.5, Math.min(2, time/90));
  }
  setMode(m) {
    if (m === 'adaptive' && this.mode !== 'adaptive') {
      this.adaptiveLevel = {easy:0, medium:1, hard:2}[this.serverProfile?.difficulty] ?? 0;
      this.window = []; this.reactionTimes = []; this.avgReactionTime = 8;
      this.consecutiveCorrect = 0; this.consecutiveWrong = 0;
      if(this.serverProfile?.learner_model==='skill-state-v1')this._skillReset();
    }
    this.mode = m;
  }
  getCurrentSettings() {
    const lvl = this.adaptiveLevel;
    const t   = lvl / 2;
    const gc  = this.serverProfile || {};
    const ops_by_level = {
      'KG':      [['+'], ['+'], ['+']],
      'Grade 1': [['+'], ['+'], ['+']],
      'Grade 2': [['+'], ['+','-'], ['+','-']],
      'Grade 3': [['+','-'], ['+','-'], ['+','-']],
      'Grade 4': [['+','-'], ['+','-','×'], ['+','-','×']],
      'Grade 5': [['+','-','×'], ['+','-','×'], ['+','-','×','÷']],
    };
    const gradeOps = ops_by_level[this.grade] || ops_by_level['KG'];
    const opIdx    = Math.min(2, Math.floor(lvl));
    return {
      mode:           'adaptive',
      adaptiveLevel:  lvl,
      difficultyLabel: this._label(lvl),
      operators:      gradeOps[opIdx].filter(op=>(gc.ops||gradeOps[opIdx]).includes(op)).length ? gradeOps[opIdx].filter(op=>(gc.ops||gradeOps[opIdx]).includes(op)) : (gc.ops||['+']).slice(0,1),
      numMin: 1,
      numMax:         Math.max(1,Math.round(lerp(gc.max_num ? gc.max_num*0.4 : 2, gc.max_num || 5, t))),
      timeLimit:      Math.round(lerp(gc.time ? gc.time*1.3 : 120, gc.time || 90, t)),
      speedMultiplier:lerp(0.6, 1.2, t),
      hintLevel:      lvl < 0.6 ? 3 : lvl < 1.3 ? 2 : 1,
      scoreMultiplier:lerp(1, 2, t),
      targetMin:      1,
      targetMax:      Math.round(lerp(gc.max_num ? gc.max_num*0.5 : 5, gc.max_num || 10, t)),
      shots:          20,
      bossAttackInterval: Math.round(lerp(9000, 5000, t)),
      accuracy:       this.windowAccuracy(),
      avgReaction:    Math.round(this.avgReactionTime * 10) / 10,
    };
  }

  getFixedSettings(mode) {
    if (mode === 'adaptive') return this.getCurrentSettings();
    const gc = this.serverProfile || { ops:['+'], max_num:5, time:120 };
    const presets = {
      easy: {
        mode:'easy', adaptiveLevel:0, difficultyLabel:'Easy 😊',
        operators:gc.ops?[gc.ops[0]]:['+'],
        numMin:1, numMax:Math.ceil((gc.max_num||10)*0.5),
        timeLimit:Math.round((gc.time||90)*1.4), speedMultiplier:0.6,
        hintLevel:3, scoreMultiplier:1, targetMin:1,
        targetMax:Math.ceil((gc.max_num||10)*0.5),
        shots:25, bossAttackInterval:9000,
      },
      medium: {
        mode:'medium', adaptiveLevel:1, difficultyLabel:'Medium 🌟',
        operators:gc.ops||['+'],
        numMin:1, numMax:gc.max_num||10,
        timeLimit:gc.time||90, speedMultiplier:0.9,
        hintLevel:2, scoreMultiplier:1.5, targetMin:1,
        targetMax:gc.max_num||10,
        shots:20, bossAttackInterval:7000,
      },
      hard: {
        mode:'hard', adaptiveLevel:2, difficultyLabel:'Hard 🔥',
        operators:gc.ops||['+'],
        numMin:1, numMax:gc.max_num||10,
        timeLimit:Math.round((gc.time||90)*0.75), speedMultiplier:1.2,
        hintLevel:1, scoreMultiplier:2, targetMin:1,
        targetMax:gc.max_num||10,
        shots:15, bossAttackInterval:5000,
      },
    };
    return presets[mode] || presets.easy;
  }

  windowAccuracy() {
    if (!this.window.length) return 0;
    return Math.round(this.window.filter(a=>a.correct).length / this.window.length * 100);
  }
  _label(lvl) { return lvl<0.6?'Easy 😊':lvl<1.2?'Medium 🌟':lvl<1.7?'Hard 🔥':'Super Hard 🚀'; }
  _praise() {
    const m=['🌟 Amazing! Getting harder!','⭐ You\'re a star! Level up!','🎉 Brilliant! More challenge!','🚀 Superstar! Keep going!'];
    return m[Math.floor(Math.random()*m.length)];
  }
  _encourage() {
    const m=['💪 You can do it! Easier now!','😊 Let\'s try easier ones!','🌈 No worries! You\'ve got this!','🤗 Almost there! Easier mode!'];
    return m[Math.floor(Math.random()*m.length)];
  }
}

function lerp(a, b, t) { return a + (b-a)*Math.max(0,Math.min(1,t)); }

/* ── Adaptive HUD ── */
function createAdaptiveHUD(containerId) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = `
    <div id="adaptiveHUD" style="display:none;position:fixed;top:76px;right:14px;z-index:80;
      background:rgba(13,15,43,0.94);border:2px solid rgba(255,215,0,0.3);border-radius:16px;
      padding:12px 16px;backdrop-filter:blur(16px);min-width:176px;pointer-events:none;">
      <div style="font-family:'Fredoka One',cursive;font-size:0.75rem;color:rgba(255,255,255,0.5);margin-bottom:8px;">🤖 AI Mode</div>
      <div style="font-family:'Fredoka One',cursive;font-size:1rem;color:#ffd700;margin-bottom:6px;" id="adaptLevelLabel">Easy 😊</div>
      <div style="height:8px;background:rgba(255,255,255,0.08);border-radius:4px;overflow:hidden;margin-bottom:6px;">
        <div id="adaptLevelBar" style="height:100%;border-radius:4px;background:linear-gradient(90deg,#00e676,#ffd700);width:0%;transition:width 0.6s ease;"></div>
      </div>
      <div style="font-size:0.72rem;color:rgba(255,255,255,0.45);">Correct: <span id="adaptAcc" style="color:#00e676">—</span></div>
    </div>
    <div id="adaptFeedback" style="display:none;position:fixed;top:50%;left:50%;
      transform:translate(-50%,-50%) scale(0);font-family:'Fredoka One',cursive;
      font-size:1.6rem;color:#ffd700;text-shadow:0 0 30px rgba(255,215,0,0.8);
      pointer-events:none;z-index:600;text-align:center;white-space:nowrap;"></div>`;
  if (!document.getElementById('adaptKF')) {
    const s = document.createElement('style'); s.id = 'adaptKF';
    s.textContent = `@keyframes adaptFeedAnim{0%{transform:translate(-50%,-50%) scale(0);opacity:1}20%{transform:translate(-50%,-54%) scale(1.15);opacity:1}70%{transform:translate(-50%,-54%) scale(1);opacity:1}100%{transform:translate(-50%,-68%) scale(0.8);opacity:0}}`;
    document.head.appendChild(s);
  }
}

function updateAdaptiveHUD(settings) {
  const hud = document.getElementById('adaptiveHUD');
  if (!hud) return;
  if (settings.mode !== 'adaptive') { hud.style.display='none'; return; }
  hud.style.display = 'block';
  const pct = (settings.adaptiveLevel/2)*100;
  const lbl = document.getElementById('adaptLevelLabel');
  const bar = document.getElementById('adaptLevelBar');
  const acc = document.getElementById('adaptAcc');
  if (lbl) lbl.textContent = settings.difficultyLabel || 'Easy 😊';
  if (bar) bar.style.width = pct+'%';
  if (acc) acc.textContent = settings.accuracy!=null ? settings.accuracy+'%' : '—';
}

function showAdaptFeedback(msg) {
  const el = document.getElementById('adaptFeedback');
  if (!el) return;
  el.textContent = msg; el.style.display = 'block';
  el.style.animation = 'none'; void el.offsetWidth;
  el.style.animation = 'adaptFeedAnim 2.4s cubic-bezier(0.16,1,0.3,1) forwards';
}

/* Shared game launcher: selection precedes session creation and all timers. */
const skillquestModes = {adaptive:'🤖 AI / Smart mode',easy:'😊 Easy',medium:'🌟 Medium',hard:'🔥 Hard'};
const skillquestGames = {
  bubble:['🫧','Bubble Math','Aim and tap to shoot a number. Connect nearby bubbles that make the target.','Aim with your mouse or tap the board.'],
  blaster:['🚀','Math Blaster','Choose the correct answer to fire at the alien.','Tap an answer or press 1–4. Move your ship with arrows or drag.'],
  sprint:['🏎️','Math Sprint','Solve questions to speed up your race car.','Tap an answer or press 1–4.'],
  boss:['🐉','Math Boss','Pick numbers that make the target using the shown operation.','Tap number tiles, then press Attack. Clear your choices if you change your mind.']
};
let skillquestLogFailed=false;
let skillquestLastStart=null;
function skillquestChooseAndStart(ai,gradeConfig,level=1) {
  const [emoji,title,how,controls]=skillquestGames[ai.gameType];
  const dialog=document.createElement('dialog');dialog.className='sq-launch';
  dialog.setAttribute('aria-labelledby','sqLaunchTitle');
  dialog.innerHTML=`<div class="sq-launch-top"><span>${emoji}</span><div><small>READY TO PLAY?</small><h1 id="sqLaunchTitle">${title}</h1></div></div>
  <p>${how}</p><p class="sq-controls">${controls}</p><h2>Choose your challenge</h2>
  <div class="sq-mode-options" role="group" aria-label="Difficulty">
  <button type="button" data-mode="adaptive" aria-pressed="true"><strong>🤖 AI / Smart</strong><span>Adjusts as you play</span></button>
  <button type="button" data-mode="easy" aria-pressed="false"><strong>😊 Easy</strong><span>Start gently</span></button>
  <button type="button" data-mode="medium" aria-pressed="false"><strong>🌟 Medium</strong><span>A little challenge</span></button>
  <button type="button" data-mode="hard" aria-pressed="false"><strong>🔥 Hard</strong><span>Try a bigger challenge</span></button></div>
  <p class="sq-launch-status" role="status">Choose a mode, then press Play.</p>
  <div class="sq-launch-actions"><a href="/student/hub">← All games</a><button type="button" class="sq-play">Let's play!</button></div>`;
  document.body.appendChild(dialog);dialog.addEventListener('cancel',e=>e.preventDefault());dialog.showModal();
  const buttons=[...dialog.querySelectorAll('[data-mode]')],status=dialog.querySelector('.sq-launch-status'),play=dialog.querySelector('.sq-play');
  let selected='adaptive';
  const previous=new URLSearchParams(location.search).get('mode');
  if(Object.hasOwn(skillquestModes,previous)) selected=previous;
  function paint(){buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===selected)));}
  paint();buttons.forEach(b=>b.addEventListener('click',()=>{selected=b.dataset.mode;paint();}));
  return new Promise(resolve=>{
    play.addEventListener('click',async()=>{
      play.disabled=true;buttons.forEach(b=>b.disabled=true);status.textContent='Getting your game ready…';
      try{
        // Retry the profile lookup, and never silently use a different grade.
        if(!ai.serverProfile?.ops?.length){await ai.loadProfile();}
        if(!ai.serverProfile?.ops?.length || !ai.serverProfile.max_num)throw new Error('Could not load your grade settings.');
        const res=await fetch('/api/session/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({game_type:ai.gameType,difficulty:selected,level})});
        if(!res.ok)throw new Error('Could not start a session.');
        const data=await res.json();if(!data.success||!data.session_id)throw new Error('Session could not be created.');
        ai.setMode(selected);skillquestLastStart=selected;skillquestLogFailed=false;
        const label=document.getElementById('sqModeLabel');if(label)label.textContent=skillquestModes[selected];
        const settings=ai.getFixedSettings(selected);updateAdaptiveHUD(settings);
        dialog.close();dialog.remove();resolve({mode:selected,sessionId:data.session_id,settings});
      }catch(e){status.textContent='Could not start. Check your connection or sign in again. Then retry.';play.disabled=false;buttons.forEach(b=>b.disabled=false);}
    });
  });
}
function skillquestChangeMode(){
  if(confirm('Start a new round to choose a different mode? Your unfinished round will not count towards progress.'))location.href=location.pathname;
}
function skillquestReplay(){location.href=location.pathname+(skillquestLastStart?'?mode='+encodeURIComponent(skillquestLastStart):'');}
function skillquestShowSave(ok){
  const card=document.querySelector('.result-card');if(!card)return;
  let status=document.getElementById('sqSaveStatus');if(!status){status=document.createElement('p');status.id='sqSaveStatus';status.setAttribute('role','status');card.insertBefore(status,card.querySelector('.result-btns'));}
  status.textContent=ok&&!skillquestLogFailed?'✓ Progress saved':ok?'Score saved; some answer records could not be saved.':'Progress could not be saved. Please check your connection.';
  status.className=ok&&!skillquestLogFailed?'sq-save-ok':'sq-save-warning';
}
async function skillquestSaveResult(payload){
  try{const r=await fetch('/api/session/end',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await r.json();if(!r.ok||!data.success)throw new Error('Save rejected');skillquestShowSave(true);return true;}
  catch(e){skillquestShowSave(false);return false;}
}
function skillquestAnswerKeys(selector,isActive){
  document.addEventListener('keydown',e=>{if(!isActive()||e.repeat||e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]'))return;
    if(/^[1-4]$/.test(e.key)){const b=document.querySelectorAll(selector)[Number(e.key)-1];if(b&&!b.disabled){e.preventDefault();b.click();}}});
}
