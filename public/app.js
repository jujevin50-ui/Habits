import {dailyProgress,progressSeries,progressSummary} from './habit-progress.js';
import {localReminderValue,nextTaskReminder} from './task-reminders.js';
import {createTaskSync} from './task-sync.js';
import {taskFolder,folderPath,folderDescendants,orderedFolders,sortTasks,filterTasks,removeFolder} from './tasks.js';
import {key,shift,scheduled,complete,streak,stats,validData} from './model.js';
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state;try{state=JSON.parse(localStorage.getItem('habits-v1'));if(!validData(state))throw Error();}catch{state={version:1,habits:[],tasks:[],settings:{view:'cards',theme:'light'}};}state.settings||={};state.folders||=[];
const appPages=['habits','tasks','stats','settings'];
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let page='habits',category='Toutes',archive=false,selectedDate=key(),month=key().slice(0,7),toastTimer;
let taskQuery='',taskFilter='all',taskQuickOptions=false,taskToolsOpen=false;
const taskDisclosures=new Set();
let statsMode='progress',statsDays=30,completionDate=key(),dayWasComplete=isDayComplete();
const uid=()=>crypto.randomUUID(), active=()=>state.habits.filter(h=>!!h.archived===archive), days=['D','L','M','M','J','V','S'];
function toast(s){const modal=$('#modal');if(modal?.open){let status=modal.querySelector('.dialog-status');if(!status){status=document.createElement('div');status.className='dialog-status';status.setAttribute('role','status');modal.append(status);}status.textContent=s;}$('#toast').textContent=s;$('#toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').style.display='none',4500);}
function isDayComplete(){const day=dailyProgress(state.habits,key());return day.total>0&&day.done===day.total;}
function save({celebrate=false}={}){
 const today=key(),wasComplete=completionDate===today&&dayWasComplete,completed=isDayComplete();completionDate=today;dayWasComplete=completed;
 taskSync.schedule();try{localStorage.setItem('habits-v1',JSON.stringify(state));}catch{toast('Stockage plein : exporte tes données avant de continuer.');}
 const check=document.activeElement?.dataset.check;
 render();
 if(celebrate&&!wasComplete&&completed){
   celebrateDay(today,check?$('[data-check="'+CSS.escape(check)+'"]'):document.activeElement);
 }
 syncPush().catch(()=>toast('Données enregistrées ici. Synchronisation des rappels à réessayer.'));
}
function celebrateDay(day, previous){
 if($('#day-celebration'))return;
 try{if(localStorage.getItem('habits-celebrated-day')===day)return;localStorage.setItem('habits-celebrated-day',day);}catch{}
 const overlay=document.createElement('dialog');
 overlay.id='day-celebration';
 overlay.setAttribute('aria-labelledby','celebration-title');
 const palette=['#cbb6ff','#a3f5ef','#fff0b6','#ffc9ed'];
 const sparks=Array.from({length:20},(_,index)=>{
   const angle=2*Math.PI*index/20;
   const distance=111+(index%4)*19;
   const x=Math.round(Math.cos(angle)*distance),y=Math.round(Math.sin(angle)*distance);
   return `<i style="--spark-x:${x}px;--spark-y:${y}px;--spark-color:${palette[index%4]};--spark-delay:${index%3*45}ms"></i>`;
 }).join('');
 overlay.innerHTML=`<div class="celebration-content">
  <div class="celebration-dial">
   <div class="celebration-sparks" aria-hidden="true">${sparks}</div>
   <svg class="celebration-ring" viewBox="0 0 200 200" aria-hidden="true">
    <defs><linearGradient id="completion-gradient" x2="1" y2="1" gradientUnits="objectBoundingBox">
     <stop stop-color="#e0c3ff"/><stop offset="1" stop-color="#a5f5ef"/>
    </linearGradient></defs>
    <circle class="celebration-track" cx="100" cy="100" r="89"/>
    <circle class="celebration-stroke" cx="100" cy="100" r="89" pathLength="100" transform="rotate(-90 100 100)"/>
   </svg>
   <strong class="celebration-percent">100<span>%</span></strong>
  </div>
  <span class="celebration-check" aria-hidden="true">${icon('check')}</span>
  <h2 id="celebration-title">Objectif atteint</h2>
  <p>Toutes tes habitudes du jour sont validées.</p>
  <button class="primary" id="close-celebration" autofocus>Continuer</button>
 </div>`;
 document.body.append(overlay);
 const previousOverflow=document.body.style.overflow;
 document.body.style.overflow='hidden';
 const timer=setTimeout(()=>overlay.close(),5500);
 overlay.addEventListener('close',()=>{
   clearTimeout(timer);
   overlay.remove();
   document.body.style.overflow=previousOverflow;
   const focus=previous?.isConnected&&previous!==document.body?previous:$('#main h1');
   if(focus?.matches('h1'))focus.tabIndex=-1;
   focus?.focus({preventScroll:true});
 },{once:true});
 $('#close-celebration').addEventListener('click',()=>overlay.close());
 overlay.showModal();
}

function heading(title,sub='',action=''){return `<header class="habits-header"><h1>${title}</h1>${action}</header>`;}
function metrics(){const hs=state.habits.filter(h=>!h.archived),due=hs.filter(h=>scheduled(h,key())),done=due.filter(h=>complete(h,key())).length,best=Math.max(0,...hs.map(h=>streak(h))),total=hs.reduce((n,h)=>n+stats(h).total,0);return `<div class="summary"><div class="metric"><small>Objectif du jour</small><strong>${done} <em>/ ${due.length} habitudes</em></strong><div class="bar"><i style="width:${due.length?done/due.length*100:0}%"></i></div></div><div class="metric"><small>Série actuelle</small><strong>${best} <em>jours</em></strong></div><div class="metric"><small>Validations</small><strong>${total}<em> validations</em></strong></div></div>`;}
const iconPaths={calendar:'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 10h2m4 0h2m-8 4h2',search:'M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',more:'M5 12h.01M12 12h.01M19 12h.01',down:'m6 9 6 6 6-6',subfolder:'M4 3v6h5m-2 4v6a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-5l-2-3H9a2 2 0 0 0-2 2v5Z',bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',folder:'M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z',folderPlus:'M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm9 4v6m-3-3h6',list:'M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1',left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',heart:'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',activity:'M3 12h4l3-8 4 16 3-8h4',book:'M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1m0-15c3-2 6-2 9-1v15c-3-1-6-1-9 1V5',pen:'m16 3 5 5-12 12-6 1 1-6L16 3Zm-12 12 5 5M14 5l5 5',laptop:'M5 15V4h14v11M2 18h20l-2 3H4l-2-3Z',drop:'M12 2C9 7 4 11 4 15a8 8 0 0 0 16 0c0-4-5-8-8-13Z',sun:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',moon:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',target:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm0 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',flame:'M12 2c2 6 7 7 7 13a7 7 0 0 1-14 0c0-3 1-5 3-7 0 4 1 5 2 5 3-2 3-6 2-11Z',check:'m5 12 4 4L19 6',plus:'M12 5v14M5 12h14'};
function icon(name){return iconPaths[name]?`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${iconPaths[name]}"/></svg>`:esc(name);}
function grid(h){
 const today=key(),weekday=(new Date(today+'T12:00:00').getDay()+6)%7,start=shift(today,-weekday-25*7);let cells='',months='';
 for(let week=0;week<26;week++){const day=shift(start,week*7),date=new Date(day+'T12:00:00');if(week===0||date.getDate()<=7)months+=`<span style="grid-column:${week+1}">${date.toLocaleDateString('fr-FR',{month:'short'}).replace('.','')}</span>`;}
 for(let i=0;i<182;i++){const d=shift(start,i),v=h.logs[d]?.value||0,future=d>today;cells+=`<button class="cell ${v?'filled':''} ${d===today?'today':''} ${future?'future':''}" style="--level:${Math.min(1,.28+.72*v/h.goal)}" data-log="${esc(h.id)}" data-date="${d}"  title="${d} : ${v}/${h.goal}" aria-label="${esc(h.name)} ${d} : ${v}/${h.goal}"></button>`;}
 return `<div class="heat-wrap"><div class="heat-months">${months}</div><div class="heat-body"><div class="heat-days"><span></span><span>Mar</span><span></span><span>Jeu</span><span></span><span>Sam</span><span></span></div><div class="heat">${cells}</div></div></div>`;
}
function monthGrid(h){const start=month+'-01',offset=(new Date(start+'T12:00:00').getDay()+6)%7,num=new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate();return `<div class="month-grid">${['L','M','M','J','V','S','D'].map(d=>`<small>${d}</small>`).join('')}${'<span></span>'.repeat(offset)}${Array.from({length:num},(_,i)=>{const d=month+'-'+String(i+1).padStart(2,'0');return `<button class="${complete(h,d)?'filled':''}" data-log="${esc(h.id)}" data-date="${d}" >${i+1}</button>`;}).join('')}</div>`;}
function habitCard(h,detailed=false){const done=complete(h,selectedDate),value=h.logs[selectedDate]?.value||0,progress=Math.min(1,value/h.goal);return `<article class="habit ${detailed?'habit-history':'habit-simple'}" style="--c:${h.color}"><div class="habit-head"><button class="habit-icon" data-edit="${esc(h.id)}" aria-label="Personnaliser ${esc(h.name)}">${icon(h.icon)}</button><div class="habit-title"><button data-detail="${esc(h.id)}"><h3>${esc(h.name)}</h3></button><p>${esc(!detailed&&(h.type==='count'||h.type==='measure')?value+' / '+h.goal+' '+(h.unit||'fois'):h.description||'')}</p></div><button class="check ${done?'done':''} ${h.type==='count'||h.type==='measure'?'counter':''}" style="--progress:${progress*100}%" data-check="${esc(h.id)}" aria-label="${done?'Annuler la validation de':'Valider'} ${esc(h.name)}" aria-pressed="${done}" ${!h.days.includes(new Date(selectedDate+'T12:00:00').getDay())||h.archived?'disabled':''}>${icon(done?'check':h.type==='count'||h.type==='measure'?'plus':'check')}</button></div>${detailed?(state.settings.view==='month'?monthGrid(h):grid(h)):''}${detailed?`<div class="habit-foot"><div class="habit-badges"><span class="habit-badge">${icon('flame')}${streak(h)}</span><span class="habit-badge">${icon('target')}${h.days.length===7?'Chaque jour':h.days.length+' / semaine'}</span>${h.type==='count'||h.type==='measure'?`<span class="habit-progress">${value} / ${h.goal} ${esc(h.unit||'fois')}</span>`:''}</div>${h.archived?`<button class="danger delete-archived" data-delete-habit="${esc(h.id)}" aria-label="Supprimer ${esc(h.name)}">Supprimer</button>`:''}<button class="habit-more" data-edit="${esc(h.id)}" aria-label="Modifier ${esc(h.name)}">•••</button></div>`:''}${detailed?habitReport(h):''}</article>`;}
function habitReport(h){
 const report=stats(h),year=key().slice(0,4);
 return `<details class="habit-report"><summary>Bilan</summary><div class="habit-report-metrics"><div><small>Réussite</small><strong>${report.rate}%</strong></div><div><small>Meilleure série</small><strong>${report.best} jours</strong></div><div><small>Validations</small><strong>${report.total}</strong></div></div><p class="help">Validations mensuelles · ${year}</p><div class="bars">${Array.from({length:12},(_,m)=>{const prefix=year+'-'+String(m+1).padStart(2,'0'),n=Object.keys(h.logs).filter(d=>d.startsWith(prefix)&&complete(h,d)).length;return `<div style="height:${n/31*100}%" title="${n} validations"><span>${['J','F','M','A','M','J','J','A','S','O','N','D'][m]}</span></div>`;}).join('')}</div></details>`;
}
function habitCategories(habits){
 const categories=['Toutes',...new Set(habits.map(h=>h.category).filter(Boolean))];
 if(!categories.includes(category))category='Toutes';
 if(categories.length===1)return '';
 return `<div class="filters">${categories.map(c=>`<button class="chip ${c===category?'active':''}" data-cat="${esc(c)}" aria-pressed="${c===category}">${esc(c)}</button>`).join('')}</div>`;
}
const starterHabits = [
 {name:'Boire de l’eau', icon:'drop', color:'#2379c4', category:'Bien-être', type:'count', goal:8, unit:'verres'},
 {name:'Marcher', icon:'activity', color:'#218459', category:'Mouvement', type:'boolean', goal:1, unit:'fois', description:'20 min de marche'},
 {name:'Lire', icon:'book', color:'#7755b9', category:'Concentration', type:'boolean', goal:1, unit:'fois', description:'10 min de lecture'},
 {name:'Méditer', icon:'sun', color:'#a45c1d', category:'Bien-être', type:'boolean', goal:1, unit:'fois', description:'5 min de méditation'},
 {name:'S’étirer', icon:'activity', color:'#ae4b76', category:'Mouvement', type:'boolean', goal:1, unit:'fois', description:'5 min d’étirements'},
 {name:'Tenir un journal', icon:'pen', color:'#5965c2', category:'Concentration', type:'boolean', goal:1, unit:'fois', description:'Écrire quelques lignes'},
 {name:'Se coucher à l’heure', icon:'moon', color:'#5f57bc', category:'Bien-être', type:'boolean', goal:1, unit:'fois', description:'Respecter mon heure de coucher'},
 {name:'Faire une séance de sport', icon:'flame', color:'#ad542f', category:'Mouvement', type:'boolean', goal:1, unit:'fois', description:'3 jours par semaine', days:[1,3,5]},
 {name:'Apprendre une langue', icon:'book', color:'#187989', category:'Concentration', type:'boolean', goal:1, unit:'fois', description:'10 min de pratique'},
 {name:'Sortir prendre l’air', icon:'sun', color:'#82701f', category:'Bien-être', type:'boolean', goal:1, unit:'fois', description:'Passer un moment dehors'},
 {name:'Faire une pause active', icon:'heart', color:'#a54b72', category:'Mouvement', type:'count', goal:3, unit:'pauses'},
 {name:'Travailler sans distraction', icon:'target', color:'#6551c1', category:'Concentration', type:'boolean', goal:1, unit:'fois', description:'25 min de concentration'},
];
function hasStarter(starter){
 const name=starter.name.toLocaleLowerCase('fr');
 return state.habits.some(h=>!h.archived&&h.name.trim().toLocaleLowerCase('fr')===name);
}
function starterButton(starter){
 const added=hasStarter(starter);
 const goal=starter.type==='count'?`${starter.goal} ${starter.unit} par jour`:starter.description;
 return `<button class="starter-button" data-starter="${starterHabits.indexOf(starter)}" ${added?'disabled':''}
   aria-label="${added?'Déjà ajoutée : ':'Ajouter : '}${esc(starter.name)}"
   style="--c:${starter.color}">
   <span class="starter-icon">${icon(starter.icon)}</span>
   <span class="starter-label"><strong>${esc(starter.name)}</strong><small>${esc(goal)}</small></span>
   <span class="starter-action">${icon(added?'check':'plus')}</span></button>`;
}
function starterCatalog(){
 const sections=['Bien-être','Mouvement','Concentration'].map(group=>`
  <section><h3>${group}</h3><div class="starter-grid">${starterHabits.filter(h=>h.category===group).map(starterButton).join('')}</div></section>`);
 dialog(`<div class="starter-catalog">${dialogHead('Modèles d’habitudes')}<button type="button" class="secondary" id="custom-habit">Créer sur mesure</button>${sections.join('')}</div>`);
}
function addStarter(starter){
 if(!starter||hasStarter(starter))return;
 if(state.habits.length>=1000)return toast('Limite de 1 000 habitudes atteinte.');
 const {days:plannedDays=[0,1,2,3,4,5,6],...fields}=starter;
 state.habits.push({description:'',...fields,days:[...plannedDays],id:uid(),created:key(),logs:{},reminders:[],archived:false});
 selectedDate=key();
 category='Toutes';
 const modal=$('#modal');
 save();
 const button=modal.querySelector(`[data-starter="${starterHabits.indexOf(starter)}"]`);
 const next=[...modal.querySelectorAll('[data-starter]:enabled')].find(el=>el!==button);
 button.outerHTML=starterButton(starter);
 (next||modal.querySelector('[data-close]')).focus();
 toast(`${starter.name} · ajoutée`);
}
const longDate=new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long'});
const weekDay=new Intl.DateTimeFormat('fr-FR',{weekday:'short'});
function dayOverview(habits, progress){
 const {done,total,percent}=progress;
 const ring=percent??0,finished=total>0&&done===total;
 const monday=shift(selectedDate,-((new Date(selectedDate+'T12:00:00').getDay()+6)%7));
 const today=key();
 const week=Array.from({length:7},(_,i)=>{
   const day=shift(monday,i);
   if(day.length!==10||day<'2000-01-01')return '<span aria-hidden="true"></span>';
   const date=new Date(day+'T12:00:00'),dayProgress=dailyProgress(habits,day);
   const status=dayProgress.total?` · ${dayProgress.done} sur ${dayProgress.total} validées`:'';
   return `<button class="week-day ${dayProgress.total&&dayProgress.done===dayProgress.total?'week-complete':''}" data-home-date="${day}"
     aria-pressed="${day===selectedDate}" ${day===today?'aria-current="date"':''}
     aria-label="${longDate.format(date)}${status}">
     <span>${weekDay.format(date).replace('.','')}</span><strong>${date.getDate()}</strong><i aria-hidden="true"></i></button>`;
 }).join('');
 return `<section class="day-overview" aria-labelledby="day-overview-title">
  <div class="day-overview-content">
   <div><h2 id="day-overview-title">Progression du jour</h2>
    <p class="day-count"><strong>${done}<span> / ${total}</span></strong><small>habitudes validées</small></p>
   </div>
   <div class="day-ring ${finished?'day-ring-complete':''}" style="--progress:${ring}%" aria-hidden="true">
    <span>${finished?icon('check'):`${ring}<small>%</small>`}</span>
   </div>
  </div>
  <div class="week-panel"><div class="week-controls">
    <div class="overview-date"><label class="sr-only" for="selected-date">Choisir une date</label><input type="date" id="selected-date" min="2000-01-01" max="9999-12-31" value="${selectedDate}"></div>
    ${selectedDate!==today?'<button class="week-today" id="habit-today">Aujourd’hui</button>':''}
   </div><div class="week-strip" role="group" aria-label="Jours de la semaine">${week}</div>
  </div>
 </section>`;
}
function habitsPage(){
 const habits=state.habits.filter(h=>!h.archived);
 const categories=habitCategories(habits);
 const matching=habits.filter(h=>category==='Toutes'||h.category===category);
 const planned=matching.filter(h=>scheduled(h,selectedDate));
 const other=matching.filter(h=>!scheduled(h,selectedDate));
 const date=longDate.format(new Date(selectedDate+'T12:00:00'));
 const routine=`<section class="home-routine" aria-labelledby="routine-title">
  <div class="home-section-heading"><h2 id="routine-title">Ma routine</h2><span>${planned.length} prévue${planned.length===1?'':'s'}</span></div>
  ${categories?`<div class="toolbar">${categories}</div>`:''}
  <div class="cards habit-list home-habit-list">${planned.map(h=>habitCard(h)).join('')||`
   <div class="empty routine-empty"><span class="routine-icon">${icon('target')}</span>
    <h3>${habits.length?'Aucune habitude prévue':'Aucune habitude'}</h3>
   </div>`}</div>
  ${other.length?`<details class="other-habits"><summary>Autres habitudes <span>${other.length}</span></summary><div class="cards habit-list home-habit-list">${other.map(h=>habitCard(h)).join('')}</div></details>`:''}
 </section>`;
 return `<div class="home-habits">
  <header class="habits-header home-header">
   <div><p class="date-label">${date}</p><h1>Mes habitudes</h1></div>
   <button class="primary home-add" id="new-habit" aria-label="Nouvelle habitude">${icon('plus')}<span>Nouvelle habitude</span></button>
  </header>
  ${dayOverview(habits,dailyProgress(habits,selectedDate))}
  ${routine}
 </div>`;
}
function folderOptions(selected='',excluded=new Set()){return orderedFolders(state.folders).filter(f=>!excluded.has(f.id)).map(f=>`<option value="${esc(f.id)}" ${f.id===selected?'selected':''}>${esc(f.id?folderPath(state.folders,f.id):'Sans dossier')}</option>`).join('');}
function taskDueLabel(due){return !due?'Sans date':due===key()?'Aujourd’hui':due===shift(key(),1)?'Demain':new Date(due+'T12:00:00').toLocaleDateString('fr-FR',{day:'numeric',month:'short',...(due.slice(0,4)!==key().slice(0,4)?{year:'numeric'}:{})});}
function taskCard(t,showFolder=false){
 const overdue=!t.done&&t.due&&t.due<key(),subtasks=t.subtasks||[];
 const folder=showFolder&&taskFolder(t);
 const metadata=[
  t.due&&(overdue||t.done)?`<span class="task-due ${overdue?'overdue':''}">${taskDueLabel(t.due)}</span>`:'',
  folder?`<span class="task-folder-label">${esc(folderPath(state.folders,folder))}</span>`:'',
  t.reminderAt&&!t.done?`<span class="task-reminder" title="Rappel">${icon('bell')}<span class="sr-only">Rappel </span>${new Date(t.reminderAt).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</span>`:'',
  t.priority==='Haute'?'<span class="task-priority">Priorité haute</span>':'',
  t.repeat==='daily'?'<span>Chaque jour</span>':'',
 ].filter(Boolean);
 return `<article class="task ${t.done?'done':''}" data-task-card="${esc(t.id)}">
 <label class="task-check"><input type="checkbox" data-task="${esc(t.id)}" aria-label="${t.done?'Rouvrir':'Terminer'} ${esc(t.name)}" ${t.done?'checked':''}></label>
 <div class="task-body"><button class="task-name" data-taskedit="${esc(t.id)}" aria-label="Modifier ${esc(t.name)}">${esc(t.name)}</button>
 ${metadata.length?`<div class="task-meta">${metadata.join('')}</div>`:''}
 ${subtasks.length?`<details class="task-subtasks" data-task-disclosure="${esc(t.id)}" ${taskDisclosures.has(t.id)?'open':''}><summary>${subtasks.filter(sub=>sub.done).length}/${subtasks.length} sous-tâches</summary>${subtasks.map((sub,i)=>`<label class="${sub.done?'subtask-done':''}"><input type="checkbox" data-sub="${esc(t.id)}" data-index="${i}" ${sub.done?'checked':''}>${esc(sub.name)}</label>`).join('')}</details>`:''}</div></article>`;
}
function scopedTasks(){return state.settings.taskView!=='folders'?state.tasks:state.tasks.filter(t=>taskFolder(t)===(state.settings.taskFolder||''));}
function visibleTasks(){return filterTasks(scopedTasks(),{query:taskQuery,filter:taskFilter,today:key(),folders:state.folders});}
function taskList(tasks,agenda=false){
 const active=sortTasks(tasks.filter(t=>!t.done)),done=sortTasks(tasks.filter(t=>t.done));let html='';
 const groups=new Map();
 for(const task of active){const group=task.due&&task.due<key()?'overdue':task.due||'undated';if(!groups.has(group))groups.set(group,[]);groups.get(group).push(task);}
 for(const [group,items]of groups){
  const label=group==='overdue'?'En retard':group==='undated'?'Sans échéance':taskDueLabel(group);
  html+=`<section class="task-date-group"><h3 class="agenda-date ${group==='overdue'?'overdue':''}">${label}</h3><div class="task-lines">${items.map(t=>taskCard(t,agenda)).join('')}</div></section>`;
 }
 if(!active.length)html=done.length&&taskQuery?'':taskQuery||taskFilter!=='all'?`<div class="empty task-empty"><p>Aucun résultat</p><button id="clear-task-filters">Effacer la recherche et les filtres</button></div>`:`<div class="empty task-empty"><p>${done.length?'Tout est terminé':'Aucune tâche'}</p></div>`;
 if(done.length)html+=`<details class="completed-tasks" data-task-disclosure="completed" data-search-open="${!!taskQuery}" ${taskQuery||taskDisclosures.has('completed')?'open':''}><summary>Terminées <span>${done.length}</span></summary><div class="task-lines">${done.map(t=>taskCard(t,agenda)).join('')}</div></details>`;
 return html;
}
function taskFolderPicker(){
 const all=state.settings.taskView!=='folders';
 const selected=state.settings.taskFolder||'';
 const folders=orderedFolders(state.folders).map(f=>`
  <button data-pick-folder="${esc(f.id)}" ${!all&&selected===f.id?'class="selected" aria-current="true"':''}>
   ${icon('folder')}<span>${esc(f.id?folderPath(state.folders,f.id):f.name)}</span>
  </button>`).join('');
 dialog(`${dialogHead('Dossiers')}
  <div class="folder-picker">
   <button id="task-all" ${all?'class="selected" aria-current="true"':''}>${icon('list')}<span>Toutes les tâches</span></button>
   ${folders}
  </div>
  <div class="task-folder-actions">
   <button class="secondary" id="new-folder">Nouveau dossier</button>
   ${!all&&selected?`<button class="secondary" data-folder-edit="${esc(selected)}">Modifier le dossier actuel</button>`:''}
  </div>`);
}
const taskFilters=[['all','Toutes'],['today','Aujourd’hui'],['overdue','En retard']];
function tasksPage(){
 const all=state.settings.taskView!=='folders';
 let selected=state.settings.taskFolder||'';
 if(selected&&!state.folders.some(f=>f.id===selected))selected=state.settings.taskFolder='';
 const filtered=taskFilter!=='all'||Boolean(taskQuery.trim());
 return `<div class="tasks-workspace">
  <header class="habits-header tasks-heading">
   <div><h1>Tâches</h1>
    ${all?'':`<button class="task-scope" data-open-task-folders>${esc(folderPath(state.folders,selected))}${icon('down')}</button>`}
   </div>
   <button type="button" class="task-control task-tools-toggle" id="task-tools-toggle"
    aria-label="Recherche, filtres et dossiers" aria-controls="task-tools" aria-expanded="${taskToolsOpen}" data-filtered="${filtered}">${icon('more')}</button>
  </header>
  <section class="task-tools" id="task-tools" aria-label="Options de la liste" ${taskToolsOpen?'':'hidden'}>
   <div class="task-search">${icon('search')}<input type="search" id="task-search" placeholder="Rechercher" aria-label="Rechercher une tâche, une sous-tâche ou un dossier" value="${esc(taskQuery)}" autocomplete="off"></div>
   <div class="task-filters" role="group" aria-label="Échéance des tâches">
    ${taskFilters.map(([value,label])=>`<button data-task-filter="${value}" aria-pressed="${taskFilter===value}">${label}</button>`).join('')}
   </div>
   <div class="task-tools-actions">
    <button data-open-task-folders>${icon('folder')} Dossiers</button>
    <button id="new-task">${icon('plus')} Création détaillée</button>
   </div>
  </section>
  <form id="quick-task-form" class="quick-task">
   <div class="quick-task-entry">
    <label class="sr-only" for="quick-task-name">Nom de la tâche</label>
    <input id="quick-task-name" name="name" required maxlength="150" placeholder="Ajouter une tâche…" autocomplete="off">
    <button type="button" class="task-control quick-task-expand" id="quick-task-options-toggle" aria-label="Dossier et échéance" aria-controls="quick-task-options" aria-expanded="${taskQuickOptions}">${icon('calendar')}</button>
    <button class="task-control quick-task-add" aria-label="Ajouter la tâche">${icon('plus')}</button>
   </div>
   <div class="quick-task-options" id="quick-task-options" ${taskQuickOptions?'':'hidden'}>
    <label>Dossier<select name="folderId">${folderOptions(all?'':selected)}</select></label>
    <label>Échéance<input type="date" name="due" value="${taskFilter==='today'?key():''}"></label>
   </div>
  </form>
  <section id="task-board" tabindex="0" aria-label="${all?'Toutes les tâches par échéance':esc(folderPath(state.folders,selected))}">
   <div id="task-results" aria-live="polite">${taskList(visibleTasks(),all)}</div>
  </section>
 </div>`;
}
function changeFolder(step){
 const folders=orderedFolders(state.folders),index=folders.findIndex(f=>f.id===(state.settings.taskFolder||''));
 const next=folders[index+step];
 if(!next)return;
 const restoreFocus=document.activeElement?.id==='task-board';
 state.settings.taskFolder=next.id;
 save();
 if(restoreFocus)$('#task-board').focus({preventScroll:true});
}
function folderForm(id){const f=state.folders.find(f=>f.id===id)||{name:'',parentId:state.settings.taskView!=='folders'?'':state.settings.taskFolder||''};dialog(`<form id="folder-form" data-id="${esc(id||'')}">${dialogHead(id?'Modifier le dossier':'Nouveau dossier')}<label>Nom</label><input name="name" required maxlength="60" value="${esc(f.name)}" autofocus><label>Dossier parent</label><select name="parentId"><option value="">Aucun</option>${folderOptions(f.parentId||'',id?folderDescendants(state.folders,id):new Set()).replace(/<option value=""[^>]*>Sans dossier<\/option>/,'')}</select><div class="actions">${id?`<button type="button" class="danger" data-delete-folder="${esc(id)}">Supprimer</button>`:''}<button class="primary">Enregistrer</button></div></form>`);}
function statsViewSwitch(){return `<div class="stats-view-switch" role="group" aria-label="Vue des statistiques"><button data-stats-view="progress" class="${statsMode==='progress'?'active':''}" aria-pressed="${statsMode==='progress'}">${icon('activity')}Progression</button><button data-stats-view="heatmaps" class="${statsMode==='heatmaps'?'active':''}" aria-pressed="${statsMode==='heatmaps'}">${icon('calendar')}Heatmaps</button></div>`;}
function progressChart(series){
 const left=42,top=16,width=302,height=150,step=width/Math.max(1,series.length-1);let paths=[],segment=[];
 series.forEach((day,i)=>{if(day.percent===null){if(segment.length)paths.push(segment.join(' '));segment=[];}else segment.push(`${left+i*step},${top+height-day.percent/100*height}`);});if(segment.length)paths.push(segment.join(' '));
 const labels=[0,Math.floor((series.length-1)/2),series.length-1];
 return `<svg class="progress-chart" viewBox="0 0 360 216" role="img" aria-label="Pourcentage quotidien d’habitudes validées sur ${statsDays} jours"><title>Taux de réussite quotidien de 0 à 100 %. Les jours sans habitude prévue n’ont pas de point.</title>${[0,25,50,75,100].map(value=>{const y=top+height-value/100*height;return `<line x1="${left}" y1="${y}" x2="${left+width}" y2="${y}" class="chart-grid"/><text x="${left-9}" y="${y+4}" text-anchor="end">${value}%</text>`;}).join('')}${paths.map(points=>`<polyline points="${points}" class="chart-line"/>`).join('')}${series.map((day,i)=>day.percent===null?'':`<circle cx="${left+i*step}" cy="${top+height-day.percent/100*height}" r="${series.length>30?2.5:4}" class="chart-point"><title>${new Date(day.date+'T12:00:00').toLocaleDateString('fr-FR')} : ${day.percent}% (${day.done}/${day.total})</title></circle>`).join('')}${labels.map(i=>`<text x="${left+i*step}" y="202" text-anchor="${i===0?'start':i===series.length-1?'end':'middle'}">${new Date(series[i].date+'T12:00:00').toLocaleDateString('fr-FR',{day:'numeric',month:'short'})}</text>`).join('')}</svg>`;
}
function progressStatsPage(){
 const habits=state.habits.filter(h=>!h.archived),categories=habitCategories(habits),matching=habits.filter(h=>category==='Toutes'||h.category===category),series=progressSeries(matching,statsDays),summary=progressSummary(series);
 return `<div class="habit-stats"><header class="habits-header"><h1>Statistiques</h1></header>${statsViewSwitch()}<div class="toolbar">${categories}</div><div class="stats-period" role="group" aria-label="Période des statistiques">${[7,30,90].map(days=>`<button data-stats-days="${days}" class="${statsDays===days?'active':''}" aria-pressed="${statsDays===days}">${days} jours</button>`).join('')}</div>
 <section class="progress-panel"><div class="progress-panel-heading"><div><p class="date-label">Taux de réussite</p><strong class="progress-score">${summary.percent===null?'—':summary.percent+'<span>%</span>'}</strong></div><span class="progress-total">${summary.done} / ${summary.total}<small>habitudes validées</small></span></div>${progressChart(series)}<details class="progress-data"><summary>Détail par jour</summary><table><thead><tr><th scope="col">Jour</th><th scope="col">Validations</th><th scope="col">Réussite</th></tr></thead><tbody>${series.toReversed().map(day=>`<tr><th scope="row">${new Date(day.date+'T12:00:00').toLocaleDateString('fr-FR',{day:'numeric',month:'short'})}</th><td>${day.done} / ${day.total}</td><td>${day.percent===null?'Non prévu':day.percent+' %'}</td></tr>`).join('')}</tbody></table></details><p class="chart-note">${summary.total?'Jours sans habitude prévue exclus · Aujourd’hui inclus':'Aucune habitude prévue sur cette période'}</p></section>
 <div class="progress-highlights"><div><strong>${summary.perfectDays}</strong><span>jours à 100 %</span></div><div><strong>${series.at(-1).percent===null?'—':series.at(-1).percent+' %'}</strong><span>aujourd’hui</span></div></div>
 <section class="habit-rates"><h2>Par habitude</h2>${matching.map(h=>{const result=progressSummary(progressSeries([h],statsDays));return `<article class="habit-rate" style="--c:${h.color}"><div class="habit-rate-title">${icon(h.icon)}<span>${esc(h.name)}</span><strong>${result.percent===null?'—':result.percent+' %'}</strong></div><div class="habit-rate-track" role="progressbar" aria-label="Réussite de ${esc(h.name)}" aria-valuemin="0" aria-valuemax="100" ${result.percent===null?'aria-valuetext="Aucun jour prévu"':`aria-valuenow="${result.percent}"`}><i style="width:${result.percent||0}%"></i></div><small>${result.done} / ${result.total} validations</small></article>`;}).join('')||'<div class="empty">Aucune habitude</div>'}</section></div>`;
}
function statsPage(){
 if(statsMode==='progress')return progressStatsPage();
 const habits=active(),categories=habitCategories(habits),matching=habits.filter(h=>category==='Toutes'||h.category===category);
 return `<div class="habit-stats"><header class="habits-header"><h1>${archive?'Archives':'Statistiques'}</h1><button class="add-habit" id="new-habit" aria-label="Créer une habitude">${icon('plus')}</button></header>${statsViewSwitch()}${archive?'':metrics()}
 <div class="toolbar">${categories}<details class="display-options"><summary aria-label="Options de l’historique">•••</summary><div class="display-menu"><button class="secondary" id="archives">${archive?'Habitudes actives':'Archives'}</button><label for="selected-date">Jour à valider</label><input type="date" id="selected-date" min="2000-01-01" max="9999-12-31" value="${selectedDate}"></div></details></div>
 <div class="history-views"><div class="views" role="group" aria-label="Vue de l’historique">${[['cards','Grilles'],['compact','Liste'],['month','Mois']].map(([view,label])=>`<button data-view="${view}" class="${(state.settings.view||'cards')===view?'active':''}" aria-pressed="${(state.settings.view||'cards')===view}">${label}</button>`).join('')}</div>${state.settings.view==='month'?`<label class="history-month"><span class="sr-only">Mois affiché</span><input type="month" id="month" value="${month}"></label>`:''}</div>
 ${selectedDate!==key()?`<p class="help history-selected-day">Validation du ${new Date(selectedDate+'T12:00:00').toLocaleDateString('fr-FR')}</p>`:''}<div class="cards habit-list ${state.settings.view==='compact'?'compact':''}">${matching.map(h=>habitCard(h,true)).join('')||`<div class="empty"><h2>${archive?'Aucune archive':'Aucune habitude'}</h2></div>`}</div></div>`;
}
function settingsPage(){return heading('Réglages')+`<div class="settings"><section><h2>Appareils</h2><p id="task-sync-status">${esc(taskSync.status)}</p><div class="row"><button class="primary" id="pair-tasks">Associer un appareil</button><button class="secondary" id="join-tasks">Saisir un code</button>${taskSync.enabled?'<button class="secondary" id="refresh-tasks">Synchroniser</button>':''}</div>${taskSync.enabled?'<button class="sync-disconnect" id="disconnect-tasks">Dissocier cet appareil</button>':''}</section><section><h2>Apparence</h2><label for="theme">Thème</label><select id="theme"><option value="dark" ${state.settings.theme==='dark'?'selected':''}>Sombre</option><option value="light" ${state.settings.theme==='light'?'selected':''}>Clair</option></select></section><section><h2>Notifications</h2><p>Sur iPhone, installe l’app sur l’écran d’accueil avant d’activer les notifications.</p><p class="help" id="push-status">${localStorage.getItem('push-enabled')?'Activées':'Désactivées'}</p><div class="row"><button class="primary" id="enable-push">Activer les notifications</button><button class="secondary" id="test-push">Tester</button><button class="secondary" id="disable-push">Désactiver</button></div></section><section><h2>Sauvegarde & transfert</h2><p>L’import remplace les données actuelles. Habitudes et tâches synchronisées entre appareils associés.</p><div class="row"><button class="secondary" id="export">↓ Exporter en JSON</button><button class="secondary" id="import">↑ Importer</button></div><input type="file" id="import-file" accept="application/json" hidden></section></div>`;}
function rememberTaskDisclosures(){document.querySelectorAll('[data-task-disclosure]').forEach(el=>{if(el.dataset.searchOpen==='true')return;if(el.open)taskDisclosures.add(el.dataset.taskDisclosure);else taskDisclosures.delete(el.dataset.taskDisclosure);});}
function render(){
 const previousRing=$('.home-habits .day-ring');
 const previousProgress=previousRing&&getComputedStyle(previousRing).getPropertyValue('--progress');
 const previousDay=$('.home-habits #selected-date')?.defaultValue;
 rememberTaskDisclosures();document.body.classList.toggle('light',state.settings.theme==='light');document.querySelector('meta[name=theme-color]').content=state.settings.theme==='light'?'#edeef8':'#131325';document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]').content=state.settings.theme==='light'?'default':'black-translucent';document.querySelectorAll('nav button').forEach(b=>{b.classList.toggle('active',b.dataset.page===page);if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});$('#main').innerHTML=({habits:habitsPage,tasks:tasksPage,stats:statsPage,settings:settingsPage}[page])();
 const ring=$('.home-habits .day-ring');
 if(previousProgress&&ring&&selectedDate===previousDay&&!reducedMotion.matches){
   const to=ring.style.getPropertyValue('--progress');
   if(previousProgress!==to)ring.animate([{'--progress':previousProgress},{'--progress':to}],{duration:420,easing:'cubic-bezier(.2,.75,.23,1)'});
 }
}
function dialog(html){
 const modal=$('#modal');
 modal.innerHTML=html;
 modal.setAttribute('aria-labelledby','modal-title');
 if(modal.open)modal.querySelector('[data-close]').focus();
 else modal.showModal();
}
const dialogHead=t=>`<div class="dialog-head"><h2 id="modal-title">${t}</h2><button type="button" data-close aria-label="Fermer">×</button></div>`;
function habitForm(id){const h=state.habits.find(h=>h.id===id)||{name:'',icon:'heart',color:'#30cfa0',category:'Personnel',type:'boolean',goal:1,unit:'fois',days:[0,1,2,3,4,5,6],reminders:[]};dialog(`<form id="habit-form" data-id="${esc(id||'')}">${dialogHead(id?'Modifier l’habitude':'Nouvelle habitude')}${id?'':'<button class="secondary" id="starter-catalog" type="button">Choisir un modèle</button>'}<label>Nom</label><input name="name" required maxlength="80" value="${esc(h.name)}" placeholder="Lire quelques pages"><label>Description</label><input name="description" maxlength="150" value="${esc(h.description||'')}" placeholder="Facultatif"><label>Icône</label><div class="icon-picker">${['heart','activity','book','pen','laptop','drop','sun','moon','target','flame'].map(i=>`<button type="button" data-pick-icon="${i}" class="${h.icon===i?'active':''}" aria-label="Icône ${i}">${icon(i)}</button>`).join('')}</div><label>Couleurs</label><div class="color-picker">${['#30cfa0','#f47794','#28c9bb','#6aabef','#bd91f4','#f4b46e','#e3d36c','#e7edf0'].map(c=>`<button type="button" data-pick-color="${c}" style="--swatch:${c}" aria-label="Couleur ${c}"></button>`).join('')}</div><div class="row"><div><label>Symbole ou emoji personnalisé</label><input name="icon" maxlength="12" value="${esc(h.icon)}"></div><div><label>Couleur</label><input name="color" type="color" value="${h.color}"></div></div><label>Catégorie</label><input name="category" maxlength="40" value="${esc(h.category)}"><label>Type</label><select name="type">${[['boolean','Oui / Non'],['count','Compteur'],['measure','Mesure'],['quit','Arrêter une habitude (jour sans écart)']].map(([v,t])=>`<option value="${v}" ${h.type===v?'selected':''}>${t}</option>`).join('')}</select><div class="row"><div><label>Objectif quotidien</label><input type="number" name="goal" min="0.01" max="1000000" step="any" required value="${h.goal}"></div><div><label>Unité</label><input name="unit" maxlength="20" value="${esc(h.unit)}"></div></div><label>Jours prévus</label><div class="days">${[1,2,3,4,5,6,0].map(d=>`<button type="button" data-day="${d}" class="${h.days.includes(d)?'active':''}">${days[d]}</button>`).join('')}</div><label>Rappels (jusqu’à 3)</label><div class="row reminder-inputs">${[0,1,2].map(i=>`<input type="time" name="reminder${i}" aria-label="Rappel ${i+1}" value="${h.reminders[i]||''}">`).join('')}</div><p class="help">Les rappels ne seront envoyés qu’après activation dans Réglages.</p><div class="actions">${id?`<button type="button" class="secondary" data-archive="${id}">${h.archived?'Restaurer':'Archiver'}</button>`:''}${id&&h.archived?`<button type="button" class="danger" data-delete-habit="${esc(id)}">Supprimer</button>`:''}<button class="primary" type="submit">Enregistrer</button></div></form>`);}
function logForm(id,date){const h=state.habits.find(h=>h.id===id),log=h.logs[date]||{value:0,note:''};dialog(`<form id="log-form" data-id="${esc(id)}" data-date="${date}">${dialogHead(icon(h.icon)+' '+esc(h.name))}<label>Jour</label><input id="log-date" type="date" min="2000-01-01" value="${date}" required><p class="help">Objectif : ${h.goal} ${esc(h.unit)}</p><label>Valeur ${h.type==='quit'?'(1 = journée sans écart)':''}</label><input name="value" type="number" min="0" max="1000000" step="any" required value="${log.value}"><label>Note du jour</label><textarea name="note" maxlength="2000" rows="3">${esc(log.note)}</textarea><div class="actions"><button type="button" class="secondary" data-edit="${esc(id)}">Modifier l’habitude</button><button class="primary">Enregistrer</button></div></form>`);}
function taskForm(id){const t=state.tasks.find(t=>t.id===id)||{name:'',priority:'Normale',due:'',repeat:'none',subtasks:[],folderId:state.settings.taskView!=='folders'?'':state.settings.taskFolder||''};dialog(`<form id="task-form" data-id="${esc(id||'')}">${dialogHead(id?'Modifier la tâche':'Nouvelle tâche')}<label for="task-name">Nom</label><input id="task-name" name="name" required maxlength="150" value="${esc(t.name)}"><label for="task-folderId">Dossier</label><select id="task-folderId" name="folderId">${folderOptions(taskFolder(t))}</select><label for="task-due">Échéance</label><input type="date" id="task-due" name="due" value="${esc(t.due)}"><label for="task-reminderAt">Rappel</label><input type="datetime-local" id="task-reminderAt" name="reminderAt" value="${localReminderValue(t.reminderAt)}">${!localStorage.getItem('push-enabled')?'<p class="help">Active les notifications sur l’appareil qui doit recevoir le rappel.</p>':''}<details class="task-advanced" ${t.priority==='Haute'||t.priority==='Basse'||t.repeat==='daily'||t.subtasks.length?'open':''}><summary>Priorité, récurrence et sous-tâches</summary><div class="row"><div><label for="task-priority">Priorité</label><select id="task-priority" name="priority">${['Basse','Normale','Haute'].map(p=>`<option ${p===t.priority?'selected':''}>${p}</option>`).join('')}</select></div><div><label for="task-repeat">Récurrence</label><select id="task-repeat" name="repeat"><option value="none">Aucune</option><option value="daily" ${t.repeat==='daily'?'selected':''}>Quotidienne</option></select></div></div><label for="task-subtasks">Sous-tâches (une par ligne)</label><textarea id="task-subtasks" name="subtasks" rows="4">${esc(t.subtasks.map(s=>s.name).join('\n'))}</textarea></details><div class="actions">${id?`<button type="button" class="danger" data-delete-task="${esc(id)}">Supprimer</button>`:''}<button class="primary">Enregistrer</button></div></form>`);}
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;try{
if(b.id==='starter-catalog'){starterCatalog();return;}
if(d.starter!==undefined){addStarter(starterHabits[Number(d.starter)]);return;}
if(d.homeDate){
 selectedDate=d.homeDate;
 render();
 document.querySelector(`[data-home-date="${selectedDate}"]`)?.focus({preventScroll:true});
 return;
}
if(d.statsView){statsMode=d.statsView;render();}if(d.statsDays){statsDays=Number(d.statsDays);render();}if(d.pickIcon){const f=b.closest('form');f.elements.icon.value=d.pickIcon;f.querySelectorAll('[data-pick-icon]').forEach(x=>x.classList.toggle('active',x===b));}if(d.pickColor){b.closest('form').elements.color.value=d.pickColor;}if(d.page)navigate(d.page);if(b.id==='new-habit'||b.id==='custom-habit')habitForm();if(d.edit){$('#modal').close();habitForm(d.edit);}if(d.detail)logForm(d.detail,selectedDate);if(d.close!==undefined)$('#modal').close();if(d.day)b.classList.toggle('active');if(d.cat){category=d.cat;render();}if(d.view){state.settings.view=d.view;save();}if(b.id==='habit-today'){selectedDate=key();render();}if(b.id==='archives'){archive=!archive;category='Toutes';render();}
if(d.check){const h=state.habits.find(h=>h.id===d.check);if(h.type!=='measure'&&selectedDate<h.created)h.created=selectedDate;if(h.type==='measure')logForm(h.id,selectedDate);else if(h.type==='count'){h.logs[selectedDate]={value:complete(h,selectedDate)?0:Math.min(h.goal,(h.logs[selectedDate]?.value||0)+1),note:h.logs[selectedDate]?.note||''};save({celebrate:selectedDate===key()});}else{h.logs[selectedDate]={value:complete(h,selectedDate)?0:1,note:h.logs[selectedDate]?.note||''};save({celebrate:selectedDate===key()});}}
if(d.deleteHabit){const h=state.habits.find(h=>h.id===d.deleteHabit);if(h?.archived&&confirm('Supprimer définitivement « '+h.name+' » et tout son historique ? La suppression sera synchronisée sur les appareils associés.')){state.habits=state.habits.filter(h=>h.id!==d.deleteHabit);$('#modal').close();save();toast('Habitude supprimée.');}}if(d.log)logForm(d.log,d.date);if(d.archive){state.habits.find(h=>h.id===d.archive).archived=!state.habits.find(h=>h.id===d.archive).archived;$('#modal').close();save();}
if(b.id==='task-tools-toggle'){
 taskToolsOpen=!taskToolsOpen;
 $('#task-tools').hidden=!taskToolsOpen;
 b.setAttribute('aria-expanded',String(taskToolsOpen));
}
if(b.id==='quick-task-options-toggle'){
 taskQuickOptions=!taskQuickOptions;
 $('#quick-task-options').hidden=!taskQuickOptions;
 b.setAttribute('aria-expanded',String(taskQuickOptions));
}
if(d.taskFilter){
 taskFilter=d.taskFilter;
 render();
 document.querySelector('[data-task-filter][aria-pressed=true]').focus({preventScroll:true});
}
if(b.id==='clear-task-filters'){
 taskFilter='all';
 taskQuery='';
 render();
 $('#task-tools-toggle').focus({preventScroll:true});
}
if(d.openTaskFolders!==undefined)taskFolderPicker();
if(d.pickFolder!==undefined||b.id==='task-all'){
 state.settings.taskView=b.id==='task-all'?'all':'folders';
 if(d.pickFolder!==undefined)state.settings.taskFolder=d.pickFolder;
 $('#modal').close();
 save();
 $('#task-tools-toggle').focus({preventScroll:true});
}
if(b.id==='new-folder')folderForm();
if(d.folderEdit)folderForm(d.folderEdit);
if(d.deleteFolder){const folder=state.folders.find(f=>f.id===d.deleteFolder);if(folder&&confirm('Supprimer ce dossier ? Ses tâches et sous-dossiers seront déplacés vers '+folderPath(state.folders,folder.parentId||'')+'.')){state.settings.taskFolder=removeFolder(state,d.deleteFolder);$('#modal').close();save();}}if(b.id==='new-task')taskForm();if(d.taskedit)taskForm(d.taskedit);if(d.deleteTask&&confirm('Supprimer cette tâche ?')){state.tasks=state.tasks.filter(t=>t.id!==d.deleteTask);$('#modal').close();save();}
if(b.id==='pair-tasks'){b.disabled=true;try{const code=await taskSync.pair();await syncPush();dialog(`${dialogHead('Associer un appareil')}<p class="help">Sur l’autre appareil : Réglages → Saisir un code.</p><output class="pair-code">${esc(code.match(/.{4}/g).join(' '))}</output><p class="help">Valable 10 minutes, une seule utilisation.</p>`);render();}finally{b.disabled=false;}}
if(b.id==='join-tasks')dialog(`<form id="join-tasks-form">${dialogHead('Associer cet appareil')}<label>Code de l’autre appareil</label><input name="code" required autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24"><div class="actions"><button class="primary">Associer</button></div></form>`);
if(b.id==='refresh-tasks'){await taskSync.run();toast('Données synchronisées.');}
if(b.id==='disconnect-tasks'){await taskSync.disconnect();await syncPush();render();}
if(b.id==='export'){const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`habits-${key()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}if(b.id==='import')$('#import-file').click();
if(b.id==='enable-push')await enablePush();if(b.id==='test-push'){await api('test',{subscription:await currentSubscription()});toast('Notification de test envoyée.');}if(b.id==='disable-push'){await api('disable',{subscription:await currentSubscription()});const reg=await navigator.serviceWorker.ready;await(await reg.pushManager.getSubscription())?.unsubscribe();localStorage.removeItem('push-enabled');render();toast('Rappels désactivés.');}
}catch(err){toast(err.message||'Une erreur est survenue.');}});
document.addEventListener('input',e=>{if(e.target.id==='task-search'){taskQuery=e.target.value;$('#task-tools-toggle').dataset.filtered=String(taskFilter!=='all'||Boolean(taskQuery.trim()));rememberTaskDisclosures();$('#task-results').innerHTML=taskList(visibleTasks(),state.settings.taskView!=='folders');}});
document.addEventListener('change',async e=>{
  const el = e.target;
  if(el.id==='log-date'){const form=el.closest('form'),h=state.habits.find(h=>h.id===form.dataset.id);if(el.validity.valid&&el.value&&el.value>='2000-01-01'){form.dataset.date=el.value;const log=h.logs[el.value]||{value:0,note:''};form.querySelector('[name=value]').value=log.value;form.querySelector('[name=note]').value=log.note;}return;}if(el.id==='selected-date'&&el.validity.valid){selectedDate=el.value||key();render();}if(el.id==='month'){month=el.value||key().slice(0,7);render();}if(el.id==='theme'){state.settings.theme=el.value;save();}if(el.dataset.task){const t=state.tasks.find(t=>t.id===el.dataset.task);t.done=el.checked;if(t.done&&t.repeat==='daily'){const next=shift(t.due||key(),1);if(!state.tasks.some(x=>x.series=== (t.series||t.id)&&x.due===next)){state.tasks.push({...t,id:uid(),series:t.series||t.id,done:false,due:next,reminderAt:nextTaskReminder(t.reminderAt),subtasks:t.subtasks.map(s=>({...s,done:false}))});}}save();}if(el.dataset.sub){state.tasks.find(t=>t.id===el.dataset.sub).subtasks[Number(el.dataset.index)].done=el.checked;save();}if(el.id==='import-file'&&el.files[0]){try{if(el.files[0].size>10000000)throw Error('Fichier trop volumineux.');const data=JSON.parse(await el.files[0].text());if(!validData(data))throw Error('Sauvegarde Habits invalide.');if(confirm('Remplacer les données actuelles par cette sauvegarde ?')){state=data;state.settings||={};state.folders||=[];save();toast('Sauvegarde importée.');}}catch(err){toast(err.message);}}});
document.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,fd=new FormData(f),v=n=>fd.get(n),id=f.dataset.id;if(f.id==='quick-task-form'){const name=v('name').trim();if(!name)return;const folderId=v('folderId')||'';state.tasks.push({id:uid(),name,folderId,due:v('due')||'',reminderAt:'',priority:'Normale',repeat:'none',subtasks:[],done:false});if(state.settings.taskView==='folders')state.settings.taskFolder=folderId;taskQuery='';taskFilter='all';save();$('#quick-task-name')?.focus({preventScroll:true});return;}if(f.id==='join-tasks-form'){const button=f.querySelector('.primary');button.disabled=true;try{await taskSync.join(v('code'));await syncPush();$('#modal').close();render();toast('Appareils associés.');}catch(error){toast(error.message);}finally{button.disabled=false;}return;}if(f.id==='habit-form'){const selected=[...f.querySelectorAll('[data-day].active')].map(b=>Number(b.dataset.day));if(!selected.length)return toast('Choisis au moins un jour.');const type=v('type'),fields={name:v('name').trim(),icon:v('icon')||'heart',description:v('description').trim(),color:v('color'),category:v('category').trim(),type,goal:['boolean','quit'].includes(type)?1:Number(v('goal')),unit:v('unit'),days:selected,reminders:[...new Set([0,1,2].map(i=>v('reminder'+i)).filter(Boolean))]};if(!fields.name)return toast('Indique un nom.');if(id)Object.assign(state.habits.find(h=>h.id===id),fields);else state.habits.push({...fields,id:uid(),created:key(),logs:{},archived:false});}
if(f.id==='log-form'){const h=state.habits.find(h=>h.id===id);if(f.dataset.date<h.created)h.created=f.dataset.date;h.logs[f.dataset.date]={value:Number(v('value')),note:v('note')};}
if(f.id==='folder-form'){const name=v('name').trim(),parentId=v('parentId')||null;if(!name)return toast('Indique un nom.');if(state.folders.some(x=>x.id!==id&&x.name.toLocaleLowerCase('fr')===name.toLocaleLowerCase('fr')&&(x.parentId||null)===parentId))return toast('Ce dossier existe déjà.');if(id&&folderDescendants(state.folders,id).has(parentId))return toast('Dossier parent invalide.');if(id)Object.assign(state.folders.find(x=>x.id===id),{name,parentId});else{if(state.folders.length>=200)return toast('Limite de 200 dossiers.');const folder={id:uid(),name,parentId};state.folders.push(folder);state.settings.taskFolder=folder.id;state.settings.taskView='folders';}}if(f.id==='task-form'){const old=state.tasks.find(t=>t.id===id),reminder=v('reminderAt');if(reminder&&(!Number.isFinite(new Date(reminder).getTime())||(reminder!==localReminderValue(old?.reminderAt)&&new Date(reminder).getTime()<=Date.now())))return toast('Choisis une date et une heure de rappel futures.');const fields={name:v('name').trim(),due:v('due'),reminderAt:reminder?new Date(reminder).toISOString():'',folderId:v('folderId'),priority:v('priority'),repeat:v('repeat'),subtasks:v('subtasks').split('\n').map(s=>s.trim()).filter(Boolean).map(name=>({name,done:old?.subtasks.find(s=>s.name===name)?.done||false}))};if(!fields.name)return toast('Indique un nom.');if(old)Object.assign(old,fields);else state.tasks.push({...fields,id:uid(),done:false});}$('#modal').close();save({celebrate:f.id==='log-form'&&f.dataset.date===key()});});
async function api(action,body={}){const r=await fetch('/api/push',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...body})});const data=await r.json().catch(()=>({error:'Serveur de notifications non configuré.'}));if(!r.ok)throw Error(data.error||'Échec de la requête.');return data;}
async function currentSubscription(){if(!('serviceWorker'in navigator))throw Error('Notifications indisponibles.');const reg=await navigator.serviceWorker.ready;const sub=await reg.pushManager.getSubscription();if(!sub)throw Error('Active les notifications sur cet appareil.');return sub.toJSON();}
async function enablePush(){if(!('PushManager'in window))throw Error('Sur iPhone, ouvre Habits depuis l’écran d’accueil (iOS 16.4+).');const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('Autorisation de notifications refusée.');const {publicKey}=await api('config');const reg=await navigator.serviceWorker.ready;const raw=atob(publicKey.replace(/-/g,'+').replace(/_/g,'/'));const sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))});await api('sync',{subscription:sub.toJSON(),habits:reminderData(),tasks:taskReminderData(),taskToken:taskSync.token,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone});localStorage.setItem('push-enabled','1');render();toast('Notifications activées.');}
function taskReminderData(){return state.tasks.filter(t=>t.reminderAt).map(t=>({id:t.id,name:t.name,done:t.done,reminderAt:t.reminderAt,folderLabel:t.folderId?folderPath(state.folders,t.folderId).slice(0,200):''}));}
function reminderData(){return state.habits.filter(h=>!h.archived).map(h=>({id:h.id,name:h.name,days:h.days,reminders:h.reminders,completedToday:complete(h,key())?key():null}));}
async function syncPush(){if(!localStorage.getItem('push-enabled'))return;const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();if(sub)await api('sync',{subscription:sub.toJSON(),habits:reminderData(),tasks:taskReminderData(),taskToken:taskSync.token,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone});}
const taskSync=createTaskSync({getState:()=>state,onChange:data=>{state.tasks=data.tasks;state.folders=data.folders;if(Array.isArray(data.habits))state.habits=data.habits;localStorage.setItem('habits-v1',JSON.stringify(state));completionDate=key();dayWasComplete=isDayComplete();render();syncPush().catch(()=>{});},onStatus:value=>{const el=$('#task-sync-status');if(el)el.textContent=value;}});
function routeFromHash(){
 const route=location.hash.slice(1).split('?')[0];
 return appPages.includes(route)?route:'habits';
}
let pageAnimation;
function showPage(next){
 if(next===page)return;
 const direction=Math.sign(appPages.indexOf(next)-appPages.indexOf(page));
 pageAnimation?.cancel();
 page=next;
 render();
 window.scrollTo(0,0);
 if(reducedMotion.matches)return;
 const main=$('#main');
 pageAnimation=main.animate([
   {opacity:.38,transform:`translateX(${direction*34}px)`},
   {opacity:1,transform:'translateX(0)'},
 ],{duration:330,easing:'cubic-bezier(.2,.75,.23,1)'});
 document.querySelector('nav button.active svg')?.animate([
   {transform:'scale(.86)'},{transform:'scale(1.12)',offset:.55},{transform:'scale(1)'},
 ],{duration:270,easing:'ease-out'});
}
function navigate(next){
 if(next===page||!appPages.includes(next))return;
 location.hash=next;
 showPage(next);
}
page=routeFromHash();
window.addEventListener('hashchange',()=>showPage(routeFromHash()));
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>toast('Mode hors ligne indisponible.'));render();

window.addEventListener('online',()=>syncPush().catch(()=>{}));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')syncPush().catch(()=>{});});
sessionStorage.removeItem('push-token');
syncPush().catch(()=>{});

const main=$('#main');
let swipe=null,suppressSwipeClick=false;
function endSwipe(settle=true){
 const offset=main.style.getPropertyValue('--swipe-offset');
 swipe=null;
 main.classList.remove('swipe-drag');
 main.style.removeProperty('--swipe-offset');
 if(settle&&offset&&!reducedMotion.matches){
   pageAnimation=main.animate([
     {transform:`translateX(${offset})`},{transform:'translateX(0)'},
   ],{duration:190,easing:'cubic-bezier(.2,.75,.23,1)'});
 }
}
document.addEventListener('pointerdown',e=>{
 suppressSwipeClick=false;
 if(swipe){endSwipe();return;}
 if(e.pointerType==='mouse'||!e.isPrimary||!main.contains(e.target)||$('dialog[open]'))return;
 if(e.clientX<24||e.clientX>window.innerWidth-24)return;
 if(e.target.closest('input,textarea,select,[contenteditable],.heat-wrap,.progress-data,.display-options'))return;
 swipe={id:e.pointerId,x:e.clientX,y:e.clientY,page,locked:false,
   folder:page==='tasks'&&state.settings.taskView==='folders'&&Boolean(e.target.closest('.task-scope'))};
});
document.addEventListener('pointermove',e=>{
 if(swipe?.id!==e.pointerId)return;
 const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
 if(!swipe.locked){
   if(Math.abs(dy)>12&&Math.abs(dy)>=Math.abs(dx)){endSwipe();return;}
   if(Math.abs(dx)<12||Math.abs(dx)<Math.abs(dy)*1.5)return;
   swipe.locked=true;
   if(!swipe.folder&&!reducedMotion.matches){
     pageAnimation?.cancel();
     main.classList.add('swipe-drag');
   }
 }
 if(main.classList.contains('swipe-drag')){
   main.style.setProperty('--swipe-offset',`${Math.max(-42,Math.min(42,dx*.28))}px`);
 }
});
document.addEventListener('pointercancel',e=>{if(swipe?.id===e.pointerId)endSwipe();});
document.addEventListener('pointerup',e=>{
 if(swipe?.id!==e.pointerId)return;
 const start=swipe;
 const dx=e.clientX-start.x,dy=e.clientY-start.y;
 const confirmed=page===start.page&&Math.abs(dx)>=58&&Math.abs(dx)>=Math.abs(dy)*1.5;
 const step=dx<0?1:-1;
 const next=confirmed&&!start.folder?appPages[appPages.indexOf(page)+step]:null;
 suppressSwipeClick=start.locked||confirmed;
 endSwipe(!next);
 if(next)navigate(next);
 else if(confirmed&&start.folder)changeFolder(step);
});
document.addEventListener('click',e=>{
 if(!suppressSwipeClick||!e.detail)return;
 suppressSwipeClick=false;
 e.preventDefault();
 e.stopImmediatePropagation();
},true);
document.addEventListener('keydown',e=>{if(e.target.id==='task-board'&&state.settings.taskView==='folders'&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();changeFolder(e.key==='ArrowRight'?1:-1);}});

window.addEventListener('online',()=>taskSync.run().catch(()=>{}));
window.addEventListener('focus',()=>taskSync.run().catch(()=>{}));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')taskSync.run().catch(()=>{});});
setInterval(()=>{if(document.visibilityState==='visible')taskSync.run().catch(()=>{});},15000);
taskSync.run().catch(()=>{});

function updateViewport(){const viewport=window.visualViewport;document.documentElement.style.setProperty('--viewport-height',`${viewport?.height||window.innerHeight}px`);document.documentElement.style.setProperty('--viewport-top',`${viewport?.offsetTop||0}px`);}
window.visualViewport?.addEventListener('resize',updateViewport);
window.visualViewport?.addEventListener('scroll',updateViewport);
window.addEventListener('resize',updateViewport);
updateViewport();

document.addEventListener('pointerdown',e=>{document.querySelectorAll('.display-options[open]').forEach(menu=>{if(!menu.contains(e.target))menu.open=false;});});
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('.display-options[open]').forEach(menu=>{menu.open=false;});});
