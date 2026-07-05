const STORAGE_KEY = 'titan_training_tracker_v1';
let program = []; let state = loadState(); let selectedWeek = state.selectedWeek || 1; let selectedDay = state.selectedDay || 1; let guidedIndex = 0; let restTimer = null; let restRemaining = 0; let workoutTicker = null; let deferredPrompt = null;

const $ = (id) => document.getElementById(id);
function loadState(){try{return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {logs:{}, bodyweight:[], photos:[], workoutTimers:{}}}catch{return {logs:{}, bodyweight:[], photos:[], workoutTimers:{}}}}
function saveState(){state.selectedWeek=selectedWeek; state.selectedDay=selectedDay; localStorage.setItem(STORAGE_KEY, JSON.stringify(state));}
function exKey(id){return id}
function getLog(id){if(!state.logs[id]) state.logs[id]={sets:{}, notes:'', exerciseDone:false}; return state.logs[id];}
function repsArray(ex){return String(ex.target_reps).includes('/') ? String(ex.target_reps).split('/') : Array(Number(ex.sets)||1).fill(ex.target_reps)}
function iconFor(group){group=(group||'').toLowerCase(); if(group.includes('chest'))return '🫁'; if(group.includes('tricep'))return '💪'; if(group.includes('bicep'))return '💪'; if(group.includes('shoulder'))return '🏋️'; if(group.includes('back'))return '🪽'; if(group.includes('trap'))return '⛰️'; if(group.includes('quad')||group.includes('ham')||group.includes('glute')||group.includes('calv'))return '🦵'; if(group.includes('core'))return '🔥'; if(group.includes('cool'))return '🚶'; return '🏋️';}
function dayExercises(){return program.filter(e=>Number(e.week)===selectedWeek && Number(e.day)===selectedDay).sort((a,b)=>a.exercise_order-b.exercise_order)}
function allSets(){return program.reduce((sum,e)=>sum+(Number(e.sets)||1),0)}
function completedSetCount(filterFn=()=>true){let c=0; program.filter(filterFn).forEach(e=>{let log=getLog(e.exercise_id); for(let i=1;i<=(Number(e.sets)||1);i++) if(log.sets[i]?.done) c++;}); return c;}
function setCount(filterFn=()=>true){return program.filter(filterFn).reduce((s,e)=>s+(Number(e.sets)||1),0)}
function dayProgress(){const total=setCount(e=>Number(e.week)===selectedWeek&&Number(e.day)===selectedDay); const done=completedSetCount(e=>Number(e.week)===selectedWeek&&Number(e.day)===selectedDay); return total?Math.round(done/total*100):0;}

async function init(){
  program = await fetch('data/program.json').then(r=>r.json());
  renderTabs(); renderAll(); setupEvents(); startWorkoutClock();
  if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
}
function renderTabs(){
  $('weekTabs').innerHTML = Array.from({length:12},(_,i)=>`<button class="${selectedWeek===i+1?'active':''}" data-week="${i+1}">Week ${i+1}</button>`).join('');
  $('dayTabs').innerHTML = Array.from({length:5},(_,i)=>`<button class="${selectedDay===i+1?'active':''}" data-day="${i+1}">Day ${i+1}</button>`).join('');
  $('weekTabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{selectedWeek=Number(b.dataset.week); guidedIndex=0; saveState(); renderTabs(); renderAll();});
  $('dayTabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{selectedDay=Number(b.dataset.day); guidedIndex=0; saveState(); renderTabs(); renderAll();});
}
function renderAll(){renderWorkout(); renderGuided(); renderProgress(); renderTools();}
function renderWorkout(){
  const list = dayExercises(); const pct=dayProgress();
  $('selectedTitle').textContent=`Week ${selectedWeek} • Day ${selectedDay}`;
  $('dayName').textContent = inferDayName(list);
  $('dayMeta').textContent = `${list.length} exercises • ${completedSetCount(e=>Number(e.week)===selectedWeek&&Number(e.day)===selectedDay)}/${setCount(e=>Number(e.week)===selectedWeek&&Number(e.day)===selectedDay)} sets done`;
  $('dayRing').style.setProperty('--pct', pct+'%'); $('dayRing').textContent=pct+'%';
  $('exerciseList').innerHTML=list.map(ex=>exerciseCard(ex)).join('') + `<button class="primary-btn complete-day" id="completeDayBtn">Mark Day Complete</button>`;
  bindExerciseInputs(); $('completeDayBtn').onclick=completeDay;
}
function inferDayName(list){const groups=[...new Set(list.map(e=>e.muscle_group))].join(' / '); if(groups.includes('Chest')) return 'Chest + Triceps + Core'; if(groups.includes('Shoulders')) return 'Shoulders'; if(groups.includes('Quadriceps')||groups.includes('Hamstrings')||groups.includes('Glutes')) return 'Legs + Core'; if(groups.includes('Back')) return 'Back'; if(groups.includes('Biceps')) return 'Arms + Core'; return 'Workout';}
function exerciseCard(ex){
  const log=getLog(ex.exercise_id); const reps=repsArray(ex);
  return `<article class="exercise-card ${ex.muscle_group==='Cool Down'?'full':''}">
    <div class="exercise-head"><div class="exercise-title"><div class="icon">${iconFor(ex.muscle_group)}</div><div><h3>${ex.exercise_order}. ${ex.exercise_name}</h3><div class="chips"><span class="chip">${ex.muscle_group}</span><span class="chip">${ex.set_type}</span>${ex.superset_group?`<span class="chip superset">${ex.superset_group}</span>`:''}<span class="chip">${ex.target_reps}</span></div></div></div></div>
    <div class="sets">${reps.map((target,i)=>setRow(ex, i+1, target, log)).join('')}</div>
    <textarea class="notes" data-note="${ex.exercise_id}" placeholder="Notes for ${ex.exercise_name}">${log.notes||''}</textarea>
  </article>`;
}
function setRow(ex, setNum, target, log){ const s=log.sets[setNum]||{}; return `<div class="set-row ${s.done?'done':''}" data-ex="${ex.exercise_id}" data-set="${setNum}">
  <input type="checkbox" ${s.done?'checked':''} aria-label="Complete set ${setNum}" />
  <div><strong>Set ${setNum}</strong><div class="target">Target: ${target}</div></div>
  <input type="number" step="1" min="0" placeholder="reps" value="${s.reps??target.replace(/[^0-9].*/, '')}" data-field="reps" />
  <input type="number" step="0.5" min="0" placeholder="kg" value="${s.kg??''}" data-field="kg" />
</div>`}
function bindExerciseInputs(){
  document.querySelectorAll('.set-row').forEach(row=>{ const id=row.dataset.ex, set=row.dataset.set; const log=getLog(id);
    row.querySelector('input[type="checkbox"]').onchange=(ev)=>{log.sets[set]=log.sets[set]||{}; log.sets[set].done=ev.target.checked; if(ev.target.checked) startRest(Number($('restSeconds').value)||90); saveState(); renderAll();};
    row.querySelectorAll('input[type="number"]').forEach(inp=>inp.onchange=()=>{log.sets[set]=log.sets[set]||{}; log.sets[set][inp.dataset.field]=inp.value; saveState(); renderProgress();});
  });
  document.querySelectorAll('[data-note]').forEach(n=>n.onchange=()=>{getLog(n.dataset.note).notes=n.value; saveState();});
}
function completeDay(){dayExercises().forEach(ex=>{let log=getLog(ex.exercise_id); for(let i=1;i<=(Number(ex.sets)||1);i++){log.sets[i]=log.sets[i]||{}; log.sets[i].done=true;}}); saveState(); renderAll();}
function renderGuided(){ const list=dayExercises(); if(!list.length)return; guidedIndex=Math.max(0,Math.min(guidedIndex,list.length-1)); const ex=list[guidedIndex]; $('guidedCounter').textContent=`Week ${selectedWeek} Day ${selectedDay} • Exercise ${guidedIndex+1} of ${list.length}`; $('guidedName').textContent=ex.exercise_name; $('guidedMeta').textContent=`${ex.muscle_group} • ${ex.set_type} • ${ex.target_reps}`; $('guidedSets').innerHTML=repsArray(ex).map((t,i)=>setRow(ex,i+1,t,getLog(ex.exercise_id))).join(''); bindExerciseInputs();}
function renderProgress(){ const done=completedSetCount(), total=allSets(); const pct=total?Math.round(done/total*100):0; $('overallProgress').textContent=pct+'%'; $('completedSets').textContent=done; $('statWeek').textContent=selectedWeek; const prs=computePRs(); $('prCount').textContent=prs.length;
  $('weeklyProgress').innerHTML=Array.from({length:12},(_,i)=>{const w=i+1; const d=completedSetCount(e=>Number(e.week)===w), t=setCount(e=>Number(e.week)===w), p=t?Math.round(d/t*100):0; return `<div class="progress-row"><div class="progress-label"><span>Week ${w}</span><span>${p}%</span></div><div class="bar"><span style="width:${p}%"></span></div></div>`}).join('');
  $('bodyweightList').innerHTML=(state.bodyweight||[]).slice(-8).reverse().map(x=>`<div class="small-item"><span>${x.date}</span><strong>${x.kg} kg</strong></div>`).join('') || '<p class="muted">No bodyweight entries yet.</p>';
  $('prList').innerHTML=prs.slice(0,20).map(x=>`<div class="small-item"><span>${x.name}</span><strong>${x.kg} kg</strong></div>`).join('') || '<p class="muted">Log weights to build PRs.</p>';
}
function computePRs(){ const map={}; program.forEach(ex=>{const log=getLog(ex.exercise_id); Object.values(log.sets||{}).forEach(s=>{const kg=Number(s.kg); if(kg>0){map[ex.exercise_name]=Math.max(map[ex.exercise_name]||0,kg)}})}); return Object.entries(map).map(([name,kg])=>({name,kg})).sort((a,b)=>b.kg-a.kg);}
function renderTools(){ $('photoGrid').innerHTML=(state.photos||[]).slice(-9).reverse().map(src=>`<img src="${src}" alt="Progress photo" />`).join('');}
function startRest(sec){clearInterval(restTimer); restRemaining=sec; updateRest(); restTimer=setInterval(()=>{restRemaining--; updateRest(); if(restRemaining<=0){clearInterval(restTimer); if(navigator.vibrate) navigator.vibrate([200,100,200]);}},1000);}
function updateRest(){const m=String(Math.floor(restRemaining/60)).padStart(2,'0'), s=String(restRemaining%60).padStart(2,'0'); $('restDisplay').textContent=`${m}:${s}`;}
function startWorkoutClock(){setInterval(()=>{const k=`w${selectedWeek}d${selectedDay}`; const t=state.workoutTimers[k]; if(t?.running){t.elapsed=(t.elapsed||0)+1; saveState();} updateWorkoutTimer();},1000)}
function updateWorkoutTimer(){const k=`w${selectedWeek}d${selectedDay}`; const t=state.workoutTimers[k]||{elapsed:0,running:false}; let e=t.elapsed||0; const h=String(Math.floor(e/3600)).padStart(2,'0'), m=String(Math.floor(e%3600/60)).padStart(2,'0'), s=String(e%60).padStart(2,'0'); $('workoutTimer').textContent=`${h}:${m}:${s}`; $('toggleWorkoutTimer').textContent=t.running?'Pause':'Start';}
function setupEvents(){
  document.querySelectorAll('.bottom-nav button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.bottom-nav button').forEach(x=>x.classList.remove('active')); b.classList.add('active'); document.querySelectorAll('.view').forEach(v=>v.classList.remove('active-view')); $(`${b.dataset.view}View`).classList.add('active-view'); renderAll();});
  $('prevExercise').onclick=()=>{guidedIndex--; renderGuided()}; $('nextExercise').onclick=()=>{guidedIndex++; renderGuided()}; $('manualRest').onclick=()=>startRest(Number($('restSeconds').value)||90);
  $('saveBodyweight').onclick=()=>{const kg=Number($('bodyweightInput').value); if(kg>0){state.bodyweight.push({date:new Date().toLocaleDateString(),kg}); $('bodyweightInput').value=''; saveState(); renderProgress();}};
  $('photoInput').onchange=(e)=>{const f=e.target.files[0]; if(!f)return; const rd=new FileReader(); rd.onload=()=>{state.photos.push(rd.result); saveState(); renderTools();}; rd.readAsDataURL(f);};
  $('exportData').onclick=()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='titan-training-backup.json'; a.click(); URL.revokeObjectURL(a.href);};
  $('importData').onchange=(e)=>{const f=e.target.files[0]; if(!f)return; const rd=new FileReader(); rd.onload=()=>{try{state=JSON.parse(rd.result); saveState(); renderAll(); alert('Imported.')}catch{alert('Invalid backup file.')}}; rd.readAsText(f);};
  $('resetAll').onclick=()=>{if(confirm('Delete all local logs on this device?')){localStorage.removeItem(STORAGE_KEY); state=loadState(); renderAll();}};
  $('toggleWorkoutTimer').onclick=()=>{const k=`w${selectedWeek}d${selectedDay}`; state.workoutTimers[k]=state.workoutTimers[k]||{elapsed:0,running:false}; state.workoutTimers[k].running=!state.workoutTimers[k].running; saveState(); updateWorkoutTimer();};
  $('resetWorkoutTimer').onclick=()=>{const k=`w${selectedWeek}d${selectedDay}`; state.workoutTimers[k]={elapsed:0,running:false}; saveState(); updateWorkoutTimer();};
  window.addEventListener('beforeinstallprompt', e=>{e.preventDefault(); deferredPrompt=e; $('installBtn').classList.remove('hidden');}); $('installBtn').onclick=()=>{deferredPrompt?.prompt();};
}
init();
