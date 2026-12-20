/* Catalog shared by client and server. No client-supplied prices are accepted. */
(function(root){
  'use strict';
  const items=[
    {id:'classic',name:'Бармен',price:0,currency:'coins',desc:'Классический рабочий образ',color:'#60402b',tint:0x513b2a},
    {id:'hazmat',name:'Пустынный дозор',price:120,currency:'coins',desc:'Песочный и графит',color:'linear-gradient(120deg,#d3b24b,#494337)',tint:0xb59b27},
    {id:'lawyer',name:'Золотой адвокат',price:180,currency:'coins',desc:'Бордовый костюм и золото',color:'linear-gradient(120deg,#8b3551,#d6a452)',tint:0x702d45},
    {id:'neon',name:'Неоновый гонщик',price:260,currency:'coins',desc:'Глубокая бирюза',color:'linear-gradient(120deg,#0c8a8e,#342b79)',tint:0x087a80},
    {id:'copper',name:'Медный рейдер',price:340,currency:'coins',desc:'Тёплая медь и кожа',color:'linear-gradient(120deg,#a45c31,#4b2920)',tint:0x8b4a2c},
    {id:'midnight',name:'Ночной босс',price:420,currency:'coins',desc:'Графит и серебро',color:'linear-gradient(120deg,#171b25,#69727e)',tint:0x222b39},
    {id:'ivory',name:'Северная звезда',price:35,currency:'crystals',desc:'Слоновая кость и холодный металл',color:'linear-gradient(120deg,#e9dfc7,#77899b)',tint:0xbfc0ae},
    {id:'emerald',name:'Изумрудный ранг',price:55,currency:'crystals',desc:'Изумруд и латунь',color:'linear-gradient(120deg,#17694f,#d2ad62)',tint:0x297356},
    {id:'storm',name:'Стальная гроза',price:290,currency:'coins',desc:'Холодный стальной синий',color:'#52748b',tint:0x52748b},
    {id:'ember',name:'Красный ковбой',price:390,currency:'coins',desc:'Тёмно-красная ткань',color:'#8b3033',tint:0x8b3033},
    {id:'obsidian',name:'Чёрный янтарь',price:70,currency:'crystals',desc:'Мягкий уголь и янтарное освещение',color:'#39322c',tint:0x39322c},
    {id:'royal',name:'Король родео',price:90,currency:'crystals',desc:'Фиолетовый бархат и медь',color:'linear-gradient(120deg,#6b4198,#d3a35d)',tint:0x6b4198}
  ].map(Object.freeze);
  const byId=Object.freeze(Object.fromEntries(items.map(x=>[x.id,x])));
  const get=id=>typeof id==='string'&&Object.hasOwn(byId,id)?byId[id]:null;
  const owned=value=>[...new Set(['classic',...(Array.isArray(value)?value.filter(id=>get(id)):[])])];
  const equipped=(id,inventory)=>get(id)&&owned(inventory).includes(id)?id:'classic';
  const reward=won=>won?{coins:80,crystals:4}:{coins:20,crystals:1};
  const api=Object.freeze({items:Object.freeze(items),get,owned,equipped,reward});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.AgroCatalog=api;
})(typeof globalThis!=='undefined'?globalThis:this);
