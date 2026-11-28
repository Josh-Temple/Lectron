'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const injected=script.replace('  else boot();\n})();','  else boot();\n  window.test={state,tuning,preferences,records,AudioSys,getGrid:()=>grid,getArcs:()=>arcs,makeDrop,startStage,drawBoard,loop,hitCell,burstCell,onGameOver,openShop,buyOverdriveUpgrade,calcUpgradeCost,calcUpgradeStats,spawnDroplet,getDroplets:()=>droplets,triggerEscalationRefill,generateShopOffers,getOffers:()=>shopOffers,getMode:()=>mode};\n})();');
assert.ok(injected!==script);
function launch({search='',saved=new Map(),blocked=false,reduced=false}={}){
  const byId=new Map();let document,clip='';
  const ctx=new Proxy({},{get(t,k){if(k in t)return t[k];return k==='createRadialGradient'?()=>({addColorStop(){}}):()=>{};}});
  function element(id=''){
    const flags=new Set(),listeners={};
    return {id,value:'',textContent:'',style:{setProperty(){}},children:[],attributes:{},
      classList:{add(...x){x.forEach(v=>flags.add(v))},remove(...x){x.forEach(v=>flags.delete(v))},contains:x=>flags.has(x),toggle(x,v){if(v===undefined)v=!flags.has(x);v?flags.add(x):flags.delete(x);return v}},
      addEventListener(type,fn){(listeners[type]??=[]).push(fn)},emit(type,e={}){for(const fn of listeners[type]||[])fn({preventDefault(){},...e})},
      setAttribute(k,v){this.attributes[k]=v},appendChild(c){this.children.push(c)},querySelector(){return element()},contains(x){return this===x||this.children.includes(x)},
      focus(){document.activeElement=this;this.emit('focus')},click(){this.onclick?.({detail:0})},getContext(){return ctx},getBoundingClientRect(){return {left:0,top:0,width:340,height:340}},
      set innerHTML(v){this._html=v;this.children=[]},get innerHTML(){return this._html||''},clientWidth:360,clientHeight:450,offsetWidth:1};
  }
  for(const m of html.matchAll(/\bid="([^"]+)"/g))byId.set(m[1],element(m[1]));
  document={body:element('body'),activeElement:null,readyState:'complete',getElementById:id=>{assert.ok(byId.has(id),'Missing element: '+id);return byId.get(id)},createElement:()=>element(),querySelector:()=>null,addEventListener(){}};
  const w={document,location:{pathname:'/Lectron/',search},innerWidth:390,innerHeight:800,devicePixelRatio:2,
    navigator:{clipboard:{writeText:txt=>{clip=txt;return {then:fn=>fn()};}}},
    URLSearchParams:globalThis.URLSearchParams||class{constructor(s){this.s=s}get(k){return this.s.slice(1).split('&').map(x=>x.split('=')).find(x=>x[0]===k)?.[1]??null}},
    matchMedia:()=>({matches:reduced,addEventListener(){}}),addEventListener(){},
    localStorage:{getItem:k=>{if(blocked)throw Error('blocked');return saved.get(k)??null},setItem:(k,v)=>{if(blocked)throw Error('blocked');saved.set(k,v)},removeItem:k=>{if(blocked)throw Error('blocked');saved.delete(k)}},
    setTimeout(){return 1},clearTimeout(){},requestAnimationFrame(){}};
  new Function('window','with(window){'+injected+'}')(w);
  return {w,t:w.test,el:id=>document.getElementById(id),saved,getClip:()=>clip};
}
function pick(g){for(let r=0;r<g.length;r++)for(let c=0;c<g.length;c++)if(g[r][c])return {r,c};throw Error('empty grid')}
const a=launch();
assert.equal(a.t.getMode(),'tactical');assert.equal(a.t.state.taps,10);assert.equal(a.el('debugBench').hidden,true);
a.w.debugAddCoins();a.w.debugUnlockAll();a.w.debugSkipStage();a.w.regenCurrentStage();
assert.equal(a.t.state.coins,4);assert.equal(a.t.state.stage,1);assert.equal(a.t.state.inv.tactical.owned.length,0);
const cell=pick(a.t.getGrid()),canvas=a.el('board');canvas.focus();
for(let i=0;i<cell.r;i++)canvas.emit('keydown',{key:'ArrowDown'});
for(let i=0;i<cell.c;i++)canvas.emit('keydown',{key:'ArrowRight'});
assert.ok(a.el('boardCell').textContent.includes((cell.r+1)+'行 '+(cell.c+1)+'列'));
canvas.emit('keydown',{key:'Enter'});assert.equal(a.t.state.taps,9);a.t.drawBoard(1000);
a.w.switchMode('overdrive');assert.equal(a.t.state.taps,5);assert.equal(a.t.state.targetScore,420);
a.el('jsonBox').value='{"probMult":"no","odCurve":99,"tacSlots":"7","unknown":1}';a.w.importTuneJson();
assert.equal(a.t.tuning.odCurve,8);assert.equal(a.t.tuning.probMult,1);assert.equal(a.t.tuning.tacSlots,7);
assert.ok(a.el('toast').textContent.includes('無視 2件'));assert.ok(a.el('toast').textContent.includes('補正 1件'));
a.el('jsonBox').value='[';a.w.importTuneJson();assert.ok(a.el('toast').textContent.includes('構文'));
a.el('jsonBox').value='null';a.w.importTuneJson();assert.ok(a.el('toast').textContent.includes('設定値'));
a.w.toggleMute();a.el('prefNumbers').emit('change',{target:{checked:true}});a.el('prefMotion').emit('change',{target:{checked:true}});
const restored=launch({saved:a.saved});
assert.equal(restored.t.tuning.odCurve,8);assert.equal(restored.t.tuning.tacSlots,7);assert.equal(restored.t.AudioSys.muted,true);
assert.equal(restored.t.preferences.numbers,true);assert.equal(restored.t.preferences.reduceMotion,true);
assert.equal(restored.t.state.stage,1);assert.equal(restored.t.state.taps,10);restored.t.drawBoard(2000);
restored.w.resetPreferences();assert.equal(restored.t.tuning.odCurve,4.5);assert.equal(restored.t.preferences.numbers,false);
const blocked=launch({blocked:true});blocked.w.toggleMute();assert.ok(blocked.el('toast').textContent.includes('保存できません'));
const corrupt=launch({saved:new Map([['lectron.preferences.v1:/Lectron/','not json'],['lectron.run.v1:/Lectron/','{bad']])});assert.equal(corrupt.t.tuning.odCurve,4.5);assert.equal(corrupt.t.state.stage,1);
const debug=launch({search:'?debug=1'});assert.equal(debug.el('debugBench').hidden,false);debug.w.debugAddCoins();assert.equal(debug.t.state.coins,54);
debug.w.debugUnlockAll();assert.equal(debug.t.state.inv.tactical.owned.length,8);debug.w.debugSkipStage();assert.equal(debug.t.state.stage,2);
// Verify Stage 2 autosave restores on reload and restartRun discards it
const resumed=launch({saved:debug.saved});
assert.equal(resumed.t.state.stage,2);assert.equal(resumed.t.state.coins,54);assert.equal(resumed.t.state.inv.tactical.owned.length,8);
resumed.w.restartRun();
const afterReset=launch({saved:resumed.saved});
assert.equal(afterReset.t.state.stage,1);assert.equal(afterReset.t.state.coins,4);
debug.w.switchMode('overdrive');
for(const [wave,size,lv,mult] of [[2,6,5,2.5],[3,7,5,5],[4,7,6,10],[5,8,7,20],[6,8,8,40]]){debug.t.triggerEscalationRefill();assert.deepEqual([debug.t.state.wave,debug.t.state.gridSize,debug.t.state.burstLv,debug.t.state.waveMult],[wave,size,lv,mult]);}
assert.ok(debug.t.state.hitstop>=0.02&&debug.t.state.hitstop<=0.035);
const redEnv=launch({reduced:true});redEnv.t.triggerEscalationRefill();assert.equal(redEnv.t.state.hitstop,0);
for(let i=0;i<100;i++)debug.t.spawnDroplet(0,0,1,0);assert.equal(debug.t.getDroplets().length,80);
debug.t.generateShopOffers();const offers=debug.t.getOffers().filter(o=>o.kind==='relic');assert.equal(offers.length,3);assert.equal(new Set(offers.map(o=>o.item.id)).size,3);
// Verify Shop autosave, role tags, BEST records, NEW BEST badge & Share copy
debug.t.state.stageCleared=true;debug.t.openShop(4,2);
assert.ok(debug.el('shopItems').children[0].innerHTML.includes('role-tag'));
const shopResumed=launch({saved:debug.saved});
assert.equal(shopResumed.t.getMode(),'overdrive');assert.ok(shopResumed.el('shopOverlay').classList.contains('open'));
shopResumed.t.state.runScore=1280;shopResumed.t.state.maxChainRun=14;shopResumed.t.onGameOver();
assert.equal(shopResumed.t.records.overdrive.score,1280);assert.equal(shopResumed.t.records.overdrive.chain,14);
assert.ok(shopResumed.el('resBody').innerHTML.includes('NEW BEST'));
shopResumed.w.copyRunShare();assert.ok(shopResumed.getClip().includes('Lectron [OVERDRIVE]'));
// Help modal + Escape close + Synth API presence
shopResumed.w.openHelp();assert.ok(shopResumed.el('helpOverlay').classList.contains('open'));
shopResumed.el('helpOverlay').emit('keydown',{key:'Escape'});assert.ok(!shopResumed.el('helpOverlay').classList.contains('open'));
for(const fn of ['excite','pop','reflect','shatter','armorBlock','fanfare','mechClick','arc'])assert.equal(typeof shopResumed.t.AudioSys[fn],'function');
// OVERDRIVE Infinite Upgrades (Phase 1): shop purchase, cost escalation, 5 mechanics & legacy autosave safety
const od=launch({search:'?debug=1'});
od.t.state.stageCleared=true;od.t.openShop(3,0);
assert.equal(od.el('shopUpgradesWrap').hidden,true); // hidden in TACTICAL
od.w.switchMode('overdrive');
od.w.debugAddCoins();od.w.debugAddCoins();od.w.debugAddCoins(); // 154 coins
od.t.state.stageCleared=true;od.t.openShop(4,2);
assert.equal(od.el('shopUpgradesWrap').hidden,false);
assert.equal(od.el('shopUpgrades').children.length,5);
for(const uid of ['pre_charge','over_excite','resonance_arc','refill_surge','pulse_recycle']){
  const c0=od.t.calcUpgradeCost(uid,0),c1=od.t.calcUpgradeCost(uid,1),c2=od.t.calcUpgradeCost(uid,2);
  assert.ok(c0>0&&c1>c0&&c2>c1);
  const beforeCoins=od.t.state.coins;
  assert.equal(od.t.buyOverdriveUpgrade(uid),true);
  assert.equal(od.t.buyOverdriveUpgrade(uid),true);
  assert.equal(od.t.state.inv.overdrive.upgrades[uid],2);
  assert.equal(od.t.state.coins,beforeCoins-c0-c1);
}
assert.ok(od.el('shopUpgrades').children[0].innerHTML.includes('Lv.2 → Lv.3'));
// 1. Pre-charge: high Lv never breaks 0-tap UNLOCKED loadout or auto-bursts on stage start
od.t.state.inv.overdrive.upgrades={pre_charge:50,over_excite:0,resonance_arc:0,refill_surge:0,pulse_recycle:0};
od.t.startStage(false);
assert.equal(od.t.state.tappedThisStage,false);
assert.equal(od.el('relicDeck').classList.contains('unlocked'),true);
assert.equal(od.t.state.chainCount,0);
assert.equal(od.t.getDroplets().length,0);
let critCount=0;
for(const row of od.t.getGrid())for(const d of row){if(d){assert.ok(d.lv<=d.burstLv-1);if(d.lv===d.burstLv-1)critCount++;}}
assert.ok(critCount>0);
// 2. Over-excite: +2 excitation when triggered
od.t.state.inv.overdrive.upgrades={pre_charge:0,over_excite:50,resonance_arc:0,refill_surge:0,pulse_recycle:0};
const origRand=Math.random;
try{
  Math.random=()=>0.1;
  const g=od.t.getGrid();
  g[0][0]=od.t.makeDrop(1,5,{type:'normal'});
  od.t.hitCell(0,0,0,0,false,true);
  assert.equal(g[0][0].lv,3);
}finally{Math.random=origRand;}
// 3. Resonance Arc: triggers follow-ups and respects safety cap (no infinite loop even on all-critical board)
od.t.state.inv.overdrive.upgrades={pre_charge:0,over_excite:0,resonance_arc:50,refill_surge:0,pulse_recycle:0};
od.t.startStage(false);
const ag=od.t.getGrid();
for(let r=0;r<6;r++)for(let c=0;c<6;c++)ag[r][c]=od.t.makeDrop(3,4,{type:'normal'});
od.t.state.chainCount=1;od.t.burstCell(0,0,true);
assert.ok(od.t.state.resonanceArcCount>=1&&od.t.state.resonanceArcCount<=16);
assert.equal(od.t.state.inResonanceArc,false);
assert.ok(od.t.getArcs().length>0);
od.t.drawBoard(3000);
// 4. Refill Surge: does NOT fire on stage start, DOES fire right after triggerEscalationRefill
od.t.state.inv.overdrive.upgrades={pre_charge:0,over_excite:0,resonance_arc:0,refill_surge:6,pulse_recycle:0};
od.t.startStage(false);
assert.equal(od.t.state.tappedThisStage,false);assert.equal(od.t.state.chainCount,0);assert.equal(od.t.getDroplets().length,0);
od.t.state.chainCount=0;
const preSurgeScore=od.t.state.score;
od.t.triggerEscalationRefill();
let surgeHitDetected=od.t.state.chainCount>0||od.t.state.score>preSurgeScore;
if(!surgeHitDetected){for(const row of od.t.getGrid())for(const d of row)if(d&&d.pulse>0)surgeHitDetected=true;}
assert.ok(surgeHitDetected);
// 5. Pulse Recycle: recovers +1 tap at threshold and stops at stageCap
od.t.state.inv.overdrive.upgrades={pre_charge:0,over_excite:0,resonance_arc:0,refill_surge:0,pulse_recycle:1};
od.t.startStage(false);
od.t.state.taps=2;od.t.state.recycleProgress=21;od.t.state.recycleEarnedStage=0;
const rg=od.t.getGrid();rg[0][0]=od.t.makeDrop(3,4,{type:'normal'});
od.t.burstCell(0,0,true);
assert.equal(od.t.state.taps,3);assert.equal(od.t.state.recycleEarnedStage,1);
for(let k=0;k<25;k++){rg[1][1]=od.t.makeDrop(3,4,{type:'normal'});od.t.burstCell(1,1,false);}
assert.equal(od.t.state.taps,3);assert.equal(od.t.state.recycleEarnedStage,1);
// 6. Legacy infinite upgrade IDs in autosave restore safely without error
const legacySave=JSON.stringify({
  version:1,mode:'overdrive',phase:'shop',stage:3,taps:4,maxTaps:15,coins:20,score:0,runScore:900,
  maxChainRun:8,maxChainStage:8,targetScore:420,wave:1,waveMult:1,gridSize:6,burstLv:4,snowballBonus:0,rerollCost:2,
  inv:{
    tactical:{owned:[],equipped:[],tools:['swap'],mutations:{cross:0,golden:0,prism:0}},
    overdrive:{owned:[],equipped:[],tools:['blast'],mutations:{cross:1,golden:0,prism:0},
      upgrades:{score_mult:12,base_pts:'bad',legacy_foo:-5,pre_charge:3,over_excite:null}}
  },
  offers:[{kind:'upgrade',id:'score_mult',bought:false}]
});
const legacyBoot=launch({saved:new Map([['lectron.run.v1:/Lectron/',legacySave]])});
assert.equal(legacyBoot.t.getMode(),'overdrive');
assert.deepEqual(legacyBoot.t.state.inv.overdrive.upgrades,{pre_charge:3,over_excite:0,resonance_arc:0,refill_surge:0,pulse_recycle:0});
assert.equal('score_mult' in legacyBoot.t.state.inv.overdrive.upgrades,false);
const touch=launch(),cv=touch.el('board'),tc=pick(touch.t.getGrid());
const point={isPrimary:true,button:0,pointerId:1,clientX:(tc.c+.5)*340/6,clientY:(tc.r+.5)*340/6};
cv.emit('pointerdown',point);cv.emit('pointercancel',point);cv.emit('pointerup',point);assert.equal(touch.t.state.taps,10);
cv.emit('pointerdown',point);cv.emit('pointerdown',{...point,isPrimary:false,pointerId:2});cv.emit('pointerup',point);assert.equal(touch.t.state.taps,10);
cv.emit('pointerdown',point);cv.emit('pointerup',point);assert.equal(touch.t.state.taps,9);
console.log('PASS: mocked DOM boot, keyboard/pointer, preferences, debug, wave progression, beam cap, shop, infinite upgrades, legacy autosave, records, help and synth');
