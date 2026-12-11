#!/usr/bin/env python3
"""Change test: add a sixth service/proxy and a seventh step to the smart city example by editing the SPEC ONLY."""
import difflib, json, subprocess, sys, time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'examples/04-smart-city-agent/spec.json'
OUT = ROOT / 'tests/change-test-output'
REL = OUT.relative_to(ROOT)


def patch(s):
    # New traffic/edge kinds are data.
    s['edgeKinds']['trace'] = {'color': '#f472b6', 'dash': '3 3', 'width': 2}
    s['traffic']['trace'] = {'color': '#f472b6', 'shape': 'circle', 'filled': True, 'trail': 4}
    # The footer fits 6 legend entries; trade one existing key for the new trace kind.
    s['legend'] = [x for x in s['legend'] if x.get('kind') != 'hub']
    s['legend'].append({'kind': 'trace', 'label': 'Trace'})
    # Reflow for six rows at 1280x720: tighter row gap, smaller group padding, agent loop above, hub height 6 x 78.
    for g in s['groups']:
        if g['id'] in ('proxies', 'services'):
            g['gapNode'] = 36
            g['padBottom'] = 12
    for n in s['nodes']:
        if n.get('group') == 'agentlayer':
            n['order'] = -1
            n['gap'] = 40
        if n['id'] == 'hub':
            n['size'][1] = 468
            n['ports'] = ['W:i1', 'W:i2', 'W:i3', 'W:i4', 'W:i5', 'W:i6',
                          'E:o1', 'E:o2', 'E:o3', 'E:o4', 'E:o5', 'E:o6']
        if n['id'] == 'gw':
            n['ports'].insert(n['ports'].index('E:p5') + 1, 'E:p6')
            n['ports'].append('E:tr')
    s['nodes'] += [
        {'id': 'p_waste', 'kind': 'proxy', 'title': 'Waste proxy', 'sub': ['domain API'],
         'size': [136, 42], 'layer': 3, 'order': 6, 'group': 'proxies', 'ports': ['W:in', 'E:out'], 'from': 1},
        {'id': 'e_waste', 'kind': 'service', 'title': 'Waste service', 'sub': ['web API'],
         'size': [156, 42], 'layer': 5, 'order': 6, 'group': 'services', 'ports': ['W:in'], 'from': 1},
        {'id': 'obs', 'kind': 'hub', 'title': 'Observability', 'sub': ['traces + audit'],  # one line: the view now includes the badge above the top card
         'size': [150, 46], 'layer': 4, 'order': 99, 'ports': ['W:in'], 'from': 7, 'newAt': 7},
    ]
    s['links'] += [
        {'id': 'g_p_waste', 'from': 'gw.p6', 'to': 'p_waste.in', 'kind': 'proxy'},
        {'id': 'p_i_waste', 'from': 'p_waste.out', 'to': 'hub.i6', 'kind': 'proxy'},
        {'id': 'i_e_waste', 'from': 'hub.o6', 'to': 'e_waste.in', 'kind': 'hub'},
        {'id': 'g_obs', 'from': 'gw.tr', 'to': 'obs.in', 'kind': 'trace', 'from_step': 7},
    ]
    s['steps'].append({
        'title': 'Observability',
        'caption': 'Every hop emits a trace. Audit and traces share one correlation ID.',
        'journeys': [
            {'id': 'a', 'kind': 'agent-request', 'reply': 'agent-response', 'roundTrip': True,
             'at': 0.4, 'route': ['agent', 'gw', 'p_permit', 'hub', 'e_permit'],
             'via': {'proxy': 'proxy', 'hub': 'hub'}},
            {'id': 't1', 'kind': 'trace', 'at': 'a.start', 'offset': 0.5, 'route': ['gw', 'obs']},
            {'id': 't2', 'kind': 'trace', 'at': 'a.turn', 'offset': 0.1, 'route': ['gw', 'obs']},
            {'id': 't3', 'kind': 'trace', 'at': 'a.end', 'offset': -0.2, 'route': ['gw', 'obs']},
            {'id': 'b', 'kind': 'request', 'reply': 'response', 'roundTrip': True,
             'at': 't3.end', 'offset': 0.6, 'route': ['web', 'backend', 'gw', 'p_mob', 'hub', 'e_mob'],
             'via': {'front': 'request', 'proxy': 'proxy', 'hub': 'hub'}},
            {'id': 't4', 'kind': 'trace', 'at': 'b.start', 'offset': 0.9, 'route': ['gw', 'obs']},
            {'id': 't5', 'kind': 'trace', 'at': 'b.end', 'offset': -0.4, 'route': ['gw', 'obs']},
        ],
        'chips': [
            {'node': 'gw', 'text': 'audit + trace, same ID', 'at': 'a.start', 'offset': 0.3, 'dur': 2, 'tone': 'ok'},
            {'node': 'obs', 'text': 'trace c-7f3a', 'at': 't1.end', 'dur': 1.2},
            {'node': 'obs', 'text': 'trace u-92b1', 'at': 't4.end', 'dur': 1.2},
        ],
    })
    s['checklist'].append({'label': 'Observability', 'step': 7})
    return s


if __name__ == '__main__':
    t0 = time.time()
    started = datetime.now(timezone.utc).isoformat(timespec='seconds')
    original = SRC.read_text()
    changed = json.dumps(patch(json.loads(original)), indent=2, ensure_ascii=False) + '\n'
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'spec.json').write_text(changed)
    diff = list(difflib.unified_diff(original.splitlines(), changed.splitlines(), n=0))
    added = sum(1 for l in diff if l.startswith('+') and not l.startswith('+++'))
    removed = sum(1 for l in diff if l.startswith('-') and not l.startswith('---'))
    cmds = [
        ['node', 'scripts/build.mjs', str(REL / 'spec.json'), str(REL)],
        [sys.executable, '-u', 'scripts/verify.py', str(REL / 'spec.json'), str(REL),
         '--label', 'change-test-output'],
    ]
    failures = []
    outputs = []
    for cmd in cmds:
        r = subprocess.run(cmd, capture_output=True, text=True, cwd=ROOT)  # relative paths: the result is committed
        outputs.append((r.stdout + r.stderr).strip()[-1200:])
        if r.returncode:
            failures.append(' '.join(cmd[:2]))
    v = json.loads((OUT / 'verify.json').read_text()) if (OUT / 'verify.json').exists() else {}
    summary = {
        'started_utc': started, 'minutes': round((time.time() - t0) / 60, 1),
        'spec_lines_added': added, 'spec_lines_removed': removed, 'spec_lines_changed': added + removed,
        'code_files_changed': 0,
        'build_output': outputs[0], 'verify_output_tail': outputs[1][-400:],
        'checks': {
            'offline_ok': v.get('offline_ok'), 'controls': all(k in (v.get('controls_playing') or {}) and v['controls_playing'][k]
                                                               for k in ['next', 'back', 'jump2', 'jump7']),
            'pause_frozen': (v.get('pause') or {}).get('frozen'),
            'loop_45_90': (v.get('loop') or {}).get('in_45_90'),
            'text_ok': (v.get('text') or {}).get('at_1280', {}).get('pct_under_12') == 0
                       and (v.get('text') or {}).get('scroll_px_at_1280x720') == 0,
            'deterministic': (v.get('determinism') or {}).get('identical'),
        },
        'failures': failures,
    }
    (OUT / 'CHANGE-RESULT.json').write_text(json.dumps(summary, indent=2))
    print(json.dumps(summary, indent=2))
    sys.exit(1 if failures else 0)
