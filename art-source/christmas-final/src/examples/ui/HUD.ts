import Phaser from "phaser";
import { GAME } from "../gameConfig";

/** Compact, fast HUD. Unit HP is never shown; tree integrity uses five crystal pips. */
export class HUD {
  private timerText: Phaser.GameObjects.Text;
  private defeatedText: Phaser.GameObjects.Text;
  private pips: Phaser.GameObjects.Image[] = [];
  private toast?: Phaser.GameObjects.Text;
  private lastToastAt = -10000;
  private remaining = GAME.matchSeconds;
  get timeUp() { return this.remaining <= 0; }

  constructor(private scene: Phaser.Scene) {
    const style = { fontFamily: "Arial", fontSize: "20px", color: "#245578", fontStyle: "bold" };
    this.defeatedText = scene.add.text(22,14,"❄ 0 BLUE DEFEATED",style).setScrollFactor(0).setDepth(2000);
    this.timerText = scene.add.text(480,10,"1:40",{...style,fontSize:"30px"}).setOrigin(0.5,0).setScrollFactor(0).setDepth(2000);
    scene.add.text(740,15,"CRYSTAL TREE",{...style,fontSize:"15px"}).setScrollFactor(0).setDepth(2000);
    for(let i=0;i<5;i++) this.pips.push(scene.add.image(760+i*25,49,"crystal-pip").setDisplaySize(19,23).setScrollFactor(0).setDepth(2000));
    const pause=scene.add.image(900,32,"icon-pause").setDisplaySize(30,30).setInteractive().setScrollFactor(0).setDepth(2000);
    const sound=scene.add.image(936,32,"icon-sound").setDisplaySize(30,30).setInteractive().setScrollFactor(0).setDepth(2000);
    pause.on("pointerdown",()=>scene.events.emit("toggle-pause"));
    sound.on("pointerdown",()=>scene.events.emit("toggle-sound"));
    scene.events.on("tree-damaged",(hp:number)=>this.setTreePips(hp));
    scene.events.on("blue-reinforcement",()=>this.showToast("WAVE INCOMING! ❄"));
    scene.events.on("snowman-knockout",(payload:{team:string})=>{if(payload.team==="blue"){this.incrementDefeated();this.showToast("BONK! Blue snowman down!");}});
    scene.events.on("tree-damaged",(hp:number)=>{if(hp===2)this.showToast("THE TREE IS IN DANGER!");});
  }
  update(delta:number){
    this.remaining=Math.max(0,this.remaining-delta/1000);
    const s=Math.ceil(this.remaining);
    this.timerText.setText(`${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`);
    if(s<=10) this.timerText.setColor("#d94d62");
  }
  setTreePips(hp:number){this.pips.forEach((p,i)=>p.setAlpha(i<hp?1:0.16));}
  incrementDefeated(){const n=Number(this.defeatedText.text.match(/\d+/)?.[0]||0)+1;this.defeatedText.setText(`❄ ${n} BLUE DEFEATED`);}
  showToast(message:string){
    const now = this.scene.time.now;
    if (now - this.lastToastAt < 650) return;
    this.lastToastAt = now;
    this.toast?.destroy();
    this.toast=this.scene.add.text(480,92,message,{fontFamily:"Arial",fontSize:"22px",fontStyle:"bold",color:"#ffffff",backgroundColor:"#347fae",padding:{x:16,y:9}}).setOrigin(0.5).setDepth(2100);
    this.scene.tweens.add({targets:this.toast,y:70,alpha:0,duration:700,delay:250,onComplete:()=>this.toast?.destroy()});
  }
}
