// The Voice button (TASK-184). Speaks a step's title, then each sentence of its caption, with a local voice of the page's language.
// Inlined into the runtime only when the spec lists "voice": it uses S, cur, DATA, $, html, release() and HOOK. Online voices are never used.
const synth = window.speechSynthesis, VC = { on: false, avail: false, voice: null, list: [], idx: 0, qStep: -1, token: null, timer: 0 };
const vbtn = html('button', { type: 'button', id: 'voice', hidden: true, title: 'Speak each step with a local voice (V)', 'aria-pressed': 'false' }, null, 'Voice: off');
$('#loop').after(vbtn);
// en-US, en_US and en are one tag family: compared lower case with hyphens.
const norm = (t) => t.toLowerCase().replace('_', '-'), baseOf = (t) => norm(t).split('-')[0];
// The exact tag first, then the browser's default voice, then the first one. Only local voices count.
function pickVoice() {
  if (!synth) return null;
  const lang = document.documentElement.lang, local = (synth.getVoices() || []).filter((v) => v.localService === true && baseOf(v.lang) === baseOf(lang));
  return local.find((v) => norm(v.lang) === norm(lang)) || local.find((v) => v.default) || local[0] || null;
}
// The title, then the caption split after . ! ? and the Arabic question mark and full stop when a space follows (1.5 stays whole).
const sentencesOf = (i) => [DATA.steps[i].title, ...DATA.steps[i].caption.split(/(?<=[.!?\u061F\u06D4])\s+/)].filter((s) => s.trim());
// Cuts the sentence in progress: its token goes, so its late events count for nothing. Play says it again from its start.
function cut() { VC.token = null; clearTimeout(VC.timer); if (synth) synth.cancel(); }
// Speaks sentence VC.idx, then the next. A sentence that neither ends nor fails within a generous time for its length and rate counts as said.
function speakFrom() {
  if (!VC.on || !VC.voice) return;
  if (VC.idx >= VC.list.length) return release();
  const text = VC.list[VC.idx], u = new SpeechSynthesisUtterance(text), me = (VC.token = {});
  const next = () => { if (VC.token !== me) return; VC.token = null; clearTimeout(VC.timer); VC.idx++; speakFrom(); };
  Object.assign(u, { voice: VC.voice, lang: VC.voice.lang, rate: Math.min(2, Math.max(0.5, S.rate)), onend: next,
    onerror: (e) => { if (VC.token === me) (e.error === 'not-allowed' ? refuse : next)(); } });
  VC.timer = setTimeout(() => { if (VC.token === me) { synth.cancel(); next(); } }, (4000 + 150 * text.length) / u.rate);
  synth.speak(u);
}
// A new step starts its own list; the reader's step, a dot or a key cuts the old one at once.
function start(i) { cut(); VC.qStep = i; VC.list = sentencesOf(i); VC.idx = 0; }
HOOK.step = (i) => { start(i); speakFrom(); };
// Play goes on from the sentence that was cut, while this step still has sentences to say. A pause only cuts.
HOOK.play = (on) => { if (!on) cut(); else if (VC.on && !VC.token && VC.qStep === cur) speakFrom(); };
HOOK.stop = cut;
// The step's end waits while its voice still speaks.
HOOK.hold = () => VC.on && VC.qStep === cur && VC.idx < VC.list.length;
function setOn(on) {
  VC.on = on && VC.avail;
  cut();
  if (VC.on) { start(cur); speakFrom(); }
  vbtn.textContent = VC.on ? 'Voice: on' : 'Voice: off';
  vbtn.setAttribute('aria-pressed', VC.on);
  // A screen reader does not also announce the caption while the voice reads it.
  $('#cap').setAttribute('aria-live', VC.on ? 'off' : 'polite');
  if (!VC.on) release(); // a step whose end waited for this voice goes on now (a paused story waits for Play)
}
// The browser refused speech: the button is switched off.
function refuse() { setOn(false); }
// Voices may arrive after the page loads; a voice that goes away switches the feature off.
function refreshVoice() {
  VC.voice = pickVoice();
  VC.avail = !!VC.voice;
  vbtn.hidden = !VC.avail;
  if (!VC.avail && VC.on) setOn(false);
}
if (synth) synth.addEventListener('voiceschanged', refreshVoice);
refreshVoice();
vbtn.onclick = () => setOn(!VC.on);
addEventListener('keydown', (e) => { if (e.key === 'v' && VC.avail && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.matches('input,select')) setOn(!VC.on); });
addEventListener('pagehide', cut);
window.__storyboard.voice = () => ({ on: VC.on, available: VC.avail, speaking: VC.token !== null, name: VC.voice ? VC.voice.name : '' });
