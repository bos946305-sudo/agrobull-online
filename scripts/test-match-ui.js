'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const M=require('../public/agro-match-ui');
const players=[{id:'a',name:'Артём',character:'walter',alive:true,handCount:4},{id:'b',name:'Бот Хаос',character:'gus',alive:true,handCount:3}];
const base={gameId:'g',round:1,phase:'rodeo',players,table:{name:'Пшеница',icon:'🌾'},rodeo:{startedAt:1,playerId:'a',callerId:'a',playedById:'b',level:1,threshold:6,isLie:false},reveal:{callerId:'a',playedById:'b',loserId:'a',isLie:false,cards:[{name:'Бык',icon:'🐂',matchesTable:true}]}};
assert.equal(M.verdict(base).line,'На быка: Артём');
assert.match(M.verdict(base).why,/Ошибка проверки: Артём/);
const caught={...base,rodeo:{...base.rodeo,playerId:'b',isLie:true},reveal:{...base.reveal,isLie:true,loserId:'b',cards:[{name:'Бык',icon:'🐂',matchesTable:false},{name:'Кукуруза',icon:'🌽',matchesTable:true}]}};
assert.equal(M.verdict(caught).target,'Бот Хаос');
assert.equal(M.verdict(caught).cards[0].matches,false,'noBull: server says bull is false');
assert.equal(M.verdict(caught).cards[1].matches,true,'double crop: server says second crop is valid');
const revenge={...base,rodeo:{...base.rodeo,playerId:'b',revenged:true,startedAt:2}};
assert.equal(M.verdict(revenge).title,'РЕВАНШ');assert.equal(M.verdict(revenge).target,'Бот Хаос');
assert.equal(M.verdict(revenge).why,M.verdict(base).why);
assert.equal(M.verdict({...revenge,players:[players[0]],reveal:{...base.reveal,loserName:'Артём'}}).target,'Игрок');
const saved={...revenge,rodeo:{...revenge.rodeo,saved:true}};
assert.equal(M.verdict(saved).line,'Спасение: Бот Хаос');
assert.notEqual(M.verdict(base).key,M.verdict(revenge).key);assert.notEqual(M.verdict(revenge).key,M.verdict(saved).key);
const lastTruth={...base,reveal:{...base.reveal,trigger:'last-card'},rodeo:{...base.rodeo,trigger:'last-card'}};
assert.equal(M.verdict(lastTruth).title,'ЧЕСТНЫЙ ХОД');
assert.match(M.verdict(lastTruth).why,/Автопроверка последней карты: Бот Хаос — честный ход/);
assert.equal(M.verdict(lastTruth).line,'На быка: Артём');
const lastLie={...caught,reveal:{...caught.reveal,trigger:'last-card'}};
assert.match(M.verdict(lastLie).why,/Автопроверка последней карты: Бот Хаос — блеф/);
assert.equal(M.verdict(lastLie).line,'На быка: Бот Хаос');
for(const r of [revenge,saved]){
 const auto={...lastTruth,rodeo:{...r.rodeo,trigger:'last-card'}};
 assert.equal(M.verdict(auto).why,M.verdict(lastTruth).why);
 assert.equal(M.verdict(auto).line,M.verdict(r).line);
}
assert.equal(M.verdict({...base,phase:'playing'}),null);
assert.equal(M.nextHand('table','inspect'),'inspect');assert.equal(M.nextHand('inspect','inspect'),'table');
assert.equal(M.nextHand('inspect','lower'),'lowered');assert.equal(M.nextHand('lowered','lower'),'table');
assert.equal(M.playerKey(base,'a'),M.playerKey({...base,players:players.map(p=>({...p,hand:[1,2]}))},'a'),'private cards do not rebuild player nodes');

// Actual UI listeners on deterministic DOM nodes; no GPU, no physical device.
const events=new Map(),nodes=new Map(),timers=new Map();let clock=0;
class Node{
 constructor(){this.children=[];this.dataset={};this.attrs={};this.style={};this.hidden=false;this.textContent='';const cl=new Set();this.classList={add:v=>cl.add(v),remove:v=>cl.delete(v),contains:v=>cl.has(v),toggle:(v,on)=>on?cl.add(v):cl.delete(v)};}
 append(...n){this.children.push(...n);for(const el of n)el.parentElement=this;}
 prepend(n){this.children.unshift(n);}
 replaceChildren(...n){this.children=n;}
 get id(){return this._id;}set id(v){this._id=v;nodes.set(v,this);}
 setAttribute(k,v){this.attrs[k]=v;}
 removeAttribute(k){delete this.attrs[k];}
}
for(const id of ['statusLine','bottom','hand']){const n=new Node();n.id=id;}
new Node().append(nodes.get('statusLine'));
const body=new Node(),document={body,createElement:()=>new Node(),getElementById:id=>nodes.get(id),addEventListener(){},querySelectorAll:()=>[],hidden:false};
const c=vm.createContext({document,AgroMatch:M,socket:{on:(name,cb)=>(events.has(name)?events.get(name):events.set(name,[]).get(name)).push(cb)},localStorage:{getItem:()=>null,setItem(){}},setTimeout:fn=>{timers.set(++clock,fn);return clock;},clearTimeout:id=>timers.delete(id),gameState:null,selfId:'a'});
c.window=c;vm.runInContext(fs.readFileSync(require.resolve('../public/agro-showcase.js'),'utf8'),c);
const fire=state=>{c.gameState=state;events.get('gameState').forEach(fn=>fn(state));};
const v=nodes.get('agroBluffReveal'),controls=nodes.get('agroHandControls');
assert.equal(controls.hidden,true);
fire({...base,phase:'playing',currentId:'a'});
assert.equal(v.hidden,true);assert.equal(controls.hidden,false);
controls.children[0].onclick();assert.equal(body.dataset.agroHandMode,'inspect');
controls.children[1].onclick();assert.equal(body.dataset.agroHandMode,'lowered');assert.equal(nodes.get('hand').attrs.inert,'');
controls.children[1].onclick();assert.equal(body.dataset.agroHandMode,'table');assert.equal(nodes.get('hand').attrs.inert,undefined);
fire(base);assert.equal(v.hidden,false);assert.match(v.children[1].textContent,/На быка: Артём/);assert.equal(nodes.get('statusLine').hidden,true);
fire(caught);assert.match(v.children[1].textContent,/Бот Хаос/);assert.match(v.children[3].children[0].textContent,/✕/);
fire(revenge);assert.match(v.children[0].textContent,/РЕВАНШ/);
fire(saved);assert.match(v.children[1].textContent,/Спасение:/);
for(const fn of timers.values())fn();assert.equal(v.hidden,false,'rodeo verdict persists until state changes');
fire({...base,phase:'playing',round:2});assert.equal(v.hidden,true);assert.equal(nodes.get('statusLine').hidden,false);
assert.equal(nodes.get('agroTableFallback').children[0].children[1].children.length,2);
assert(!nodes.get('agroTableFallback').children[0].children[1].children.some(x=>x.textContent.includes('Бык')));
const html=fs.readFileSync(require.resolve('../public/index.html'),'utf8');
assert(!html.includes('body.agro-game-active #agroBluffReveal,'),'live verdict must not be hidden by old CSS');
assert(html.includes('webglcontextlost'));assert(html.includes('webglcontextrestored'));
assert(html.includes('renderedHandKey!==handKey'));
console.log('MATCH UI TESTS OK: real UI listeners in mock DOM, truthful/false/double crop/noBull, revenge/revive, persistent verdict, inspect/lower, fallback and player key.');

// Exercise real inline hand/player rendering; count stable nodes while selecting.
const hudNodes=new Map();
class HudNode extends Node{
 constructor(){super();this._html='';this.disabled=false;}
 set innerHTML(v){this._html=v;this.children=[];}
 get innerHTML(){return this._html;}
 querySelector(){return new HudNode();}
}
for(const id of ['leftpanel','hand','cropName','statusLine','lastCards','playBtn','callBtn','hint','skillControls'])hudNodes.set('#'+id,new HudNode());
const hand=[{id:'a',icon:'🌾',name:'Пшеница'},{id:'b',icon:'🐂',name:'Бык'},{id:'c',icon:'🥕',name:'Морковь'}];
const board={...base,phase:'playing',currentId:'a',players:[{...players[0],hand},players[1]],message:''};
const mockDoc={createElement:()=>new HudNode()};
const h=vm.createContext({AgroMatch:M,document:mockDoc,$:id=>hudNodes.get(id),characters:[{id:'walter',emoji:'W'},{id:'gus',emoji:'G'}],escapeHtml:String,selfId:'a',gameState:board,selected:new Set(),lastHandKey:'',lastPlayerKey:'',renderedHandKey:'',lastPlayNoticeTimer:null,lastPlayNoticeKey:'',playRequestPending:false,window:{},setTimeout(){},clearTimeout(){}});
const start=html.indexOf('function renderGameState(state){'),end=html.indexOf('\n}',start);
assert(start>=0&&end>start);
vm.runInContext(html.slice(start,end+2),h);
h.renderGameState(board);
const firstCard=hudNodes.get('#hand').children[0],firstPlayer=hudNodes.get('#leftpanel').children[0];
firstCard.onclick();assert.equal(h.selected.size,1);assert.equal(hudNodes.get('#playBtn').disabled,false);
for(let i=0;i<60;i++)firstCard.onclick();
assert.equal(hudNodes.get('#hand').children[0],firstCard,'card DOM node is retained across clicks');
assert.equal(hudNodes.get('#leftpanel').children[0],firstPlayer,'player DOM node is retained across clicks');
h.gameState={...board,currentId:'b'};h.renderGameState(h.gameState);assert.equal(firstCard.disabled,true);assert.equal(hudNodes.get('#playBtn').disabled,true);
// Lowered cards remain selected but cannot be changed or submitted.
h.gameState=board;let handMode='table';h.window.AGRO_HAND={mode:()=>handMode,reset:()=>{handMode='table';}};
h.renderGameState(board);
h.selected.clear();firstCard.onclick();assert.equal(h.selected.size,1);
handMode='lowered';h.renderGameState(board);
assert.equal(firstCard.disabled,true);assert.equal(hudNodes.get('#playBtn').disabled,true);
assert.match(hudNodes.get('#hint').textContent,/Карты опущены.*выбрано 1/);
firstCard.onclick();assert.equal(h.selected.size,1);
hudNodes.get('#hand').children[1].onclick();assert.equal(h.selected.size,1);
handMode='table';h.renderGameState(board);assert.equal(hudNodes.get('#playBtn').disabled,false);
const decision={...board,lastPlay:{playerId:'b',count:1},begging:{status:'pending',fromId:'b',expiresAt:Date.now()+10000}};
h.gameState=decision;h.renderGameState(decision);
assert(hudNodes.get('#hand').children.every(b=>b.disabled));
assert(hudNodes.get('#playBtn').disabled&&hudNodes.get('#callBtn').disabled);
h.gameState={...decision,begging:{status:'protected',fromId:'b'}};h.renderGameState(h.gameState);
assert.equal(firstCard.disabled,false);assert(hudNodes.get('#callBtn').disabled);
assert.match(hudNodes.get('#hint').textContent,/Сол защищён.*полного круга/);
console.log('HAND/HUD COMPARISON OK: 61 clicks retain all 3 card nodes and 2 player tags; live turn validation.');

const finished={phase:'finished',winnerId:'b',winnerName:'Бот Хаос',players:[players[0]],message:'Бот Хаос победил!'};
assert.deepEqual(M.result(finished,'a'),{won:false,name:'Бот Хаос',reward:15});
assert.deepEqual(M.result({...finished,winnerName:null},'a'),{won:false,name:'Бот Хаос',reward:15});
assert.deepEqual(M.result({...finished,winnerId:'a',winnerName:'Артём'},'a'),{won:true,name:'Артём',reward:80});
assert.equal(M.result({phase:'finished',winnerId:null},null).won,false);
assert.equal(M.result({phase:'finished',winnerId:null},null).reward,15);
console.log('RESULT TESTS OK: retained winner, old snapshot compatibility, win/loss reward presentation, no false winner.');
