// Ignore idle throttling and suspended tabs. Require sustained headroom
// before restoring expensive effects to avoid switching every few frames.
export class FrameBudget {
  level=0;
  elapsed=0;
  frames=0;
  fast=0;
  sample(ms,moving){
    if(!moving||ms<=0||ms>250){
      this.elapsed=this.frames=this.fast=0;
      return;
    }
    this.elapsed+=ms;
    this.frames++;
    if(this.elapsed<2000)return;
    const mean=this.elapsed/this.frames;
    this.frames=this.elapsed=0;
    this.fast=mean<26?this.fast+1:0;
    if(mean>45)this.level=Math.min(2,this.level+1);
    if(this.fast>=3){
      this.level=Math.max(0,this.level-1);
      this.fast=0;
    }
  }
}
