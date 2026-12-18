/** Framework-independent reference rules. Merge with existing game model; do not duplicate state. */
export type Team = 'red' | 'blue';
export type Role = 'soldier' | 'guardian' | 'runner' | 'wizard' | 'giant';
export type Action = 'idle' | 'walk' | 'windup' | 'throw' | 'hit' | 'fall';
export type Vec = { x: number; y: number };
export type Bounds = { left: number; right: number; top: number; bottom: number; mid: number };
export type Unit = { id: string; team: Team; role: Role; hp: number; x: number; y: number; alive: boolean };
export type Reward = 'frost_power' | 'warm_winter' | 'crystal_shield';
export type EventKind = 'none' | 'gift' | 'ice' | 'giant' | 'blizzard' | 'guardians' | 'flank' | 'final_boss';
export const RULES = Object.freeze({ maxUnitHP: 4, maxTreeHP: 5, initialRed: 4, initialBlue: 4,
  redRespawnMs: 2400, blueCap: 14, maxTreeAttackers: 3, treeHitCooldownMs: 1100,
  windupMs: 220, hitMs: 180, fallMs: 560, spawnWarningMs: 900, fixedStepMs: 1000 / 60,
  minSpacing: 25, bodyRadius: 11, maxProjectiles: 48 });
export const CLASSES: Record<Role, {move: number; intervalMs: number; range: number; radius: number}> = {
  soldier: { move: 48, intervalMs: 1300, range: 130, radius: 11 },
  guardian: { move: 34, intervalMs: 1650, range: 105, radius: 13 },
  runner: { move: 74, intervalMs: 1100, range: 95, radius: 10 },
  wizard: { move: 42, intervalMs: 1800, range: 155, radius: 11 },
  giant: { move: 25, intervalMs: 2200, range: 145, radius: 22 },
};
export const ROUNDS: ReadonlyArray<{ round: number; name: string; durationSec: number; spawnEveryMs: number; cap: number; event: EventKind }> = [
  {round:1,name:'First Snow',durationSec:30,spawnEveryMs:7000,cap:6,event:'none'},
  {round:2,name:'Frost Attack',durationSec:35,spawnEveryMs:6000,cap:7,event:'none'},
  {round:3,name:'Christmas Gifts',durationSec:40,spawnEveryMs:5200,cap:8,event:'gift'},
  {round:4,name:'Frozen Lake',durationSec:45,spawnEveryMs:4800,cap:8,event:'ice'},
  {round:5,name:'Snow Giant',durationSec:50,spawnEveryMs:4500,cap:9,event:'giant'},
  {round:6,name:'Blizzard',durationSec:55,spawnEveryMs:4200,cap:10,event:'blizzard'},
  {round:7,name:'Crystal Guardians',durationSec:60,spawnEveryMs:3900,cap:11,event:'guardians'},
  {round:8,name:'Midnight Battle',durationSec:65,spawnEveryMs:3600,cap:12,event:'flank'},
  {round:9,name:'Last Stand',durationSec:70,spawnEveryMs:3300,cap:13,event:'none'},
  {round:10,name:'Christmas Miracle',durationSec:90,spawnEveryMs:3000,cap:14,event:'final_boss'},
];
export function clamp(n:number,min:number,max:number) { return Math.max(min,Math.min(max,n)); }
export function outfit(hp:number): 'full'|'hat_off'|'scarf_off'|'gloves_off'|'fallen' {
  return hp>=4?'full':hp===3?'hat_off':hp===2?'scarf_off':hp===1?'gloves_off':'fallen';
}
export function textureKey(team:Team,hp:number,action:Action): string {
  return hp<=0?`${team}:fallen:fall`:`${team}:${outfit(hp)}:${action}`;
}
export function hitUnit(unit:Unit) {
  if (!unit.alive || unit.hp<=0) return {unit, accessory:null, knockedOut:false};
  const hp=clamp(unit.hp-1,0,RULES.maxUnitHP);
  const accessory=hp===3?'hat':hp===2?'scarf':hp===1?'gloves':null;
  return {unit:{...unit,hp,alive:hp>0},accessory,knockedOut:hp===0};
}
/** Position of feet in logical screen-space; convert pointer via viewport/camera first. */
export function clampDestination(p:Vec,team:Team,b:Bounds,radius=RULES.bodyRadius):Vec {
  const left=team==='red'?b.mid+radius:b.left+radius;
  return {x:clamp(p.x,left,b.right-radius),y:clamp(p.y,b.top+radius,b.bottom-radius)};
}
/** Small steering correction, not teleportation. Apply before position clamp, for living units only. */
export function separation(unit:Unit,all:readonly Unit[],distance:number=RULES.minSpacing):Vec {
  if(!unit.alive) return {x:0,y:0};
  let x=0,y=0;
  for(const other of all){
    if(other.id===unit.id||!other.alive) continue;
    let dx=unit.x-other.x,dy=unit.y-other.y;
    let d=Math.hypot(dx,dy);
    if(d>=distance) continue;
    if(d<0.0001){dx=unit.id<other.id?-1:1;dy=0;d=1;}
    const strength=(distance-d)/distance;
    x+=dx/d*strength;y+=dy/d*strength;
  }
  const mag=Math.hypot(x,y); return mag>1?{x:x/mag,y:y/mag}:{x,y};
}
export function maySpawn(blueAlive:number,round:number) {return blueAlive < Math.min(RULES.blueCap,ROUNDS[clamp(round,1,10)-1].cap);}
export type Tree = {hp:number;shield:number;lastHitMs:number};
export function hitTree(tree:Tree,nowMs:number):Tree{
  if(tree.hp<=0 || nowMs-tree.lastHitMs<RULES.treeHitCooldownMs) return tree;
  return {...tree,hp:tree.shield>0?tree.hp:Math.max(0,tree.hp-1),shield:Math.max(0,tree.shield-1),lastHitMs:nowMs};
}
export type Phase='ready'|'playing'|'round_clear'|'defeat'|'campaign_clear'|'paused';
/** Call after collision resolution for deterministic tie-breaker: destroyed tree loses even at zero time. */
export function outcome(treeHP:number,remainingMs:number,round:number,bossAlive=false):Phase{
  if(treeHP<=0)return 'defeat';
  if(remainingMs<=0 && !bossAlive) return round===10?'campaign_clear':'round_clear';
  return 'playing';
}
export type RewardState={attackIntervalMultiplier:number;restoreDefenders:boolean;nextTreeShield:number};
/** One reward per cleared round, applied only to the next round. No cumulative stacking. */
export function rewardEffects(reward:Reward):RewardState{
  return {attackIntervalMultiplier:reward==='frost_power'?1/1.15:1,
    restoreDefenders:reward==='warm_winter',nextTreeShield:reward==='crystal_shield'?1:0};
}
export function utcDay(date:Date):string{return date.toISOString().slice(0,10);}
/** Deterministic, non-cryptographic RNG. Use for challenge layouts only, never authentication. */
export function seededRandom(seed:string):()=>number{
  let a=2166136261;for(let i=0;i<seed.length;i++){a^=seed.charCodeAt(i);a=Math.imul(a,16777619);}
  return ()=>{a=a+0x6D2B79F5|0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
/** Optional readable score: validated server-side simulation output only, not a raw client claim. */
export function score(roundsCleared:number,kills:number,treeHP:number):number{
  return clamp(Math.floor(roundsCleared),0,10)*1000+clamp(Math.floor(kills),0,999)*10+clamp(Math.floor(treeHP),0,5)*25;
}
