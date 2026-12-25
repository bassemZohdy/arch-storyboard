// TASK-184: the "voice" page feature. A stand-in for speechSynthesis and SpeechSynthesisUtterance is installed by an init script,
// so nothing makes sound and the tests decide when a sentence ends, fails or stalls. The page behaviour runs in headless Chrome
// through Python; each group is one browser run (skips itself without Python Playwright, as card-details does).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const example01 = () => JSON.parse(readFileSync(join(root, 'examples/01-monolith-to-services/spec.json'), 'utf8'));
// Builds a page from a spec object with the voice feature, and returns the path of its index.html.
const voicePage = (spec) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-184-voice-'));
  writeFileSync(join(dir, 'spec.json'), JSON.stringify({ ...spec, features: ['voice'] }));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), join(dir, 'spec.json'), dir]);
  return join(dir, 'index.html');
};
// The pages every group opens: English, English (US) with its own tag, Arabic, and a step whose caption holds every sentence end.
let cached = null;
const pages = () => {
  if (cached) return cached;
  const split = example01();
  split.steps[0].caption = 'Wait 1.5 seconds. Then go! Ready? Yes\u061F Done\u06D4 Next';
  cached = {
    en: voicePage(example01()),
    enus: voicePage({ ...example01(), lang: 'en-US' }),
    ar: voicePage({ ...example01(), lang: 'ar' }),
    split: voicePage(split),
  };
  return cached;
};
// One browser session runs every group (the start of Chrome dominates): the first test runs it, each test reads its own line.
let outcome; // the Python output, or null when the run skipped
const run = (t, group) => {
  if (outcome === undefined) outcome = runPython(t, { modules: ['playwright'], source: PY, args: [JSON.stringify(pages())] });
  if (outcome === null) { t.skip('python deps or Chrome missing'); return; }
  assert.match(outcome, new RegExp(`^ok ${group}\\r?$`, 'm'), `${group} did not pass:\n${outcome}`);
};

const PY = String.raw`
import sys, json, re
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch

PAGES = json.loads(sys.argv[1])

# The stand-in. Sentences end, fail or stall only when the test says so. Timers of one second or more run at fake.scale
# (a watchdog of 4 s becomes 80 ms at 0.02, or never fires at 50). A cancelled sentence keeps its place in cancelled[].
INIT = """(() => {
  if (window.__noSpeech) return;
  const orig = window.setTimeout.bind(window);
  const fake = { scale: 1, autoEnd: 0, current: null, spoken: [], cancelled: [], cancels: 0, voices: [], listeners: {}, allowed: true };
  window.__fake = fake;
  window.setTimeout = (fn, ms, ...rest) => orig(fn, ms >= 1000 ? ms * fake.scale : ms, ...rest);
  class Utt { constructor(text) { this.text = text; this.rate = 1; this.lang = ''; this.voice = null; this.onend = null; this.onerror = null; } }
  window.SpeechSynthesisUtterance = Utt;
  const later = (f) => orig(f, 0);
  const fire = (u, type, ev) => { const h = type === 'end' ? u.onend : u.onerror; if (h) h(ev); };
  fake.finish = () => { const u = fake.current; if (!u) return false; fake.current = null; later(() => fire(u, 'end', {})); return true; };
  fake.fail = (error) => { const u = fake.current; if (!u) return false; fake.current = null; later(() => fire(u, 'error', { error })); return true; };
  fake.lateEnd = () => { const u = fake.cancelled[fake.cancelled.length - 1]; if (u) fire(u, 'end', {}); return !!u; };
  fake.setVoices = (list) => { fake.voices = list; (fake.listeners.voiceschanged || []).forEach((f) => f({ type: 'voiceschanged' })); };
  const synth = {
    paused: false, pending: false,
    get speaking() { return fake.current !== null; },
    speak(u) {
      if (!fake.allowed) { later(() => fire(u, 'error', { error: 'not-allowed' })); return; }
      fake.current = u;
      fake.spoken.push({ text: u.text, rate: u.rate, voice: u.voice ? u.voice.name : null, lang: u.lang });
      if (fake.autoEnd) orig(() => { if (fake.current === u) { fake.current = null; fire(u, 'end', {}); } }, fake.autoEnd);
    },
    cancel() { const u = fake.current; if (!u) return; fake.current = null; fake.cancels++; fake.cancelled.push(u); later(() => fire(u, 'error', { error: 'canceled' })); },
    getVoices: () => fake.voices.slice(),
    addEventListener(type, f) { (fake.listeners[type] ||= []).push(f); },
    removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
})();"""
NOSPEECH = "window.__noSpeech = true; Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });"

LOCAL_US = {'name': 'Local US', 'lang': 'en-US', 'localService': True, 'default': False}
ONLINE_US = {'name': 'Online US', 'lang': 'en-US', 'localService': False, 'default': True}
LOCAL_FR = {'name': 'Local FR', 'lang': 'fr-FR', 'localService': True, 'default': True}
LOCAL_GB = {'name': 'Local GB', 'lang': 'en-GB', 'localService': True, 'default': True}
LOCAL_EN_US_UNDERSCORE = {'name': 'Underscore US', 'lang': 'en_US', 'localService': True, 'default': False}

def open_page(b, key, voices=None, reduced=False, nospeech=False):
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, reduced_motion='reduce' if reduced else 'no-preference')
    if nospeech: ctx.add_init_script(NOSPEECH)
    ctx.add_init_script(INIT)
    pg = ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.goto(Path(PAGES[key]).resolve().as_uri(), wait_until='load')
    pg.wait_for_timeout(150)
    if voices is not None and not nospeech: set_voices(pg, voices)
    return pg, errors

def set_voices(pg, voices):
    pg.evaluate("(l) => window.__fake.setVoices(l)", voices)
    pg.wait_for_timeout(40)

def visible(pg):
    return pg.evaluate("() => { const b = document.getElementById('voice'); return !!b && !b.hidden && getComputedStyle(b).display !== 'none'; }")
def state(pg): return pg.evaluate("() => window.__storyboard.voice()")
def spoken(pg): return pg.evaluate("() => window.__fake.spoken.map((s) => s.text)")
def last(pg): return pg.evaluate("() => window.__fake.spoken.slice(-1)[0] || null")
def step(pg): return pg.evaluate("() => window.__storyboard.step()")
def playing(pg): return pg.evaluate("() => window.__storyboard.playing()")
def duration(pg): return pg.evaluate("() => window.__storyboard.duration()")
def speaking(pg): return pg.evaluate("() => window.__fake.current !== null")
def set_timescale(pg, k): pg.evaluate("(k) => { window.__fake.scale = k; }", k)
def finish(pg):
    done = pg.evaluate("() => window.__fake.finish()")
    pg.wait_for_timeout(40)
    return done
def finish_all(pg, limit=40):
    n = 0
    while n < limit and finish(pg): n += 1
    return n
def click_voice(pg):
    pg.click('#voice'); pg.wait_for_timeout(60)
def step_sentences(pg):
    title, caption = pg.evaluate("() => [document.getElementById('captitle').textContent, document.getElementById('captext').textContent]")
    return [title] + [s for s in re.split(r'(?<=[.!?\u061F\u06D4])\s+', caption.strip()) if s]
def pick(pg, sel): pg.select_option('#rate', sel); pg.wait_for_timeout(40)
FAST = 16  # the animation runs 16 times as fast, so a waiting test stays short
def fast(pg): pg.evaluate("() => window.__storyboard.setRate(16)")
def say_all(pg, limit=40):
    finish_all(pg, limit)
    return spoken(pg)
def assert_clean(errors, where):
    assert errors == [], (where, errors[:3])

def availability(b):
    pg, errs = open_page(b, 'en')
    assert not visible(pg), 'hidden until a voice is known'
    set_voices(pg, [ONLINE_US]); assert not visible(pg), 'an online voice is never used'
    set_voices(pg, [LOCAL_FR]); assert not visible(pg), 'a local voice of another language does not count'
    set_voices(pg, [ONLINE_US, LOCAL_US])
    assert visible(pg), 'a local voice of the page language shows the button (voices arrived late)'
    assert pg.inner_text('#voice') == 'Voice: off' and pg.get_attribute('#voice', 'aria-pressed') == 'false'
    st = state(pg)
    assert set(st) == {'on', 'available', 'speaking', 'name'}, st
    assert st['on'] is False and st['available'] is True and st['speaking'] is False and st['name'] == 'Local US', st
    pg.close()
    pg, errs2 = open_page(b, 'ar', voices=[LOCAL_US, LOCAL_GB])
    assert not visible(pg) and state(pg)['available'] is False, 'an Arabic page has no English voice to read it'
    pg.close()
    pg, errs3 = open_page(b, 'en', nospeech=True, voices=[LOCAL_US])
    assert not visible(pg) and state(pg)['available'] is False, 'no speechSynthesis: the button never shows'
    pg.close()
    pg, errs4 = open_page(b, 'enus', voices=[LOCAL_EN_US_UNDERSCORE])
    assert visible(pg), 'en_US and en-US are the same language'
    pg.close()
    assert_clean(errs + errs2 + errs3 + errs4, 'availability')
    print('ok availability')

def choice(b):
    pg, errs = open_page(b, 'en', voices=[{'name': 'A', 'lang': 'en-US', 'localService': True, 'default': False}, {'name': 'B', 'lang': 'en-US', 'localService': True, 'default': True}])
    click_voice(pg); assert last(pg)['voice'] == 'B', 'the browser default voice comes next after an exact tag'
    pg.close()
    pg, errs2 = open_page(b, 'enus', voices=[LOCAL_GB, LOCAL_EN_US_UNDERSCORE])
    click_voice(pg); assert last(pg)['voice'] == 'Underscore US', 'the exact tag (en_US for en-US) comes first'
    pg.close()
    pg, errs3 = open_page(b, 'enus', voices=[LOCAL_GB])
    click_voice(pg); assert last(pg)['voice'] == 'Local GB', 'the same base language is enough'
    pg.close()
    assert_clean(errs + errs2 + errs3, 'choice')
    print('ok choice')

def speech(b):
    pg, errs = open_page(b, 'en', voices=[LOCAL_US])
    want = step_sentences(pg)
    assert pg.get_attribute('#cap', 'aria-live') == 'polite'
    click_voice(pg)
    assert spoken(pg) == want[:1], 'the title is said first'
    st = state(pg)
    assert st['on'] is True and st['speaking'] is True and st['name'] == 'Local US', st
    assert say_all(pg) == want, (spoken(pg), want)
    assert pg.inner_text('#voice') == 'Voice: on' and pg.get_attribute('#voice', 'aria-pressed') == 'true'
    assert pg.get_attribute('#cap', 'aria-live') == 'off', 'a screen reader does not also announce the caption'
    click_voice(pg)
    assert pg.inner_text('#voice') == 'Voice: off' and pg.get_attribute('#cap', 'aria-live') == 'polite', 'switching off restores the live region'
    assert speaking(pg) is False, 'switching off cuts the voice'
    pg.close()
    pg, errs2 = open_page(b, 'split', voices=[LOCAL_US])
    click_voice(pg)
    assert say_all(pg) == [step_sentences(pg)[0], 'Wait 1.5 seconds.', 'Then go!', 'Ready?', 'Yes\u061F', 'Done\u06D4', 'Next'], spoken(pg)
    pg.close()
    pg, errs3 = open_page(b, 'en', voices=[LOCAL_US])
    click_voice(pg)
    cuts = pg.evaluate("() => window.__fake.cancels")
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(60)
    assert spoken(pg)[-1] == step_sentences(pg)[0], 'a step the reader goes to is spoken'
    assert pg.evaluate("() => window.__fake.cancels") > cuts, 'the step before was cut'
    pg.keyboard.press('v'); pg.wait_for_timeout(40)
    assert state(pg)['on'] is False, 'the v key switches it off'
    pg.keyboard.press('v'); pg.wait_for_timeout(40)
    assert state(pg)['on'] is True, 'and on again'
    pg.close()
    pg, errs4 = open_page(b, 'en', voices=[LOCAL_US])
    click_voice(pg); pg.reload(wait_until='load'); pg.wait_for_timeout(150)
    assert state(pg)['on'] is False, 'off on every load'
    pg.close()
    assert_clean(errs + errs2 + errs3 + errs4, 'speech')
    print('ok speech')

def rates(b):
    pg, errs = open_page(b, 'en', voices=[LOCAL_US])
    pick(pg, '4'); click_voice(pg)
    assert last(pg)['rate'] == 2, ('the rate is held at most 2', last(pg))
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(60)
    pick(pg, '0.5'); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(60)
    assert last(pg)['rate'] == 0.5, last(pg)
    pick(pg, '2'); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(60)
    assert last(pg)['rate'] == 2, last(pg)
    pg.close()
    pg, errs2 = open_page(b, 'en', voices=[LOCAL_US])
    pick(pg, '1'); click_voice(pg)
    before = last(pg)['rate']
    pick(pg, '2')
    assert before == 1 and last(pg)['rate'] == 1, 'a change applies from the next sentence'
    finish(pg)
    assert last(pg)['rate'] == 2, 'the next sentence has the new rate'
    pg.close()
    assert_clean(errs + errs2, 'rates')
    print('ok rates')

def waits(b):
    pg, errs = open_page(b, 'en', voices=[LOCAL_US])
    set_timescale(pg, 50)  # no watchdog here: the voice is slow on purpose
    fast(pg); click_voice(pg)
    pg.wait_for_timeout(int(duration(pg) / FAST) + 500)
    assert step(pg) == 1, 'the step waits while its voice is still speaking'
    for _ in range(len(step_sentences(pg))): finish(pg)
    pg.wait_for_function('() => window.__storyboard.step() === 2', timeout=5000)
    assert step(pg) == 2, 'the step moves on once the voice is done'
    pg.close()
    pg, errs2 = open_page(b, 'en', voices=[LOCAL_US])
    fast(pg); pg.evaluate("() => { window.__fake.autoEnd = 30; }"); click_voice(pg)
    pg.wait_for_function('() => window.__storyboard.step() === 2', timeout=5000)
    assert step(pg) == 2, 'a fast voice does not hold the step'
    pg.close()
    pg, errs3 = open_page(b, 'en', voices=[LOCAL_US])
    pg.evaluate("() => window.__storyboard.go(window.__storyboard.total() - 1)"); pg.click('#loop'); fast(pg)
    set_timescale(pg, 50); click_voice(pg)
    pg.wait_for_timeout(int(duration(pg) / FAST) + 500)
    assert playing(pg) is True, 'the last step with loop off waits for its voice'
    pg.click('#pp'); pg.wait_for_timeout(40); pg.click('#pp'); pg.wait_for_timeout(80)
    assert step(pg) == pg.evaluate("() => window.__storyboard.total()") and playing(pg) is True, 'a held last step resumes, it does not restart'
    assert last(pg)['text'] == step_sentences(pg)[0], 'the cut sentence is said again'
    finish_all(pg); pg.wait_for_timeout(100)
    assert playing(pg) is False and step(pg) == pg.evaluate("() => window.__storyboard.total()"), 'then it stops on the last step'
    pg.close()
    assert_clean(errs + errs2 + errs3, 'waits')
    print('ok waits')

def speaking_page(b):
    pg, errs = open_page(b, 'en', voices=[LOCAL_US])
    set_timescale(pg, 50); click_voice(pg)
    assert speaking(pg), 'the voice is speaking before the action'
    return pg, errs

def stops(b):
    pg, errs = speaking_page(b); pg.click('#pp'); pg.wait_for_timeout(40)
    assert not speaking(pg), 'pause cuts the voice'
    pg.close()
    pg, errs2 = speaking_page(b); pg.locator('.node[data-state=on]').first.click(); pg.wait_for_timeout(40)
    assert not speaking(pg), 'opening the card panel cuts the voice'
    pg.close()
    pg, errs3 = speaking_page(b)
    pg.evaluate("() => { const s = document.getElementById('seek'); s.value = 300; s.dispatchEvent(new Event('input', { bubbles: true })); }")
    assert not speaking(pg), 'scrubbing a playing step cuts the voice'
    pg.close()
    pg, errs4 = speaking_page(b); pg.click('#pp'); pg.wait_for_timeout(40)
    assert playing(pg) is False and not speaking(pg)
    pg.click('#next'); pg.wait_for_timeout(60)
    assert speaking(pg), 'paused: a step the reader goes to is spoken'
    pg.evaluate("() => { const s = document.getElementById('seek'); s.value = 300; s.dispatchEvent(new Event('input', { bubbles: true })); }")
    assert not speaking(pg), 'scrubbing a paused step cuts the voice'
    pg.close()
    pg, errs5 = speaking_page(b); click_voice(pg)
    assert state(pg)['on'] is False and not speaking(pg), 'switching off cuts the voice'
    pg.close()
    pg, errs6 = speaking_page(b); cuts = pg.evaluate("() => window.__fake.cancels"); pg.click('#next'); pg.wait_for_timeout(40)
    assert pg.evaluate("() => window.__fake.cancels") > cuts and spoken(pg)[-1] == step_sentences(pg)[0], 'a manual step cuts the old sentence at once'
    pg.close()
    pg, errs7 = speaking_page(b); pg.click('#dots button:nth-child(2)'); pg.wait_for_timeout(40)
    assert speaking(pg) and spoken(pg)[-1] == step_sentences(pg)[0], 'a dot starts the new step at once'
    pg.evaluate("() => window.dispatchEvent(new Event('pagehide'))"); pg.wait_for_timeout(40)
    assert not speaking(pg), 'pagehide cuts the voice'
    pg.close()
    assert_clean(errs + errs2 + errs3 + errs4 + errs5 + errs6 + errs7, 'stops')
    print('ok stops')

def resume(b):
    pg, errs = open_page(b, 'en', voices=[LOCAL_US])
    set_timescale(pg, 50); pick(pg, '4'); click_voice(pg)
    s1 = step_sentences(pg)
    finish(pg)                       # the title is said; the first sentence of the caption now runs
    assert last(pg)['text'] == s1[1], last(pg)
    pg.click('#pp'); pg.wait_for_timeout(40)
    assert not speaking(pg)
    pg.click('#pp'); pg.wait_for_timeout(60)  # play goes on from the sentence that was cut
    assert last(pg)['text'] == s1[1], ('the cut sentence starts again', last(pg))
    finish_all(pg)
    pg.close()
    pg, errs2 = open_page(b, 'en', voices=[LOCAL_US])
    pick(pg, '0.5'); click_voice(pg); finish_all(pg); n = len(spoken(pg))
    pg.click('#pp'); pg.wait_for_timeout(40); pg.click('#pp'); pg.wait_for_timeout(80)
    assert len(spoken(pg)) == n, 'when everything had been said, nothing is said again'
    pg.close()
    assert_clean(errs + errs2, 'resume')
    print('ok resume')

def late(b):
    pg, errs = open_page(b, 'en', voices=[LOCAL_US])
    set_timescale(pg, 50); click_voice(pg)
    pg.click('#next'); pg.wait_for_timeout(40)
    count = len(spoken(pg))
    assert pg.evaluate("() => window.__fake.lateEnd()"), 'a cancelled sentence exists'
    pg.wait_for_timeout(120)
    assert len(spoken(pg)) == count and speaking(pg), 'a late end of a cancelled sentence counts for nothing'
    pg.close()
    pg, errs2 = open_page(b, 'en', voices=[LOCAL_US])
    set_timescale(pg, 0.02); click_voice(pg)     # the watchdog is about 100 ms here
    pg.wait_for_timeout(700)
    assert len(spoken(pg)) >= 2 and pg.evaluate("() => window.__fake.cancels") >= 1, 'a sentence that never ends is counted as said'
    pg.close()
    pg, errs3 = open_page(b, 'en', voices=[LOCAL_US])
    set_timescale(pg, 50); click_voice(pg)
    pg.evaluate("() => window.__fake.fail('synthesis-failed')"); pg.wait_for_timeout(60)
    assert len(spoken(pg)) == 2, 'an error other than a cancel counts as said'
    pg.close()
    pg, errs4 = open_page(b, 'en', voices=[LOCAL_US])
    pg.evaluate("() => { window.__fake.allowed = false; }"); click_voice(pg)
    assert state(pg)['on'] is False and visible(pg) and pg.get_attribute('#voice', 'aria-pressed') == 'false', 'refused speech switches the button off'
    pg.close()
    assert_clean(errs + errs2 + errs3 + errs4, 'late')
    print('ok late')

def reduced(b):
    pg, errs = open_page(b, 'en', voices=[LOCAL_US], reduced=True)
    assert playing(pg) is False, 'reduced motion starts paused'
    click_voice(pg)
    assert spoken(pg) == [step_sentences(pg)[0]], spoken(pg)
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(60)
    assert spoken(pg)[-1] == step_sentences(pg)[0] and step(pg) == 2, 'the reader steps and hears the step'
    assert playing(pg) is False
    pg.close()
    assert_clean(errs, 'reduced')
    print('ok reduced')

def held(b):
    # A step's end is held while its voice speaks. Switching the voice off then must let the story go on (or stop), and a
    # paused story must stay where it is: Play goes on from there, and a last step is restarted only when it really ended.
    def total(pg): return pg.evaluate("() => window.__storyboard.total()")
    def go_last(pg, loop_on):
        pg.evaluate("() => window.__storyboard.go(window.__storyboard.total() - 1)")
        if not loop_on: pg.click('#loop')
    pg, errs = open_page(b, 'en', voices=[LOCAL_US])
    set_timescale(pg, 50); fast(pg); click_voice(pg)
    pg.wait_for_timeout(int(duration(pg) / FAST) + 500)
    assert step(pg) == 1 and playing(pg) is True, 'the end is held while the voice speaks'
    click_voice(pg); pg.wait_for_timeout(150)
    assert state(pg)['on'] is False and step(pg) >= 2 and playing(pg) is True, 'voice off releases a held middle step'
    pg.close()
    pg, errs2 = open_page(b, 'en', voices=[LOCAL_US])
    go_last(pg, loop_on=False); set_timescale(pg, 50); fast(pg); click_voice(pg)
    pg.wait_for_timeout(int(duration(pg) / FAST) + 500)
    assert playing(pg) is True and step(pg) == total(pg), 'the last step is held too'
    click_voice(pg); pg.wait_for_timeout(150)
    assert playing(pg) is False and step(pg) == total(pg), 'voice off on the last step with loop off stops there'
    pg.close()
    pg, errs3 = open_page(b, 'en', voices=[LOCAL_US])
    go_last(pg, loop_on=True); set_timescale(pg, 50); fast(pg); click_voice(pg)
    pg.wait_for_timeout(int(duration(pg) / FAST) + 500)
    click_voice(pg); pg.wait_for_timeout(150)
    assert step(pg) == 1 and playing(pg) is True, 'voice off on the last step with loop on loops to step 1'
    pg.close()
    pg, errs4 = open_page(b, 'en', voices=[LOCAL_US])
    set_timescale(pg, 50); fast(pg); click_voice(pg)
    pg.wait_for_timeout(int(duration(pg) / FAST) + 500)
    assert step(pg) == 1, 'held'
    set_voices(pg, []); pg.wait_for_timeout(150)
    assert step(pg) >= 2 and state(pg)['on'] is False, 'a voice that disappears releases the held end'
    pg.close()
    pg, errs5 = open_page(b, 'en', voices=[LOCAL_US])
    set_timescale(pg, 50); fast(pg); click_voice(pg)
    for _ in range(len(step_sentences(pg)) - 1): finish(pg)
    pg.wait_for_timeout(int(duration(pg) / FAST) + 500)
    assert step(pg) == 1 and speaking(pg), 'the last sentence is still held'
    pg.evaluate("() => window.__fake.fail('not-allowed')"); pg.wait_for_timeout(150)
    assert step(pg) >= 2 and state(pg)['on'] is False and visible(pg), 'refused speech on the last sentence releases the end and switches the button off'
    pg.close()
    pg, errs6 = open_page(b, 'en', voices=[LOCAL_US])
    set_timescale(pg, 50); fast(pg); click_voice(pg)
    pg.wait_for_timeout(int(duration(pg) / FAST) + 500)
    pg.click('#pp'); pg.wait_for_timeout(40)
    click_voice(pg); pg.wait_for_timeout(120)
    assert step(pg) == 1 and playing(pg) is False, 'paused while held, voice off: the story stays on the step'
    pg.click('#pp'); pg.wait_for_timeout(200)
    assert step(pg) >= 2, 'Play goes on to the next step'
    pg.close()
    pg, errs7 = open_page(b, 'en', voices=[LOCAL_US])
    go_last(pg, loop_on=False); set_timescale(pg, 50); fast(pg); click_voice(pg)
    pg.wait_for_timeout(int(duration(pg) / FAST) + 500)
    pg.click('#pp'); pg.wait_for_timeout(40)
    click_voice(pg); pg.wait_for_timeout(120)
    assert playing(pg) is False and step(pg) == total(pg), 'paused on the held last step: voice off keeps it there'
    pg.click('#pp'); pg.wait_for_timeout(200)
    assert step(pg) == total(pg) and playing(pg) is False, 'Play finishes the last step; it does not restart from step 1'
    pg.close()
    assert_clean(errs + errs2 + errs3 + errs4 + errs5 + errs6 + errs7, 'held')
    print('ok held')

GROUPS = {'availability': availability, 'choice': choice, 'speech': speech, 'rates': rates, 'waits': waits,
          'stops': stops, 'resume': resume, 'late': late, 'reduced': reduced, 'held': held}
with sync_playwright() as p:
    b = launch(p)
    for name, check in GROUPS.items():
        try:
            check(b)
        except Exception as e:  # a failed group is reported by name; the others still run
            print('FAIL ' + name + ': ' + str(e).splitlines()[0] if str(e) else 'FAIL ' + name, flush=True)
    b.close()
`;

test('TASK-184 voice: the button shows only with a local voice of the page language, and late voices count', (t) => run(t, 'availability'));
test('TASK-184 voice: the browser default comes next after an exact tag; en_US and en-US match; online voices are never used', (t) => run(t, 'choice'));
test('TASK-184 voice: switched on, a step says its title and then each sentence of its caption; off, it stops', (t) => run(t, 'speech'));
test('TASK-184 voice: the rate is the speed select held between 0.5 and 2, from the next sentence', (t) => run(t, 'rates'));
test('TASK-184 voice: a step waits for a slow voice and not for a fast one; the last step with loop off waits too', (t) => run(t, 'waits'));
test('TASK-184 voice: pause, the card panel, scrubbing, a manual step, a dot, switching off and pagehide cut the voice at once', (t) => run(t, 'stops'));
test('TASK-184 voice: play goes on from the sentence that was cut; when all was said it says nothing again', (t) => run(t, 'resume'));
test('TASK-184 voice: late events of a cancelled sentence count for nothing; a stalled sentence, a failed one and refused speech are handled', (t) => run(t, 'late'));
test('TASK-184 voice: reduced motion starts paused and the voice reads the step shown and each step the reader goes to', (t) => run(t, 'reduced'));
test('TASK-184 voice: a held step end is released when voice goes off, disappears or is refused; a paused story resumes without restarting', (t) => run(t, 'held'));
