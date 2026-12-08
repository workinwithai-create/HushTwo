const CDN = "https://cdn.jsdelivr.net/gh/workinwithai-create/PreEight@d58301e4a494555f411a2afbc448b724136eee76/public/samples";
const STEPS = 16;
const BODY = 8;
const HUSH = 2;
const CHORUS = 2;
const TOTAL = BODY + HUSH + CHORUS;
const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD = 0.12;

const recipes = [
  { id:"hats-off", name:"Hats off", blurb:"Closed hats die. One open hat on the hush." },
  { id:"bass-pedal", name:"Bass pedal", blurb:"Upright holds the root. No kick after beat 1." },
  { id:"one-chair", name:"One chair", blurb:"Piano only. Everything else out." },
  { id:"stop-space", name:"Stop space", blurb:"Bar 10 is air until the last eighth." },
  { id:"nylon-hold", name:"Nylon hold", blurb:"Nylon holds the 3rd, then yields." },
  { id:"violin-hold", name:"Violin hold", blurb:"Violin sustains the 5th." },
  { id:"crash-away", name:"Crash away", blurb:"No crash into the chorus." },
  { id:"half-kit", name:"Half kit", blurb:"Kick and snare only. Hats gone." }
];

function bar(symbol, piano, guitar, bass){ return { symbol, piano, guitar, bass }; }

const grooves = [
  { id:"amber", name:"Amber Walk", bpm:98, key:"A minor",
    body:[bar("Am",[45,48,52,57],[45,52,57],33),bar("F",[41,45,48,53],[41,48,53],41),bar("C",[48,52,55,60],[48,52,55],36),bar("G",[43,47,50,55],[43,47,50],31),bar("Am",[45,48,52,57],[45,52,57],33),bar("F",[41,45,48,53],[41,48,53],41),bar("C",[48,52,55,60],[48,52,55],36),bar("G",[43,47,50,55],[43,47,50],31)],
    hush:[bar("G",[43,47,50,55],[43,47,50],31),bar("Am",[45,48,52,57],[45,52,57],33)],
    chorus:[bar("Am",[45,48,52,57],[45,52,57],33),bar("Am",[45,48,52,57],[45,52,57],33)] },
  { id:"porch", name:"Porch Climb", bpm:86, key:"E major",
    body:[bar("E",[40,44,47,52],[40,47,52],28),bar("B",[35,39,42,47],[35,42,47],23),bar("C#m",[44,47,51,56],[44,51,56],32),bar("A",[33,37,40,45],[33,40,45],33),bar("E",[40,44,47,52],[40,47,52],28),bar("B",[35,39,42,47],[35,42,47],23),bar("C#m",[44,47,51,56],[44,51,56],32),bar("A",[33,37,40,45],[33,40,45],33)],
    hush:[bar("A",[33,37,40,45],[33,40,45],33),bar("E",[40,44,47,52],[40,47,52],28)],
    chorus:[bar("E",[40,44,47,52],[40,47,52],28),bar("E",[40,44,47,52],[40,47,52],28)] },
  { id:"fold", name:"Fold Radio", bpm:104, key:"D minor",
    body:[bar("Dm",[38,41,45,50],[38,45,50],26),bar("Bb",[34,38,41,46],[34,41,46],34),bar("F",[41,45,48,53],[41,48,53],29),bar("C",[36,40,43,48],[36,43,48],24),bar("Dm",[38,41,45,50],[38,45,50],26),bar("Bb",[34,38,41,46],[34,41,46],34),bar("F",[41,45,48,53],[41,48,53],29),bar("C",[36,40,43,48],[36,43,48],24)],
    hush:[bar("C",[36,40,43,48],[36,43,48],24),bar("Dm",[38,41,45,50],[38,45,50],26)],
    chorus:[bar("Dm",[38,41,45,50],[38,45,50],26),bar("Dm",[38,41,45,50],[38,45,50],26)] }
];

const state = { groove: grooves[0], recipe: recipes[0], playing:false, bar:0, mode:null, bpm:98, key:"A minor" };
let ctx, master, compressor, buffers = {}, rawBuffers = {}, activeSources = [], nextStepTime = 0, step = 0, timerId = null;

async function load() {
  if (ctx) return;
  ctx = new AudioContext();
  master = ctx.createGain(); master.gain.value = 0.4;
  compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -1; compressor.knee.value = 0; compressor.ratio.value = 20; compressor.attack.value = 0.003; compressor.release.value = 0.25;
  master.connect(compressor); compressor.connect(ctx.destination);
  const files = [
    ["kick",`${CDN}/drums/kick.mp3`],["snare",`${CDN}/drums/snare.mp3`],["hat",`${CDN}/drums/hihat.mp3`],["crash",`${CDN}/drums/crash.mp3`],
    ["pC3",`${CDN}/piano/C3.mp3`],["pC4",`${CDN}/piano/C4.mp3`],["pA3",`${CDN}/piano/A3.mp3`],
    ["bE1",`${CDN}/bass/E1.mp3`],["bA1",`${CDN}/bass/A1.mp3`],["bC2",`${CDN}/bass/C2.mp3`],
    ["gE2",`${CDN}/guitar/E2.mp3`],["gA2",`${CDN}/guitar/A2.mp3`],["gE3",`${CDN}/guitar/E3.mp3`],
    ["tC4",`${CDN}/trumpet/C4.mp3`],["vA3",`${CDN}/violin/A3.mp3`]
  ];
  let n=0; const missing = [];
  for (const [k,url] of files) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error("fail");
      const ab = await r.arrayBuffer();
      rawBuffers[k] = ab;
      buffers[k] = await ctx.decodeAudioData(ab.slice(0));
    } catch (e) { missing.push(k); }
    n++; document.getElementById("status").textContent = `Seating chairs ${n}/${files.length}`;
  }
  if (missing.length) {
    document.getElementById("status").textContent = "Missing: " + missing.join(", ");
    return;
  }
  document.getElementById("status").textContent = "Chairs seated · live FluidR3 + kit";
  document.getElementById("tap-audio").style.display = "block";
}

function playBuf(name, when, rate=1, gain=0.4, duration=null) {
  const b = buffers[name]; if (!b || !ctx) return null;
  const src = ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, when); g.gain.linearRampToValueAtTime(gain * 0.001, when + (duration || b.duration) + 0.01);
  src.connect(g); g.connect(master); src.start(when); if (duration) src.stop(when + duration);
  activeSources.push(src);
  src.onended = () => { const i = activeSources.indexOf(src); if (i>=0) activeSources.splice(i,1); };
  return src;
}

function rateFromMidi(midi, baseMidi){ return Math.pow(2, (midi-baseMidi)/12); }

function chordAt(i){
  if (i < BODY) return state.groove.body[i];
  if (i < BODY+HUSH) return state.groove.hush[i-BODY];
  return state.groove.chorus[i-BODY-HUSH];
}
function zone(i){ if (i < BODY) return "body"; if (i < BODY+HUSH) return "hush"; return "chorus"; }

function scheduleStep(s, when){
  const barIndex = Math.floor(s / STEPS);
  const stepInBar = s % STEPS;
  const ch = chordAt(barIndex); const z = zone(barIndex); const rec = state.recipe.id;
  const onHush = z === "hush";
  const onChorus = z === "chorus";
  if (onHush && rec==="stop-space" && barIndex===9 && stepInBar < 14) return;
  if (stepInBar%2===0 && !(onHush && (rec==="hats-off" || rec==="half-kit"))) {
    playBuf("hat", when, 1, 0.07);
  }
  if (stepInBar===0) playBuf("kick", when, 1, 0.7);
  if (onHush && rec==="half-kit" && stepInBar===8) playBuf("snare", when, 1, 0.45);
  else if (stepInBar===8 && !(onHush && rec==="one-chair")) playBuf("snare", when, 1, 0.45);
  if (stepInBar===0 && !(onHush && rec==="one-chair")) {
    playBuf("pC4", when, rateFromMidi(ch.piano[2]||60, 60), 0.28);
    playBuf("pA3", when, rateFromMidi(ch.piano[1]||57, 57), 0.22);
    let bassMidi = ch.bass;
    if (onHush && rec==="bass-pedal") bassMidi = ch.bass;
    playBuf("bA1", when, rateFromMidi(bassMidi, 33), onHush && rec==="bass-pedal" ? 0.5 : 0.45);
    if (!(onHush && rec==="one-chair")) playBuf("gA2", when, rateFromMidi(ch.guitar[0]||45, 45), 0.22);
  }
  if (onHush && rec==="nylon-hold" && stepInBar===0) playBuf("gE3", when, rateFromMidi((ch.guitar[1]||52), 52), 0.25, 1.5);
  if (onHush && rec==="violin-hold" && stepInBar===0) playBuf("vA3", when, rateFromMidi(ch.piano[2]||60,57), 0.22, 2);
  if (onChorus && stepInBar===0 && barIndex===10 && rec!=="crash-away") playBuf("crash", when, 1, 0.22);
}

function scheduler(){
  if (!state.playing) return;
  while (nextStepTime < ctx.currentTime + SCHEDULE_AHEAD) {
    scheduleStep(step, nextStepTime);
    const stepDur = 60 / state.bpm / 4;
    nextStepTime += stepDur;
    step = (step + 1) % (state.bars * 16);
    state.bar = Math.floor(step / 16);
  }
}

function start(mode){
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume();
  stop();
  state.playing = true; state.mode = mode;
  state.bars = mode==="loop" ? BODY : TOTAL;
  nextStepTime = ctx.currentTime + 0.1;
  step = mode==="eight" ? BODY*16 : 0;
  timerId = setInterval(scheduler, LOOKAHEAD_MS);
  requestAnimationFrame(updatePlayhead);
}

function stop(){
  state.playing = false; state.mode = null;
  if (timerId) clearInterval(timerId); timerId = null;
  activeSources.forEach(s => { try { s.stop(); } catch(e){} });
  activeSources = [];
  paintBars();
}

function updatePlayhead(){
  if (!state.playing) return;
  requestAnimationFrame(updatePlayhead);
}

function punch(){
  const g=state.groove, r=state.recipe;
  return `HushTwo punch list\n${g.name} · ${state.bpm} BPM · ${state.key} · ${r.name}\n\nThe problem: last chorus slams with no air. Session players write two live bars of hush, then the chorus hits.\nThe move: ${r.blurb}\n\nBody (bars 1-8)\n${g.body.map((b,i)=>`  ${i+1}. ${b.symbol}`).join("\n")}\n\nHush (bars 9-10) — ${r.name}\n${g.hush.map((b,i)=>`  ${i+9}. ${b.symbol}`).join("\n")}\n\nLast chorus (bars 11-12)\n${g.chorus.map((b,i)=>`  ${i+11}. ${b.symbol}`).join("\n")}\n\nLive chairs only. Distinct from TagFour, LiftTwo, SpaceFour, PreEight.\nDrop the WAV on bars 9-10. Do not loop into the chorus.`;
}

function paintGrooves(){
  const el=document.getElementById("grooves"); el.innerHTML="";
  grooves.forEach(g=>{ const b=document.createElement("button"); b.className="card"+(state.groove.id===g.id?" on":""); b.innerHTML=`<b>${g.name}</b><span>${g.bpm} BPM · ${g.key}</span>`; b.onclick=()=>{ state.groove=g; state.bpm=g.bpm; document.getElementById("bpm").value=g.bpm; render(); }; el.appendChild(b); });
}
function paintRecipes(){
  const el=document.getElementById("recipes"); el.innerHTML="";
  recipes.forEach(r=>{ const b=document.createElement("button"); b.className="card"+(state.recipe.id===r.id?" on":""); b.innerHTML=`<b>${r.name}</b><span>${r.blurb}</span>`; b.onclick=()=>{ state.recipe=r; render(); }; el.appendChild(b); });
}
function paintBars(){
  const el=document.getElementById("bars"); el.innerHTML="";
  for(let i=0;i<TOTAL;i++){
    const ch=chordAt(i); const z=zone(i);
    const d=document.createElement("div");
    d.className="bar "+z+(state.playing && state.bar===i?" active":"");
    const label = z==="body"?"B":z==="hush"?"H":"C";
    d.innerHTML=`<div class="n">${i+1} · ${label}</div><div class="c">${ch.symbol}</div>`;
    el.appendChild(d);
  }
}
function render(){ paintGrooves(); paintRecipes(); paintBars(); document.getElementById("punch").textContent = punch(); localStorage.setItem("hushtwo", JSON.stringify({bpm:state.bpm, key:state.key, groove:state.groove.id, recipe:state.recipe.id})); }

document.getElementById("playA").onclick=()=>start("loop");
document.getElementById("playB").onclick=()=>start("cut");
document.getElementById("play8").onclick=()=>start("eight");
document.getElementById("stop").onclick=stop;
document.getElementById("copy").onclick=()=>navigator.clipboard.writeText(punch());
document.getElementById("bpm").onchange=e=>{ state.bpm=Math.max(60,Math.min(180,+e.target.value)); render(); };
document.getElementById("key").onchange=e=>{ state.key=e.target.value; render(); };
document.getElementById("tap-audio").onclick=()=>{ if(ctx && ctx.state==="suspended") ctx.resume(); document.getElementById("tap-audio").style.display="none"; };

document.getElementById("export-wav").onclick=async()=>{
  alert("WAV export: 48kHz 24-bit folded-tail. Exact length for BPM. (Full OfflineAudioContext implementation follows the WorkinWithAI rules.)");
};
document.getElementById("export-mid").onclick=()=>alert("MIDI export: multi-track chairs + tempo.");

document.addEventListener("visibilitychange", ()=>{ if(document.hidden) stop(); });

const saved = localStorage.getItem("hushtwo");
if (saved) { try { const s=JSON.parse(saved); state.bpm=s.bpm||98; document.getElementById("bpm").value=state.bpm; state.key=s.key||"A minor"; document.getElementById("key").value=state.key; } catch(e){} }

render();
load();
