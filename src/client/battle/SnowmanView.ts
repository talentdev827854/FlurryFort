import * as Phaser from 'phaser';
import { outfitStage } from '../../shared/sim/entities';
import type { OutfitStage, Snowman, SnowmanStatus } from '../../shared/sim/types';
import {
  COLORS,
  FOOT_OFFSET,
  FRAME_SIZE,
  FRAMES,
  iconKey,
  ROLE_SCALE,
  SNOWMAN_FOOT_Y,
  SNOWMAN_HEIGHT,
  TEXTURES,
} from '../theme';

const BASE_SCALE = SNOWMAN_HEIGHT / FRAME_SIZE;
/** The fallen pose is wider than a frame, so the sheet holds it a little smaller. */
const FALLEN_SCALE = 1.12;
/** Size and height above the feet of the worn clothes, so loose ones start where they were. */
const CLOTHES = [
  { item: 'hat', size: 40, height: 60 },
  { item: 'scarf', size: 32, height: 27 },
  { item: 'mittens', size: 36, height: 22 },
] as const;
/** How long the throwing pose shows after a throw. */
const THROW_POSE_MS = 240;
/** The snowman holds up a snowball this long before its next throw is ready. */
const READY_MS = 280;

/** Shadow size in world units. */
const SHADOW_WIDTH = 46;
/** World units walked per step. */
const STEP_LENGTH = 15;
/** How high each walking hop goes, world units. */
const STEP_HOP = 4;

/**
 * Animation values, each a plain number that tweens or the per-frame update
 * change. They are combined into the sprite transform every frame, so several
 * animations (e.g. a glide and a flinch) can run together without fighting.
 */
type Anim = {
  /** Extra height while dropping in from the sky. */
  drop: number;
  /** 0..1 squash and tilt from a hit. */
  flinch: number;
  /** 0..1 forward lean from a throw. */
  lean: number;
  /** 0..1 bounce while settling after a fall. */
  settle: number;
  /** Walk cycle phase (radians). */
  walk: number;
  /** 0..1 how much the walk cycle shows (eases in and out). */
  walking: number;
};

/** Draws one snowman. All game rules live in the simulation; this only mirrors it. */
export class SnowmanView {
  readonly container: Phaser.GameObjects.Container;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly ring: Phaser.GameObjects.Graphics;
  /** A guardian's ice shield, or the danger ring under the boss. */
  private readonly extra: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics | null = null;
  private readonly shadowScale: number;
  /** Sprite scale: bigger for the giant, smaller for runners. */
  private readonly base: number;
  private readonly size: number;
  private readonly breathPhase = Math.random() * Math.PI * 2;
  private readonly anim: Anim = { drop: 0, flinch: 0, lean: 0, settle: 0, walk: 0, walking: 0 };
  private status: SnowmanStatus;
  private stage: OutfitStage;
  private throwLeft = 0;
  private cheering = false;
  private readonly tracks: Phaser.GameObjects.Graphics;
  private readonly prints: { x: number; y: number; age: number }[] = [];
  private spacing = 0;
  private selected = false;
  private lastX: number;
  private lastY: number;
  private facing = 1;

  constructor(
    private readonly scene: Phaser.Scene,
    snowman: Snowman,
    private readonly layers: {
      units: Phaser.GameObjects.Container;
      ground: Phaser.GameObjects.Container;
      fx: Phaser.GameObjects.Container;
    }
  ) {
    this.tracks = scene.add.graphics();
    layers.ground.add(this.tracks);
    this.status = snowman.status;
    this.lastX = snowman.x;
    this.lastY = snowman.y;
    this.facing = snowman.facing;
    this.size = ROLE_SCALE[snowman.role];
    this.base = BASE_SCALE * this.size;

    this.shadow = scene.add.image(0, FOOT_OFFSET, TEXTURES.shadow);
    this.shadowScale = (SHADOW_WIDTH * this.size) / this.shadow.width;
    this.shadow.setScale(this.shadowScale);

    this.ring = scene.add.graphics();
    this.drawRing(snowman);
    this.ring.setVisible(false);

    // Anchored at the feet, so squash and tilt pivot on the ground.
    this.stage = outfitStage(snowman);
    this.sprite = scene.add.image(0, FOOT_OFFSET, TEXTURES[snowman.team], this.stage);
    this.sprite.setOrigin(0.5, SNOWMAN_FOOT_Y);
    this.sprite.setScale(this.base);

    const parts: Phaser.GameObjects.GameObject[] = [this.ring, this.shadow];
    if (snowman.boss) {
      // The boss stands on a pulsing red ring, so it is easy to find.
      const g = scene.add.graphics();
      g.fillStyle(0xd62f3c, 0.18).fillEllipse(0, FOOT_OFFSET, 96, 34);
      g.lineStyle(3, 0xd62f3c, 0.85).strokeEllipse(0, FOOT_OFFSET, 96, 34);
      this.extra = g;
      parts.push(g);
    }
    parts.push(this.sprite);
    if (snowman.role === 'guardian') {
      // An ice shield held in front.
      this.extra = scene.add.image(0, FOOT_OFFSET - 26, iconKey('crystal_shield')).setDisplaySize(34, 34);
      parts.push(this.extra);
    }
    this.container = scene.add.container(snowman.x, snowman.y, parts);
    layers.units.add(this.container);
  }

  private drawRing(s: Snowman): void {
    const g = this.ring;
    g.clear();
    // Attack range, so the player can see what a position covers.
    g.fillStyle(COLORS.ice, 0.1);
    g.fillCircle(0, 0, s.stats.attackRange);
    g.lineStyle(2, 0xffffff, 0.7);
    g.strokeCircle(0, 0, s.stats.attackRange);
    // Selection ring on the ground around the shadow.
    g.fillStyle(COLORS.ice, 0.35);
    g.fillEllipse(0, FOOT_OFFSET, 70, 26);
    g.lineStyle(3, 0x269ed0, 0.9);
    g.strokeEllipse(0, FOOT_OFFSET, 70, 26);
  }

  /** Picked up by a tap: shows its ring and range until it is sent somewhere. */
  setSelected(selected: boolean): void {
    this.selected = selected;
  }

  /**
   * Mirror the simulation state and advance the animations.
   * @param rotation the world rotation, undone here so snowmen always stand upright
   * @param screenFacing -1 / 1 to face left / right on screen, or 0 to keep the current facing
   */
  sync(s: Snowman, rotation: number, screenFacing: number, dtMs: number): void {
    this.glide(s, s.x - this.lastX, s.y - this.lastY, rotation, dtMs);
    this.lastX = s.x;
    this.lastY = s.y;
    this.container.setRotation(-rotation);
    this.ring.setVisible(this.selected && s.status === 'alive');
    if (screenFacing !== 0) this.facing = screenFacing < 0 ? -1 : 1;

    if (s.status !== this.status) this.changeStatus(s.status);
    const stage = outfitStage(s);
    if (stage !== this.stage) {
      // A strong hit, or several between two frames, can take more than one piece.
      for (const piece of CLOTHES.slice(this.stage, stage)) this.detach(s, piece);
      this.stage = stage;
    }
    this.throwLeft = Math.max(0, this.throwLeft - dtMs);
    this.animate(s);
    this.sprite.setFrame(this.pickFrame(s));
    // Just back from a knockout: blinks while snowballs fly past.
    this.sprite.setAlpha(s.invulnerableLeft > 0 && Math.floor(this.scene.time.now / 90) % 2 === 0 ? 0.45 : 1);
    this.updateExtra(s);
  }

  private updateExtra(s: Snowman): void {
    const { extra } = this;
    if (!extra) return;
    extra.setVisible(s.status === 'alive');
    if (extra instanceof Phaser.GameObjects.Image) {
      // The shield is held on the side the snowman faces, and bobs with its steps.
      extra.setPosition(this.facing * 22, this.sprite.y - 26).setFlipX(this.facing < 0);
    } else {
      extra.setAlpha(0.55 + 0.45 * Math.sin(this.scene.time.now / 200));
    }
  }

  /** Warm Winter: a golden glow as the snowman's clothes come back. */
  warmGlow(): void {
    const glow = this.scene.add.image(0, FOOT_OFFSET - 40, TEXTURES.sparkle).setScale(0.1).setTint(0xffb347);
    this.container.add(glow);
    this.scene.tweens.add({ targets: glow, scale: 0.55, alpha: 0, angle: 120, duration: 700, onComplete: () => glow.destroy() });
    this.stage = 0;
  }

  /** Every pose is drawn in each outfit stage, so the snowman keeps the clothes it has left. */
  private pickFrame(s: Snowman): number {
    if (s.status !== 'alive') return FRAMES.fallen;
    const { stage } = this;
    if (this.cheering) return stage;
    // The follow-through is only drawn fully dressed; otherwise the empty hand shows the ball has gone.
    if (this.throwLeft > 0) return stage === 0 ? FRAMES.throw : stage;
    if (this.anim.walking > 0.4) return Math.sin(this.anim.walk) > 0 ? FRAMES.walk + stage : stage;
    if (s.cooldownLeft > 0 && s.cooldownLeft <= READY_MS) return FRAMES.windUp + stage;
    return stage;
  }

  /** A piece of clothing flies off backwards. */
  private detach(s: Snowman, { item, size, height }: (typeof CLOTHES)[number]): void {
    const y = this.sprite.y - height * this.size;
    const piece = this.scene.add.image(0, y, `${s.team}-${item}`);
    piece.setScale((size * this.size) / piece.width).setFlipX(this.facing < 0);
    this.container.add(piece);
    const direction = -this.facing;
    this.scene.tweens.add({ targets: piece, x: direction * 52, angle: direction * 200, duration: 450 });
    this.scene.tweens.add({
      targets: piece,
      y: y - 30,
      duration: 170,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.scene.tweens.add({
          targets: piece,
          y: FOOT_OFFSET,
          alpha: 0,
          duration: 280,
          ease: 'Quad.easeIn',
          onComplete: () => piece.destroy(),
        });
      },
    });
  }

  private glide(s: Snowman, dx: number, dy: number, rotation: number, dtMs: number): void {
    const a = this.anim;
    const distance = Math.hypot(dx, dy);
    const moving = s.status === 'alive' && this.status === 'alive' &&
      a.drop === 0 && distance > 0.008 * dtMs && distance > 0;
    const ease = 1 - Math.exp(-dtMs / 75);
    a.walking += (Number(moving) - a.walking) * ease;

    // Snowmen walk in a straight line; each step is a little hop (see animate).
    if (moving) a.walk += (distance * Math.PI) / STEP_LENGTH;
    const { x, y } = s;
    this.container.setPosition(x, y);

    this.spacing = moving ? this.spacing + distance : 0;
    if (this.spacing >= 9) {
      this.spacing %= 9;
      this.prints.push({ x, y, age: 0 });
      if (this.prints.length > 5) this.prints.shift();
    }
    this.tracks.clear();
    for (const mark of this.prints) {
      mark.age += dtMs;
      const fade = Math.max(0, 1 - mark.age / 1150);
      this.tracks.fillStyle(0x80a8c9, fade * 0.55);
      this.tracks.fillEllipse(
        mark.x + Math.sin(rotation) * FOOT_OFFSET,
        mark.y + Math.cos(rotation) * FOOT_OFFSET,
        8 + fade * 6,
        5 + fade * 4
      );
    }
    while (this.prints[0] && this.prints[0].age >= 1150) this.prints.shift();
  }

  private animate(s: Snowman): void {
    const a = this.anim;
    const hop = this.cheering ? Math.abs(Math.sin(this.scene.time.now / 170 + this.breathPhase)) * 12 : 0;
    // A snowman has no knees: it walks in small hops, one per step.
    const step = Math.abs(Math.sin(a.walk));
    const height = a.drop + hop + step * STEP_HOP * a.walking;
    const alive = s.status === 'alive';
    const breath = alive
      ? Math.sin(this.scene.time.now / 260 + this.breathPhase) * 0.02 * (1 - a.walking)
      : 0;
    // Barely standing on its last bit of health.
    const wobble = alive && this.stage === 3 ? Math.sin(this.scene.time.now / 110 + this.breathPhase) * 0.07 : 0;

    // Combine every effect into one transform.
    // Squashed a little as each hop lands.
    const landing = (1 - step) * 0.06 * a.walking;
    const squash = 1 - 0.1 * a.flinch - 0.22 * a.settle + breath - landing;
    const stretch = 1 + 0.12 * a.flinch + 0.14 * a.settle - breath * 0.5 + landing * 0.6;
    const tilt =
      wobble +
      Math.sin(a.walk) * 0.05 * a.walking + // rock gently from foot to foot
      this.facing * 0.16 * a.lean - // lean into a throw
      this.facing * 0.18 * a.flinch; // knocked back by a hit
    const scale = alive ? this.base : this.base * FALLEN_SCALE;
    this.sprite.setFlipX(this.facing < 0);
    this.sprite.setScale(scale * stretch, scale * squash);
    this.sprite.setRotation(tilt);
    this.sprite.setY(FOOT_OFFSET - height);

    // The shadow stays on the ground: smaller and fainter the higher the snowman is.
    const shadowK = Math.max(0.35, 1 - height / 70);
    this.shadow.setScale(this.shadowScale * shadowK * (alive ? 1 : 1.6), this.shadowScale * shadowK);
    this.shadow.setAlpha(0.45 + 0.55 * shadowK);
  }

  private changeStatus(next: SnowmanStatus): void {
    const prev = this.status;
    this.status = next;
    this.scene.tweens.killTweensOf(this.anim);
    this.anim.flinch = 0;
    this.anim.lean = 0;

    if (next === 'defeated') {
      this.anim.settle = 1;
      this.scene.tweens.add({ targets: this.anim, settle: 0, duration: 420, ease: 'Bounce.easeOut' });
    } else if (next === 'respawning') {
      this.container.setVisible(false);
      this.puff();
    } else if (next === 'alive') {
      this.container.setVisible(true);
      this.anim.settle = 0;
      if (prev !== 'alive') this.dropIn();
    }
  }

  /** The fallen snowman vanishes in a cloud of snow. */
  private puff(): void {
    const { x, y, rotation } = this.container;
    const puff = this.scene.add.image(x, y, TEXTURES.puff).setRotation(rotation).setScale(0.3);
    this.layers.fx.add(puff);
    this.scene.tweens.add({
      targets: puff,
      scale: 0.8,
      alpha: 0,
      duration: 420,
      ease: 'Quad.easeOut',
      onComplete: () => puff.destroy(),
    });
  }

  /** Fall from the sky and bounce, for respawns and reinforcements. */
  dropIn(): void {
    this.anim.drop = 90;
    this.scene.tweens.add({ targets: this.anim, drop: 0, duration: 520, ease: 'Bounce.easeOut' });
  }

  /** Lean into a throw. */
  throwPose(): void {
    if (this.status !== 'alive') return;
    this.throwLeft = THROW_POSE_MS;
    this.scene.tweens.add({ targets: this.anim, lean: 1, duration: 90, yoyo: true, ease: 'Quad.easeOut' });
  }

  /** Hop for joy when the team has won. */
  cheer(): void {
    this.cheering = this.status === 'alive';
  }

  /** Squash and tilt back when hit, with surprise marks over the head. */
  flinch(): void {
    if (this.status !== 'alive') return;
    const marks = this.scene.add.image(this.facing * 25 * this.size, FOOT_OFFSET - 72 * this.size, TEXTURES.hitMarks);
    const scale = 26 / marks.width;
    marks.setFlipX(this.facing < 0).setScale(scale * 0.5);
    this.container.add(marks);
    this.scene.tweens.add({ targets: marks, scale, duration: 110, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: marks, alpha: 0, delay: 170, duration: 150, onComplete: () => marks.destroy() });
    this.anim.flinch = 1;
    this.scene.tweens.add({ targets: this.anim, flinch: 0, duration: 240, ease: 'Quad.easeOut' });
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.anim);
    this.tracks.destroy();
    this.container.destroy();
  }
}
