import Phaser from "phaser";
import { GAME } from "../gameConfig";
import { Snowman } from "../entities/Snowman";
import { CrystalTree } from "../entities/CrystalTree";
import { DragController } from "../systems/DragController";
import { CombatSystem } from "../systems/CombatSystem";
import { BlueSpawnSystem } from "../systems/BlueSpawnSystem";
import { HUD } from "../ui/HUD";
import { RespawnSystem } from "../systems/RespawnSystem";

/** Integration example. Merge its logic into the BattleScene created by your Devvit Phaser template. */
export class BattleSceneExample extends Phaser.Scene {
  private red: Snowman[]=[]; private blue: Snowman[]=[];
  private tree!: CrystalTree; private drag!: DragController; private combat!: CombatSystem;
  private spawn!: BlueSpawnSystem; private hud!: HUD; private respawn!: RespawnSystem; private field!: Phaser.Geom.Rectangle;
  private matchEnded=false;
  private paused=false;
  constructor(){super("BattleScene");}
  preload(){
    this.load.image("bg", "/assets/backgrounds/bg_01_classic_mountains.png");
    for(const team of ["red","blue"]){
      for(const [key,file] of [["100","health_100"],["60","health_60_hat_off"],["30","health_30_hat_scarf_off"],["10-scuffed","health_10_gloves_off"]])
        this.load.image(`snowman-${team}-health-${key}`,`/assets/characters/${team}/health/${file}.png`);
      this.load.image(`snowman-${team}-fall-over`,`/assets/characters/${team}/health/fall_over.png`);
      this.load.image(`hat-fly-${team}`,`/assets/accessories/${team}/hat.png`);
      this.load.image(`scarf-fly-${team}`,`/assets/accessories/${team}/scarf.png`);
      this.load.image(`mittens-fly-${team}`,`/assets/accessories/${team}/mittens.png`);
      for(const pose of ["idle","walk","throw","hit"])
        this.load.image(`snowman-${team}-${pose}`,`/assets/characters/${team}/poses/${pose}.png`);
    }
    for(const s of ["healthy","damaged","critical","destroyed"]) this.load.image(`tree-${s}`,`/assets/crystal-tree/tree_${s}.png`);
    this.load.image("snowball","/assets/projectiles/snowball.png");
    this.load.image("snow-puff","/assets/effects/snow_puff.png");
    this.load.image("crystal-pip","/assets/ui/icons/crystal_pip.png");
    this.load.image("icon-pause","/assets/ui/icons/pause.png");
    this.load.image("icon-sound","/assets/ui/icons/sound.png");
  }
  create(){
    this.add.image(480,270,"bg").setDisplaySize(960,540).setDepth(-100);
    this.field=new Phaser.Geom.Rectangle(30,90,900,420);
    this.add.rectangle(480,300,900,420,0xffffff,0.18).setStrokeStyle(4,0x83b7d3).setDepth(-10);
    const centerX=480;
    this.add.line(0,0,centerX,90,centerX,510,0x7fc5df,0.8).setOrigin(0).setLineWidth(3);
    this.add.rectangle(830,300,180,420,0xf7b7c5,0.14).setDepth(-9);
    this.add.line(0,0,740,90,740,510,0xe77d96,0.9).setOrigin(0).setLineWidth(2,2).setDepth(-8);
    this.tree=new CrystalTree(this,850,300);
    for(let i=0;i<GAME.initialRedCount;i++) this.red.push(new Snowman(this,`red-${i}`,"red",570+(i%2)*110,170+Math.floor(i/2)*150));
    for(let i=0;i<GAME.initialBlueCount;i++) this.blue.push(new Snowman(this,`blue-${i}`,"blue",100+(i%2)*120,170+Math.floor(i/2)*150));
    this.registry.set("redUnits",this.red);
    this.drag=new DragController(this,centerX,this.field);
    this.combat=new CombatSystem(this,this.tree);
    this.spawn=new BlueSpawnSystem(this,(x,y)=>{const u=new Snowman(this,`blue-${this.blue.length}`,"blue",x,y);this.blue.push(u);return u;});
    this.hud=new HUD(this);
    this.respawn=new RespawnSystem(this,this.field,centerX);
    this.events.on("tree-destroyed",()=>this.endMatch(false));
    this.events.on("toggle-pause",()=>{this.paused=!this.paused;this.hud.showToast(this.paused?"PAUSED — catch your breath!":"BACK TO THE SNOW FIGHT!");});
    this.events.on("toggle-sound",()=>{this.sound.mute=!this.sound.mute;this.hud.showToast(this.sound.mute?"SOUND OFF":"SOUND ON");});
  }
  update(time:number,delta:number){
    if(this.matchEnded || this.paused)return;
    const safeDelta=Math.min(delta,50); // avoid giant catch-up steps after tab switches
    this.drag.update(safeDelta,this.red);
    this.combat.update(time,this.red,this.blue);
    this.spawn.update(time,this.blue,this.field);
    this.hud.update(safeDelta);
    if(this.hud.timeUp && this.tree.hp > 0) this.endMatch(true);
  }
  private endMatch(won:boolean){this.matchEnded=true;this.events.emit("match-ended",{won});}
}
