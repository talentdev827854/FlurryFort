import type * as Phaser from 'phaser';
import { TintModes } from 'phaser';
import type { LeaderboardEntry, PlayerRecord } from '../../shared/api';
import { GAME_CONFIG } from '../../shared/sim/config';
import { ROUND_COUNT, roundRules } from '../../shared/sim/rounds';
import type { Reward } from '../../shared/sim/types';
import { COLORS, iconKey, REWARD_INFO, textStyle, TEXTURES } from '../theme';
import { Button } from './Button';
import { drawCard } from './card';

export type MatchSummary = {
  round: number;
  won: boolean;
  knockouts: number;
  survivedMs: number;
  /** Ms of the round that were left when the tree fell (0 on a win). */
  timeLeftMs: number;
  treeIntegrity: number;
  /** This win added a crystal to the tree. */
  earned: boolean;
  /** Crystals on the tree after this match. */
  crystals: number;
  /** Why the round was lost, and one tip for the retry. */
  cause: string;
  hint: string;
};

export type ResultActions = {
  /** The next round after a win (or the same one again), or a retry after a loss. */
  next: () => void;
  menu: () => void;
  share: () => void;
  /** A reward was picked for the next round (null: changed their mind). */
  chooseReward: (reward: Reward | null) => void;
  retryLeaderboard: () => void;
};

const WIDTH = 440;
const HEIGHT = 540;
const GEM = 30;
/** A win with this many hearts or fewer left was a close call. */
const CLOSE_HEARTS = 2;
/** A loss with this little time left was "so close". */
const SO_CLOSE_MS = 15_000;
const REWARDS: Reward[] = ['frost_power', 'warm_winter', 'crystal_shield'];
const CARD_W = 126;
const CARD_H = 92;

/**
 * End-of-round card. The result and stats show at once; the leaderboard loads
 * in the background and never holds up the next round.
 */
export class ResultsScreen {
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly card: Phaser.GameObjects.Container;
  private readonly body: Phaser.GameObjects.Text;
  private readonly board: Phaser.GameObjects.Text;
  private readonly crown: Phaser.GameObjects.Image;
  private readonly rewardCards: { reward: Reward; frame: Phaser.GameObjects.Graphics }[] = [];
  private boardTimer: Phaser.Time.TimerEvent | null = null;
  private chosen: Reward | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly summary: MatchSummary,
    private readonly actions: ResultActions
  ) {
    const { won, round, earned, crystals, treeIntegrity, timeLeftMs } = summary;
    const complete = won && crystals >= ROUND_COUNT;
    const top = -HEIGHT / 2;
    this.dim = scene.add.rectangle(0, 0, 10, 10, 0x123856, 0.45).setOrigin(0).setInteractive().setDepth(29);
    const panel = scene.add.graphics();
    drawCard(panel, 0, 0, WIDTH, HEIGHT);

    // A ribbon across the top edge of the card, with a darker tail on each side.
    const ribbon = scene.add.graphics();
    ribbon.fillStyle(won ? 0x97202b : 0x1b4f7a);
    for (const side of [-1, 1]) {
      ribbon.fillRoundedRect(side * 196 - 28, top - 12, 56, 58, 8);
    }
    ribbon.fillStyle(won ? 0xd62f3c : 0x2c74ad).fillRoundedRect(-180, top - 26, 360, 62, 14);
    ribbon.lineStyle(3, 0xffffff, 0.55).strokeRoundedRect(-174, top - 20, 348, 50, 10);
    let heading = timeLeftMs > 0 && timeLeftMs <= SO_CLOSE_MS ? 'SO CLOSE!' : 'OH NO!';
    if (won) heading = complete && earned ? 'TREE COMPLETE!' : `ROUND ${round} CLEAR!`;
    const title = scene.add.text(0, top + 5, heading, textStyle(30, '#ffffff')).setOrigin(0.5);

    let message = summary.cause;
    if (won && complete && earned) message = 'All ten crystals shine. Merry Christmas!';
    else if (won && treeIntegrity <= CLOSE_HEARTS) message = 'Phew, what a close call! The tree held on.';
    else if (earned) message = 'A new crystal shines on the tree!';
    else if (won) message = 'The Christmas Tree still stands!';
    const subtitle = scene.add
      .text(0, top + 62, message, { ...textStyle(17), align: 'center', wordWrap: { width: WIDTH - 40 } })
      .setOrigin(0.5);

    // The tree's crystals: one for each round, lit when earned.
    const gems = Array.from({ length: ROUND_COUNT }, (_, i) => {
      const x = (i - (ROUND_COUNT - 1) / 2) * (GEM + 6);
      const gem = scene.add.image(x, top + 102, TEXTURES.crystal).setDisplaySize(GEM, GEM);
      if (i >= crystals) gem.setTint(0x8fb3c9).setTintMode(TintModes.FILL).setAlpha(0.45);
      return gem;
    });
    const newGem = earned ? gems[round - 1] : undefined;
    if (newGem) {
      const scale = newGem.scaleX;
      newGem.setScale(scale * 2.2);
      scene.tweens.add({ targets: newGem, scale, duration: 500, delay: 300, ease: 'Back.easeOut' });
    }

    this.body = scene.add
      .text(0, top + 128, '', { ...textStyle(15, COLORS.muted), align: 'center', lineSpacing: 5 })
      .setOrigin(0.5, 0);

    const middle = won && round < ROUND_COUNT ? this.createRewardPicker(top + 212, round + 1) : this.createHint(top + 212);

    this.board = scene.add
      .text(0, top + 330, 'Loading leaderboard…', {
        ...textStyle(14, COLORS.inkCss, false),
        align: 'center',
        lineSpacing: 3,
      })
      .setOrigin(0.5, 0);
    this.board.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      this.board.disableInteractive().setText('Loading leaderboard…');
      this.startBoardTimeout();
      actions.retryLeaderboard();
    });
    this.startBoardTimeout();

    this.crown = scene.add
      .image(-178, top - 34, 'ui-crown')
      .setDisplaySize(64, 64)
      .setAngle(-18)
      .setVisible(complete && earned);
    const y = HEIGHT / 2 - 44;
    let nextLabel = 'Retry round';
    if (won) nextLabel = round < ROUND_COUNT ? 'Next round' : 'Play again';
    const next = new Button(scene, nextLabel, actions.next, { art: won ? 'play' : 'restart', width: 176 });
    next.setPosition(-112, y);
    const share = new Button(scene, 'Share', actions.share, { art: 'resume', width: 112 }).setPosition(42, y);
    const menu = new Button(scene, 'Menu', actions.menu, { art: 'menu', width: 112 }).setPosition(158, y);

    this.card = scene.add
      .container(0, 0, [panel, ribbon, title, subtitle, ...gems, this.body, ...middle, this.board])
      .add([this.crown, next.container, share.container, menu.container])
      .setDepth(30);
    this.setRecord(null, false);
    for (const o of [this.dim, this.card]) {
      o.setAlpha(0);
      scene.tweens.add({ targets: o, alpha: 1, duration: 250 });
    }
  }

  /** Three reward cards for the next round. Tap one to pick it, tap again to drop it. */
  private createRewardPicker(y: number, nextRound: number): Phaser.GameObjects.GameObject[] {
    const { scene } = this;
    const { name } = roundRules(nextRound);
    const label = scene.add
      .text(0, y, `Pick a gift for round ${nextRound}: ${name}`, textStyle(15, COLORS.inkCss))
      .setOrigin(0.5);
    const objects: Phaser.GameObjects.GameObject[] = [label];
    REWARDS.forEach((reward, i) => {
      const x = (i - 1) * (CARD_W + 10);
      const cy = y + 22 + CARD_H / 2;
      const info = REWARD_INFO[reward];
      const frame = scene.add.graphics();
      const icon = scene.add.image(x, cy - 20, iconKey(info.icon)).setDisplaySize(44, 44);
      const title = scene.add.text(x, cy + 12, info.name, textStyle(13, COLORS.inkCss)).setOrigin(0.5);
      const text = scene.add
        .text(x, cy + 30, info.text, { ...textStyle(11, COLORS.muted, false), align: 'center', wordWrap: { width: CARD_W - 10 } })
        .setOrigin(0.5);
      const zone = scene.add.zone(x, cy, CARD_W, CARD_H).setInteractive({ useHandCursor: true });
      const iconScale = icon.scale;
      zone.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
        e.stopPropagation();
        this.chosen = this.chosen === reward ? null : reward;
        this.drawRewardCards();
        this.actions.chooseReward(this.chosen);
        if (this.chosen) {
          icon.setScale(iconScale);
          scene.tweens.add({ targets: icon, scale: iconScale * 1.2, duration: 110, yoyo: true });
        }
      });
      this.rewardCards.push({ reward, frame });
      objects.push(frame, icon, title, text, zone);
    });
    this.drawRewardCards();
    return objects;
  }

  private drawRewardCards(): void {
    this.rewardCards.forEach(({ reward, frame }, i) => {
      const x = (i - 1) * (CARD_W + 10) - CARD_W / 2;
      const y = -HEIGHT / 2 + 234;
      const picked = this.chosen === reward;
      frame.clear();
      frame.fillStyle(picked ? 0xfff3c4 : 0xeef7fd).fillRoundedRect(x, y, CARD_W, CARD_H, 14);
      frame.lineStyle(picked ? 4 : 2, picked ? COLORS.gold : 0x9cc9e6).strokeRoundedRect(x, y, CARD_W, CARD_H, 14);
    });
  }

  /** After a loss: one tip for the retry. After the final win: a star. */
  private createHint(y: number): Phaser.GameObjects.GameObject[] {
    const { scene } = this;
    if (this.summary.won) {
      const star = scene.add.image(0, y + 50, iconKey('victory_star')).setDisplaySize(84, 84);
      scene.tweens.add({ targets: star, angle: 8, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      return [star];
    }
    const plate = scene.add.graphics();
    plate.fillStyle(0xeef7fd).fillRoundedRect(-190, y - 4, 380, 96, 16);
    plate.lineStyle(2, 0x9cc9e6).strokeRoundedRect(-190, y - 4, 380, 96, 16);
    const title = scene.add.text(0, y + 18, 'TIP', textStyle(14, COLORS.goldCss)).setOrigin(0.5).setStroke('#173d5c', 4);
    const tip = scene.add
      .text(0, y + 54, this.summary.hint, { ...textStyle(15, COLORS.inkCss, false), align: 'center', wordWrap: { width: 350 } })
      .setOrigin(0.5);
    return [plate, title, tip];
  }

  private startBoardTimeout(): void {
    this.boardTimer?.remove();
    // Results never wait for the server: after a few seconds, offer a retry.
    this.boardTimer = this.scene.time.delayedCall(3500, () => this.setLeaderboard(null));
  }

  setRecord(record: PlayerRecord | null, newBest: boolean): void {
    const { won, knockouts, survivedMs, treeIntegrity, crystals } = this.summary;
    const hearts = GAME_CONFIG.tree.integrity;
    const lines = [
      `${crystals} of ${ROUND_COUNT} crystals on your tree`,
      `${knockouts} blue ${knockouts === 1 ? 'snowman' : 'snowmen'} defeated  ·  ` +
        (won ? `${treeIntegrity} of ${hearts} hearts left` : `held out ${Math.floor(survivedMs / 1000)} s`),
    ];
    if (newBest) lines.push('New personal best!');
    else if (record) lines.push(`Your best: ${record.bestKnockouts} defeated in one round`);
    this.body.setText(lines.join('\n'));
  }

  /** Show the leaderboard, or (null) a note that it could not load, with a retry. */
  setLeaderboard(entries: LeaderboardEntry[] | null): void {
    this.boardTimer?.remove();
    this.boardTimer = null;
    if (!entries) {
      this.board.setText('Leaderboard unavailable  ·  Tap to retry').setColor('#2c74ad');
      this.board.setInteractive({ useHandCursor: true });
      return;
    }
    this.board.disableInteractive().setColor(COLORS.inkCss);
    if (entries.length === 0) {
      this.board.setText('No trees lit yet: yours could be first!');
      return;
    }
    const rows = entries.map((e) => `${e.rank}. u/${e.username}  ·  ${e.crystals} ${e.crystals === 1 ? 'crystal' : 'crystals'}`);
    this.board.setText(['BRIGHTEST TREES', ...rows].join('\n'));
  }

  layout(width: number, height: number): void {
    this.dim.setSize(width, height);
    // Room for the ribbon and crown, which stick out of the card.
    const k = Math.min(1, (width - 16) / (WIDTH + 22), (height - 16) / (HEIGHT + 74));
    this.card.setPosition(width / 2, height / 2 + 26 * k).setScale(k);
  }
}
