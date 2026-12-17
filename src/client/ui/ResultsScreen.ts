import type * as Phaser from 'phaser';
import type { LeaderboardEntry, PlayerRecord } from '../../shared/api';
import { GAME_CONFIG } from '../../shared/sim/config';
import { COLORS, textStyle } from '../game/theme';
import { Button } from './Button';
import { drawCard } from './card';

export type MatchSummary = {
  won: boolean;
  knockouts: number;
  survivedMs: number;
  treeIntegrity: number;
};

const WIDTH = 430;
const HEIGHT = 430;

/** End-of-match card with the result, personal best and leaderboard. */
export class ResultsScreen {
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly card: Phaser.GameObjects.Container;
  private readonly body: Phaser.GameObjects.Text;
  private readonly board: Phaser.GameObjects.Text;
  private readonly crown: Phaser.GameObjects.Image;

  constructor(
    scene: Phaser.Scene,
    private readonly summary: MatchSummary,
    onAgain: () => void,
    onMenu: () => void
  ) {
    const { won } = summary;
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
    const title = scene.add.text(0, top + 5, won ? 'VICTORY!' : 'DEFEAT…', textStyle(34, '#ffffff')).setOrigin(0.5);

    const message = won ? 'The Crystal Tree still shines!' : 'The Crystal Tree was shattered.';
    const subtitle = scene.add.text(0, top + 64, message, textStyle(18)).setOrigin(0.5);
    this.body = scene.add
      .text(0, top + 86, '', { ...textStyle(16, COLORS.muted), align: 'center', lineSpacing: 5 })
      .setOrigin(0.5, 0);
    this.board = scene.add
      .text(0, top + 182, 'Loading leaderboard…', {
        ...textStyle(15, COLORS.inkCss, false),
        align: 'center',
        lineSpacing: 5,
      })
      .setOrigin(0.5, 0);
    this.crown = scene.add
      .image(-178, top - 34, 'ui-crown')
      .setDisplaySize(64, 64)
      .setAngle(-18)
      .setVisible(false);
    const y = HEIGHT / 2 - 44;
    const again = new Button(scene, 'Play again', onAgain, { art: 'play', width: 190 }).setPosition(-82, y);
    const menu = new Button(scene, 'Menu', onMenu, { art: 'menu', width: 140 }).setPosition(104, y);

    this.card = scene.add
      .container(0, 0, [panel, ribbon, title, subtitle, this.body, this.board])
      .add([this.crown, again.container, menu.container])
      .setDepth(30);
    this.setRecord(null, false);
    for (const o of [this.dim, this.card]) {
      o.setAlpha(0);
      scene.tweens.add({ targets: o, alpha: 1, duration: 250 });
    }
  }

  setRecord(record: PlayerRecord | null, newBest: boolean): void {
    this.crown.setVisible(newBest);
    const { won, knockouts, survivedMs, treeIntegrity } = this.summary;
    const lines = [
      `${knockouts} blue ${knockouts === 1 ? 'snowman' : 'snowmen'} defeated`,
      won
        ? `${treeIntegrity} of ${GAME_CONFIG.tree.integrity} crystals left`
        : `Held out for ${Math.floor(survivedMs / 1000)} seconds`,
    ];
    if (newBest) lines.push('New personal best!');
    else if (record) lines.push(`Your best: ${record.bestKnockouts} defeated`);
    this.body.setText(lines.join('\n'));
  }

  setLeaderboard(entries: LeaderboardEntry[] | null): void {
    if (!entries) {
      this.board.setText('');
      return;
    }
    if (entries.length === 0) {
      this.board.setText('No scores yet: you could be first!');
      return;
    }
    const rows = entries.map((e) => `${e.rank}. u/${e.username}  ·  ${e.knockouts}`);
    this.board.setText(['TOP DEFENDERS', ...rows].join('\n'));
  }

  layout(width: number, height: number): void {
    this.dim.setSize(width, height);
    // Room for the ribbon and crown, which stick out of the card.
    const k = Math.min(1, (width - 16) / (WIDTH + 22), (height - 16) / (HEIGHT + 74));
    this.card.setPosition(width / 2, height / 2 + 26 * k).setScale(k);
  }
}
