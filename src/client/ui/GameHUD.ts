import type * as Phaser from 'phaser';
import { overtimeLeft, timeLeft } from '../../shared/sim/battle';
import { GAME_CONFIG } from '../../shared/sim/config';
import { ROUND_COUNT } from '../../shared/sim/rounds';
import type { GameState } from '../../shared/sim/types';
import { isMuted, setMuted } from '../audio/sfx';
import { COLORS, iconKey, REWARD_INFO, textStyle, TEXTURES } from '../theme';
import { drawPlate } from './card';

export const HUD_HEIGHT = 62;
const PLATE_Y = 8;
const PLATE_H = 46;
/** The timer turns red for the last seconds. */
const HURRY_SECONDS = 10;

const formatTime = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Top bar: blue snowmen defeated, the round and its time left, the Christmas Tree's hearts, pause and sound. */
export class GameHUD {
  private readonly plates: Phaser.GameObjects.Graphics;
  private readonly progress: Phaser.GameObjects.Graphics;
  private readonly flake: Phaser.GameObjects.Image;
  private readonly defeatedLabel: Phaser.GameObjects.Text;
  private readonly defeated: Phaser.GameObjects.Text;
  private readonly time: Phaser.GameObjects.Text;
  private readonly roundLabel: Phaser.GameObjects.Text;
  private readonly treeLabel: Phaser.GameObjects.Text;
  private readonly pips: Phaser.GameObjects.Image[];
  private readonly pause: Phaser.GameObjects.Image;
  private readonly sound: Phaser.GameObjects.Image;
  private readonly muteLine: Phaser.GameObjects.Graphics;
  /** Shown while a Crystal Shield protects the tree. */
  private readonly shieldIcon: Phaser.GameObjects.Image;
  /** The reward helping this round (Frost Power, or Warm Winter until it is used). */
  private readonly rewardIcon: Phaser.GameObjects.Image;
  private timer = { x: 0, w: 0 };
  private shown = { defeated: 0, seconds: -1, integrity: -1, progress: -1 };
  private pipScale = 1;
  private round = 0;
  private compact = false;

  constructor(
    private readonly scene: Phaser.Scene,
    onPause: () => void
  ) {
    this.plates = scene.add.graphics();
    this.progress = scene.add.graphics();
    this.flake = scene.add.image(0, 0, 'ui-snowflake');
    this.defeatedLabel = scene.add.text(0, 0, 'DEFEATED', textStyle(11, '#cfeaff')).setOrigin(0, 0.5);
    this.defeated = scene.add.text(0, 0, '0', textStyle(22, '#ffffff')).setOrigin(0, 0.5);
    this.time = scene.add.text(0, 0, '', textStyle(20, '#ffffff')).setOrigin(0.5);
    this.roundLabel = scene.add.text(0, 0, '', textStyle(11, COLORS.goldCss)).setOrigin(0.5);
    this.treeLabel = scene.add.text(0, 0, 'CHRISTMAS TREE', textStyle(11, COLORS.goldCss)).setOrigin(0.5);
    this.pips = Array.from({ length: GAME_CONFIG.tree.integrity }, () => scene.add.image(0, 0, TEXTURES.heart));
    this.pause = this.iconButton('ui-pause', onPause);
    this.sound = this.iconButton('ui-sound', () => {
      setMuted(!isMuted());
      this.muteLine.setVisible(isMuted());
    });
    this.muteLine = scene.add.graphics().setVisible(isMuted());
    this.shieldIcon = scene.add.image(0, 0, iconKey('crystal_shield')).setVisible(false);
    this.rewardIcon = scene.add.image(0, 0, iconKey('frost_power')).setVisible(false);
    // Created back to front; the shared depth keeps that order above the field.
    for (const o of [this.plates, this.progress, this.flake, this.defeatedLabel, this.defeated, this.time, this.roundLabel]) {
      o.setDepth(10);
    }
    for (const o of [this.treeLabel, ...this.pips, this.pause, this.sound, this.muteLine, this.shieldIcon, this.rewardIcon]) {
      o.setDepth(10);
    }
  }

  private iconButton(texture: string, onClick: () => void): Phaser.GameObjects.Image {
    const icon = this.scene.add.image(0, 0, texture).setInteractive({ useHandCursor: true });
    icon.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      onClick();
    });
    return icon;
  }

  private setRoundLabel(): void {
    this.roundLabel.setText(this.compact ? `ROUND ${this.round}` : `ROUND ${this.round} / ${ROUND_COUNT}`);
  }

  layout(width: number): void {
    const compact = width < 640;
    this.compact = compact;
    this.setRoundLabel();
    const pad = compact ? 8 : 14;
    const gap = compact ? 4 : 8;
    const mid = PLATE_Y + PLATE_H / 2;
    const g = this.plates.clear();

    const leftW = compact ? 76 : 142;
    drawPlate(g, pad, PLATE_Y, leftW, PLATE_H, COLORS.plateEdge);
    const flakeSize = compact ? 22 : 32;
    this.flake.setDisplaySize(flakeSize, flakeSize).setPosition(pad + flakeSize / 2 + 8, mid);
    const textX = pad + flakeSize + 14;
    this.defeatedLabel.setVisible(!compact).setPosition(textX, mid - 11);
    this.defeated.setPosition(textX, compact ? mid : mid + 7);

    const r = compact ? 17 : 21;
    const soundX = width - pad - r;
    const pauseX = soundX - r * 2 - gap;
    for (const x of [pauseX, soundX]) {
      g.fillStyle(0x0e3554, 0.3).fillCircle(x, mid + 3, r);
      g.fillStyle(0xeaf6fe).fillCircle(x, mid, r);
      g.lineStyle(2.5, 0x5aa5d3).strokeCircle(x, mid, r);
    }
    this.pause.setDisplaySize(r * 1.25, r * 1.25).setPosition(pauseX, mid);
    this.sound.setDisplaySize(r * 1.25, r * 1.25).setPosition(soundX, mid);
    const slash = r * 0.6;
    this.muteLine.clear().lineStyle(4, 0xd62f3c).lineBetween(soundX - slash, mid + slash, soundX + slash, mid - slash);

    const pip = compact ? 17 : 23;
    const treeW = pip * this.pips.length + (compact ? 12 : 30);
    const treeX = pauseX - r - gap - treeW;
    drawPlate(g, treeX, PLATE_Y, treeW, PLATE_H, COLORS.gold);
    this.treeLabel.setText(compact ? 'TREE' : 'CHRISTMAS TREE').setPosition(treeX + treeW / 2, PLATE_Y + 12);
    this.pips.forEach((p, i) => {
      const x = treeX + treeW / 2 + (i - (this.pips.length - 1) / 2) * pip;
      p.setDisplaySize(pip - 2, pip - 2).setPosition(x, PLATE_Y + 31);
    });
    this.pipScale = this.pips[0]?.scale ?? 1;
    const badge = compact ? 22 : 28;
    this.shieldIcon.setDisplaySize(badge, badge).setPosition(treeX + 2, PLATE_Y + PLATE_H - 4);
    this.rewardIcon.setDisplaySize(badge, badge).setPosition(pad + leftW - 2, PLATE_Y + PLATE_H - 4);

    // Centered on the screen, unless the side plates are in the way.
    const timeW = compact ? 76 : 112;
    const from = pad + leftW + gap;
    const to = treeX - gap;
    const x = Math.max(from + timeW / 2, Math.min(width / 2, to - timeW / 2));
    drawPlate(g, x - timeW / 2, PLATE_Y, timeW, PLATE_H, COLORS.gold);
    this.roundLabel.setPosition(x, PLATE_Y + 10);
    this.time.setPosition(x, mid + 3);
    this.timer = { x, w: timeW - 24 };
    this.shown = { ...this.shown, seconds: -1, integrity: -1, progress: -1 };
  }

  update(state: GameState): void {
    if (state.round.number !== this.round) {
      this.round = state.round.number;
      this.setRoundLabel();
    }
    if (state.knockouts !== this.shown.defeated) {
      this.shown.defeated = state.knockouts;
      this.defeated.setText(String(state.knockouts)).setScale(1.35);
      this.scene.tweens.add({ targets: this.defeated, scale: 1, duration: 200, ease: 'Quad.easeOut' });
    }

    // In the final round's overtime the clock counts down the time left to beat the giant.
    const overtime = state.overtime;
    const seconds = Math.ceil((overtime ? overtimeLeft(state) : timeLeft(state)) / 1000);
    if (seconds !== this.shown.seconds) {
      this.shown.seconds = seconds;
      this.time.setText(formatTime(seconds)).setColor(overtime || seconds <= HURRY_SECONDS ? '#ff9aa5' : '#ffffff');
      if (overtime) this.roundLabel.setText(this.compact ? 'GIANT!' : 'BEAT THE GIANT!');
    }

    const left = Math.round(
      (overtime ? overtimeLeft(state) / GAME_CONFIG.events.overtimeMs : timeLeft(state) / state.round.durationMs) *
        this.timer.w
    );
    if (left !== this.shown.progress) {
      this.shown.progress = left;
      const { x, w } = this.timer;
      const y = PLATE_Y + PLATE_H - 7;
      this.progress.clear().fillStyle(0x0e3554, 0.7).fillRoundedRect(x - w / 2, y, w, 4, 2);
      if (left > 3) this.progress.fillStyle(COLORS.ice).fillRoundedRect(x - w / 2, y, left, 4, 2);
    }

    if (state.treeIntegrity !== this.shown.integrity) {
      const lost = this.shown.integrity > state.treeIntegrity;
      this.shown.integrity = state.treeIntegrity;
      this.pips.forEach((p, i) => p.setAlpha(i < state.treeIntegrity ? 1 : 0.2));
      const pip = this.pips[state.treeIntegrity];
      if (lost && pip) {
        pip.setScale(this.pipScale * 1.7);
        this.scene.tweens.add({ targets: pip, scale: this.pipScale, duration: 350, ease: 'Back.easeOut' });
      }
    }

    this.shieldIcon.setVisible(state.treeShields > 0);
    const reward = state.reward === 'frost_power' || (state.reward === 'warm_winter' && state.warmWinter === 'armed');
    if (reward && state.reward && !this.rewardIcon.visible) this.rewardIcon.setTexture(iconKey(REWARD_INFO[state.reward].icon));
    this.rewardIcon.setVisible(reward);
  }

  setPaused(paused: boolean): void {
    this.pause.setTexture(paused ? 'ui-play' : 'ui-pause');
  }
}
