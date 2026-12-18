/** Framework-neutral sprite atlas map for the additional blue classes. */
export type EnemyRole = 'guardian' | 'runner' | 'giant';
export const ACTIONS = ['idle','walk_a','walk_b','windup','release'] as const;
export const OUTFITS = ['full','hat_off','scarf_off','gloves_off'] as const;
export const ENEMY_ROLES: EnemyRole[] = ['guardian','runner','giant'];
export const FRAME_SIZE = 256;
export const frameFor = (hp: number, action: typeof ACTIONS[number]): number => {
  if (!Number.isInteger(hp) || hp < 1 || hp > 4) throw new Error('Use knockout texture at HP 0; standing HP must be 1–4');
  return (4-hp)*ACTIONS.length+ACTIONS.indexOf(action);
};
export const framesFor = (hp:number, name:'walk'|'attack') => name==='walk'
  ? [frameFor(hp,'walk_a'),frameFor(hp,'walk_b')]
  : [frameFor(hp,'windup'),frameFor(hp,'release'),frameFor(hp,'idle')];
export const EFFECTS = ['snowball','impact_small','impact_burst','dizzy_stars','respawn_puff','shield','victory_sparkle','speed_trail'] as const;
