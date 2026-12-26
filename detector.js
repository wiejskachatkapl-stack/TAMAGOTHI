/*
 * Experimental foreground pedometer. It sees measured acceleration, not the
 * native Android/iOS step counter. Orientation-independent vector magnitude,
 * a slow baseline, short low-pass, a Schmitt trigger and a cadence gate.
 * Three plausibly spaced peaks establish a walking sequence; isolated bumps
 * do not count. Thresholds require calibration on actual phones.
 */
(function(root){
  "use strict";
  class MotionStepDetector {
    constructor(){this.reset()}
    reset(){this.base=null;this.filtered=0;this.last=null;this.started=0;this.armed=true;this.lastPeak=null;this.interval=null;this.run=0}
    push(magnitude,now){
      if(!Number.isFinite(magnitude)||!Number.isFinite(now)||magnitude<0||magnitude>60)return 0;
      if(this.last===null||now<=this.last||now-this.last>600){
        this.reset();this.base=magnitude;this.last=now;this.started=now;return 0;
      }
      const dt=now-this.last;this.last=now;
      const slow=1-Math.exp(-dt/850), fast=1-Math.exp(-dt/65);
      this.base+=slow*(magnitude-this.base);
      this.filtered+=fast*((magnitude-this.base)-this.filtered);
      if(this.filtered<0.20)this.armed=true;
      if(this.lastPeak!==null&&now-this.lastPeak>1500){this.lastPeak=null;this.interval=null;this.run=0}
      if(now-this.started<350||!this.armed||this.filtered<0.72)return 0;
      this.armed=false;
      if(this.lastPeak===null){this.lastPeak=now;this.run=1;return 0}
      const gap=now-this.lastPeak;
      if(gap<275){this.run=1;this.interval=null;this.lastPeak=now;return 0}
      if(gap>1450){this.run=1;this.interval=null;this.lastPeak=now;return 0}
      if(this.interval!==null&&(gap<this.interval*0.52||gap>this.interval*1.9)){
        this.run=1;this.interval=null;this.lastPeak=now;return 0;
      }
      this.lastPeak=now;
      this.interval=this.interval===null?gap:0.65*this.interval+0.35*gap;
      this.run++;
      return this.run===3?3:(this.run>3?1:0);
    }
  }
  root.MotionStepDetector=MotionStepDetector;
  if(typeof module!=="undefined"&&module.exports)module.exports=MotionStepDetector;
})(typeof globalThis!=="undefined"?globalThis:this);
