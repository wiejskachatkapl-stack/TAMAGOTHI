const assert=require("node:assert/strict");
const Detector=require("../detector.js");
function sample(amp,hz,duration=10000){const d=new Detector();let total=0;for(let t=0;t<duration;t+=20){const signal=9.81+(t>1000?amp*Math.sin((t-1000)/1000*hz*2*Math.PI):0);total+=d.push(signal,t)}return total}
assert.equal(sample(0,1.8),0);
assert.ok(sample(2,1.8)>=14&&sample(2,1.8)<=18);
assert.equal(sample(3,4.8),0);
const d=new Detector();let total=0;
for(let t=0;t<3000;t+=20)total+=d.push(9.81+(t>1300&&t<1450?3:0),t);
assert.equal(total,0);
d.reset();assert.equal(d.push(100,3001),0);
console.log("PASS: stationary signal, plausible step cadence, rapid shake, isolated bump, invalid sample");
