/* Pure helpers shared by the saloon UI and deterministic tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NightCore = api;
})(globalThis, () => {
  'use strict';
  class Frames {
    constructor(size = 600) { this.values = new Float64Array(size); this.reset(); }
    reset() { this.count=0; this.last=null; }
    add(now) {
      if (!Number.isFinite(now)) return;
      const gap=this.last===null?0:now-this.last;
      this.last=now;
      if (gap>0) this.values[this.count++%this.values.length]=gap;
    }
    read() {
      const n=Math.min(this.count,this.values.length);
      if (!n) return null;
      const a=this.values.slice(0,n).sort();
      const mean=a.reduce((s,v)=>s+v,0)/n;
      return {n,mean,fps:1000/mean,p95:a[Math.ceil(n*.95)-1],p99:a[Math.ceil(n*.99)-1],slow:a.filter(v=>v>50).length};
    }
  }
  const cleanCode=value=>String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,4);
  const crops=['🌾','🌽','🥕'];
  // The public clues are sufficient to decide. The deck has six of each crop and two wild bulls.
  function quiz(random=Math.random) {
    const pick=n=>Math.floor(random()*n);
    return Array.from({length:5},(_,index)=>{
      const table=crops[pick(3)],other=crops.filter(x=>x!==table)[pick(2)];
      const count=1+pick(3),wild=pick(3);
      const valid=pick(2)===1;
      const remaining=count+(valid?pick(2):-1);
      const bulls=Math.min(wild,remaining);
      const seen=6-(remaining-bulls),seenBulls=2-bulls;
      const cards=Array.from({length:count},(_,i)=>i>=remaining?other:i<bulls?'🐂':table);
      const k=pick(count);cards.push(...cards.splice(0,k));
      return {index,table,seen,seenBulls,count,cards,remaining,lie:remaining<count};
    });
  }
  function grade(task,call) {
    const correct=task.lie===!!call;
    const text='В колоде осталось '+(6-task.seen)+' '+task.table+' и '+(2-task.seenBulls)+' 🐂. '+
      (task.lie?'Для такой выкладки карт не хватает.':'На такую выкладку хватает карт. В этой задаче они все подходят.');
    return {correct,text};
  }
  // Persist only a short human-readable event list. Never store a snapshot of hands or private peeks.
  class Journal {
    constructor(limit=60) { this.limit=limit; this.game=null; this.lines=[]; this.keys=new Set(); }
    record(s) {
      if(!s?.gameId||!s.players||s.phase==='lobby')return [];
      if(this.game!==s.gameId){this.game=s.gameId;this.keys.clear();this.lines=[];}
      const name=id=>String(s.players.find(p=>p.id===id)?.name||'Игрок').slice(0,20);
      const events=[];
      const add=(kind,key,id,line)=>{
        const code=kind+'|'+s.round+'|'+key;
        if(this.keys.has(code))return;
        this.keys.add(code);
        if(this.keys.size>128)this.keys.delete(this.keys.values().next().value);
        if(line)this.lines.push(line);
        if(this.lines.length>this.limit)this.lines.shift();
        events.push({kind,id});
      };
      const p=s.lastPlay,r=s.reveal,d=s.rodeo;
      add('round','',s.currentId,'Раунд '+s.round+' · '+(s.table?.name||'Новая раздача'));
      if(p)add('play',s.pileCount,p.playerId,name(p.playerId)+' кладёт '+p.count+(p.count===1?' карту.':' карты.'));
      if(r)add(r.isLie?'caught':'wrong',s.pileCount,r.callerId,
        (r.trigger==='last-card'?'Автопроверка последней карты · '+name(r.playedById):name(r.callerId)+' проверяет игрока '+name(r.playedById))+' · '+(r.isLie?'блеф раскрыт':'карты верны'));
      if(d){
        if(d.revenged)add('revenge',d.playerId,d.callerId,name(d.callerId)+' использует реванш');
        add('ride',d.playerId,d.playerId,'На быке · '+name(d.playerId)+' · выезд '+d.level);
        if(d.saved)add('saved',d.playerId,d.playerId,name(d.playerId)+' спасается от падения');
      }
      if(s.begging?.status==='protected')add('plead',s.begging.id,s.begging.fromId,name(s.begging.fromId)+' получает защиту');
      if(s.phase==='finished')add('win','',s.winnerId,'Победа · '+name(s.winnerId));
      else if(s.phase==='playing'&&s.currentId)add('turn',s.pileCount,s.currentId,null);
      return events;
    }
  }
  const lines={
    red:['Лови след.','Эх, хвост выдал.','Ты рано поверил.','Шляпу придержу.','Хитрость в запасе.','А след уже остыл.'],
    vega:['Тише, я считаю.','Одну упустила.','Смотри внимательней.','Полетаем.','Крылья ещё целы.','Я видела каждый ход.'],
    walter:['Порядок важен.','Ошибка в расчёте.','Ты пропустил деталь.','Держим равновесие.','Есть второй способ.','Сошлось до последней карты.'],
    saul:['Сделка закрыта.','Возражение снимаю.','Свидетели всё видели.','А страховка есть?','Прошу минуту.','Гонорар за мой счёт.'],
    jesse:['Вот так пойдёт.','Да как ты понял?','Попался!','Да ну, опять?','Я ещё здесь.','Вот это вечер!'],
    gus:['Прошу.','Это моя ошибка.','Проверка окончена.','Сохраняем спокойствие.','Мы ещё не закончили.','Стол свободен.']
  };
  const lineFor=(hero,kind)=>lines[hero]?.[({play:0,caught:1,wrong:2,ride:3,saved:4,plead:4,win:5})[kind]];
  const filters=(s,w,q,group)=>s.name.toLowerCase().includes(q.trim().toLowerCase())&&(
    group==='owned'?w.owned.includes(s.id):group==='afford'?!w.owned.includes(s.id)&&s.price<=Number(w[s.currency]||0):
    group==='crystals'?s.currency==='crystals':true);
  return {Frames,Journal,quiz,grade,cleanCode,filters,lineFor,lines};
});
