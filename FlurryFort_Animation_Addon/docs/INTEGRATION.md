# Additional character animation and effects — integration guide

This add-on supplements your earlier FlurryFort upgrade ZIP; it does not replace or modify your running project. All graphics are transparent PNG. The new guardian, runner and giant are blue-team AI roles, consistent with the original design. Keep existing red soldiers and standard blue soldiers. New red class art is not included. The visual sheets are generated pose sequences, not hand-authored skeletal animations; use the supplied reference atlas/frames, add tweens for smooth motion, inspect all outfit consistency, and only enable production classes after QA.

## State machine
- HP always controls outfit: 4 full; 3 hat off; 2 hat and scarf off; 1 hat, scarf and mittens off; 0 fallen without those accessories. Keep outfit and action independent.
- Idle: small breathing tween. Walk: alternate two step poses at 7–9 fps. Attack: windup 220ms, release pose for 140ms, return to idle/walk after recovery; simulation releases exactly one projectile. A visual animation must never deal damage or schedule a second projectile.
- On valid hit: reduce HP first, set the new outfit frame, visually recoil (small 5–7px offset, rotate 4–6 degrees for 100–180ms, then settle), spawn appropriate accessory, white impact puff and occasional dizzy stars. Keep actual position/hitbox separate from visual offset. If hit during windup, cancel pending release using the existing generation/attack token.
- On HP 0: immediately mark not alive, release attack slot/selection and cancel future attacks, use fallen texture, play snow puff and fade after 560ms. Blue units are removed; wave director handles new spawns. Red existing units use their own respawn logic. No hat/scarf/mittens on fallen sprite.
- Always keep the 4 clothing stages for each living action. Do not revert to healthy outfit when walk or attack begins. Any generated pose that accidentally retains a discarded accessory must be corrected or replaced with matching-state existing artwork before release; never fallback to healthy art.

## Phaser 3 reference wiring
The examples are illustrative and must be integrated with your actual code, which has not been provided. Asset URL is for a standard `public/assets/` layout. Adapt to your Devvit bundler's URL convention; test for 404s.

```ts
import {ENEMY_ROLES, FRAME_SIZE, frameFor, framesFor, EFFECTS} from './animation-map';
const root = '/assets/upgrade';
// Preload once in your scene; only enable verified atlases.
for (const role of ENEMY_ROLES) {
  this.load.spritesheet(`blue:${role}`, `${root}/animations/${role}/atlas.png`,
    {frameWidth:FRAME_SIZE, frameHeight:FRAME_SIZE});
  this.load.image(`blue:${role}:fallen`, `${root}/animations/${role}/fallen.png`);
}
for (const fx of EFFECTS) this.load.image(`fx:${fx}`, `${root}/effects/${fx}.png`);
```

Register walk loops with unique role+HP keys. For throw visuals, set exact frame at simulation time rather than letting a sprite animation determine hit physics:

```ts
for (const role of ENEMY_ROLES) for (const hp of [4,3,2,1]) {
  const key = `blue:${role}:${hp}:walk`;
  if (!this.anims.exists(key)) this.anims.create({key,
    frames: framesFor(hp,'walk').map(frame=>({key:`blue:${role}`,frame})),
    frameRate:8, repeat:-1});
}
// Called when action/HP changes, not every rendered frame.
function drawUnit(unit, sprite) {
  if (unit.hp <= 0) {
    sprite.anims.stop(); sprite.setTexture(`blue:${unit.role}:fallen`); return;
  }
  if (unit.action === 'walk') {
    const key=`blue:${unit.role}:${unit.hp}:walk`;
    sprite.play(key,true); return;
  }
  sprite.anims.stop();
  const frame = frameFor(unit.hp,unit.action==='windup'?'windup':unit.action==='throw'?'release':'idle');
  sprite.setTexture(`blue:${unit.role}`,frame);
}
```

Create sprite with `setOrigin(0.5, 1)` and a constant logical role scale. Change display scale only by role, not frame. In production use `container` or visual child for squash/lean/recoil; keep physical foot position and collider separate. Set visible depth from foot Y. For mirrored targets use `setFlipX()` if art is suited to it. For attack, spawn existing snowball projectile at the hand position; the atlas release pose is visual, not projectile state. The windup art may contain a held snowball; do not spawn the flying projectile before release. If any generated release pose contains another snowball, prefer an existing clean release frame or hide held prop by using the same outfit idle frame as release.

## Effects (both teams)

Suggested FX timing:
- `snowball` pooled projectile, 8–14 logical px; use actual game-space collision.
- `impact_small` scale 0.65 → 1.15, alpha 1 → 0 over 180–250ms.
- `impact_burst` scale 0.5 → 1.3, fade over 280ms for strong hit/KO.
- `dizzy_stars` over knocked-out/hit character, orbit/rotate gently for 400ms.
- `respawn_puff` scale 0.6 → 1.25, fade over 350ms.
- `shield` around tree or unit, 250ms pulse then fade, never obscure tree health.
- `victory_sparkle` on the crystal insertion and celebration for 600ms.
- `speed_trail` behind runner/cosmetic bonus, fade 100–180ms.

```ts
// Reusable visual-only effect. In heavy waves use a sprite pool instead of allocation.
function impactFx(scene, x, y, big=false) {
  const fx=scene.add.image(x,y,big?'fx:impact_burst':'fx:impact_small')
    .setDisplaySize(big?38:24,big?38:24).setDepth(2000);
  scene.tweens.add({targets:fx,scaleX:fx.scaleX*1.35,scaleY:fx.scaleY*1.35,
    alpha:0,duration:big?280:200,onComplete:()=>fx.destroy()});
}
```

Use existing team hat/scarf/glove accessory images during damage progression, not effects that accidentally recolor a blue fighter red. Limit visible text and effect sprites, avoid rapid flashes, support reduced motion and stop effects on scene shutdown.

## Test before enabling
- [ ] Compare all 20 pose frames per role against the intended row status; correct generated inconsistencies. No hat returns on throw, no scarf/mitten after removal.
- [ ] Walk and attack loops use same ground pivot; no sliding, clipping, detached props or neighboring sprite pixels.
- [ ] Hit in windup and KO on same update: no duplicate projectile, no attacking dead units, no duplicate score.
- [ ] At HP0 use only fallen art, no headwear/scarf/gloves; verify the gesture is nonviolent/comical.
- [ ] Blue roles are distinct at small viewport size; giant role uses size appropriately but no hidden HP.
- [ ] Red and blue both use impact effects, existing red soldiers still render unchanged.
- [ ] 14 active blues stress test: pooled effects, no overlapping tree attack slots, no long stutter.
- [ ] Test fullscreen and mobile; maintain readability at 320px width.

Reference: https://docs.phaser.io/phaser/concepts/animations (use version matching your project). This add-on is asset and integration support; no actual Phaser app is bundled or tested.
