import type * as Phaser from 'phaser';
import { TintModes } from 'phaser';
import type { LeaderboardEntry, PlayerRecord } from '../../shared/api';
import { GAME_CONFIG } from '../../shared/sim/config';
import { ROUND_COUNT } from '../../shared/sim/rounds';
import { COLORS, textStyle, TEXTURES } from '../game/theme';
import { Button } from './Button';
import { drawCard } from './card';

export type MatchSummary = {
  round: number;
  won: boolean;
  knockouts: number;
  survivedMs: number;
  treeIntegrity: number;
  /** This win added a crystal to the tree. */
  earned: boolean;
  /** Crystals on the tree after this match. */
  crystals: number;
};

export type ResultActions = {
  /** The next round after a win (or the same one again), or a retry after a loss. */
  next: () => void;
  menu: () => void;
};

const WIDTH = 430;
const HEIGHT = 440;
const GEM = 30;

/** End-of-round card: the result, the crystals on the tree, the player's best and the leaderboard. */
export class ResultsScreen {
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly card: Phaser.GameObjects.Container;
  private readonly body: Phaser.GameObjects.Text;
  private readonly board: Phaser.GameObjects.Text;
  private readonly crown: Phaser.GameObjects.Image;

  constructor(
    scene: Phaser.Scene,
    private readonly summary: MatchSummary,
    actions: ResultActions
  ) {
    const { won, round, earned, crystals } = summary;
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
    let heading = 'OH NO!';
    if (won) heading = complete && earned ? 'TREE COMPLETE!' : `ROUND ${round} CLEAR!`;
    const title = scene.add.text(0, top + 5, heading, textStyle(30, '#ffffff')).setOrigin(0.5);

    let message = 'The Christmas Tree was knocked over.';
    if (won && complete && earned) message = 'All ten crystals shine. Merry Christmas!';
    else if (earned) message = 'A new crystal shines on the tree!';
    else if (won) message = 'The Christmas Tree still stands!';
    const subtitle = scene.add.text(0, top + 62, message, textStyle(18)).setOrigin(0.5);

    // The tree's crystals: one for each round, lit when earned.
    const gems = Array.from({ length: ROUND_COUNT }, (_, i) => {
      const x = (i - (ROUND_COUNT - 1) / 2) * (GEM + 6);
      const gem = scene.add.image(x, top + 104, TEXTURES.crystal).setDisplaySize(GEM, GEM);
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
      .text(0, top + 130, '', { ...textStyle(16, COLORS.muted), align: 'center', lineSpacing: 5 })
      .setOrigin(0.5, 0);
    this.board = scene.add
      .text(0, top + 226, 'Loading leaderboard…', {
        ...textStyle(15, COLORS.inkCss, false),
        align: 'center',
        lineSpacing: 4,
      })
      .setOrigin(0.5, 0);
    this.crown = scene.add
      .image(-178, top - 34, 'ui-crown')
      .setDisplaySize(64, 64)
      .setAngle(-18)
      .setVisible(complete && earned);
    const y = HEIGHT / 2 - 44;
    let nextLabel = 'Try again';
    if (won) nextLabel = round < ROUND_COUNT ? 'Next round' : 'Play again';
    const next = new Button(scene, nextLabel, actions.next, { art: won ? 'play' : 'restart', width: 190 });
    next.setPosition(-82, y);
    const menu = new Button(scene, 'Menu', actions.menu, { art: 'menu', width: 140 }).setPosition(104, y);

    this.card = scene.add
      .container(0, 0, [panel, ribbon, title, subtitle, ...gems, this.body, this.board])
      .add([this.crown, next.container, menu.container])
      .setDepth(30);
    this.setRecord(null, false);
    for (const o of [this.dim, this.card]) {
      o.setAlpha(0);
      scene.tweens.add({ targets: o, alpha: 1, duration: 250 });
    }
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

  setLeaderboard(entries: LeaderboardEntry[] | null): void {
    if (!entries) {
      this.board.setText('');
      return;
    }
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
