# Turns the CI workflow into a local script for a side-by-side test build (.dev).
# usage: python mkbuild.py <workflow.yml> <out.sh>
import re, sys, textwrap
y = open(sys.argv[1], encoding='utf-8').read()
STEPS = ['Install locked Capacitor dependencies', 'Prepare web folder', 'Init Capacitor', 'Add Android platform',
         'Upgrade Android Gradle Plugin + Gradle for compileSdk 36', 'Set Android 12+ system splash (dark bg + sharp dedicated icon)',
         'Generate app icons and splash screens', 'Update target SDK and version code',
         'Set MainActivity that natively pads the WebView by system insets', 'Sync web app to Android',
         'Disable Android backup of financial data']
blocks = {}
parts = re.split(r'\n      - name: ', y)
for p in parts[1:]:
    name, rest = p.split('\n', 1)
    one = re.search(r'\n        run: ([^|\n].*)', '\n' + rest)
    m = re.search(r'\n        run: \|\n(.*)', '\n' + rest, re.S)
    if one and (not m or one.start() < m.start()):
        blocks[name.strip()] = one.group(1); continue
    if not m: continue
    body = m.group(1)
    lines = []
    for ln in body.split('\n'):
        if ln.strip() and not ln.startswith('          ') : break
        lines.append(ln)
    blocks[name.strip()] = textwrap.dedent('\n'.join(lines))
out = ['#!/usr/bin/env bash', 'set -e', 'export GITHUB_RUN_NUMBER=900', 'export ANDROID_HOME="$LOCALAPPDATA/Android/Sdk"', 'export ANDROID_SDK_ROOT="$ANDROID_HOME"']
for s in STEPS:
    b = blocks[s]
    # ImageMagick is not on this laptop: Pillow does the same resize + centre on a transparent canvas
    b = re.sub(r'convert (\S+) -resize (\d+)x\d+ -background none -gravity center -extent (\d+)x\d+ (\S+)',
               lambda m: f'python -I -c "from PIL import Image;i=Image.open(\'{m.group(1)}\').convert(\'RGBA\');i.thumbnail(({m.group(2)},{m.group(2)}));c=Image.new(\'RGBA\',({m.group(3)},{m.group(3)}),(0,0,0,0));c.paste(i,(({m.group(3)}-i.width)//2,({m.group(3)}-i.height)//2),i);c.save(\'{m.group(4)}\')"', b)
    b = re.sub(r'^\s*identify .*$', 'true', b, flags=re.M)
    out.append(f'echo "=== {s}"')
    out.append(b)
open(sys.argv[2], 'w', encoding='utf-8', newline='\n').write('\n'.join(out) + '\n')
print('steps', len(STEPS), 'convert left:', sum('convert ' in blocks[s] for s in STEPS))
