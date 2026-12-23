#!/usr/bin/env python3
"""Bake solver-verified stacks for levels.js with engine.js, inline both into shell.html -> ../index.html.
usage: build.py [output file] | build.py --check   (is the committed index.html exactly what the sources build?)"""
import os, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__)); game = os.path.dirname(here)
baked = subprocess.run(['node', os.path.join(here, 'bake.js'), game], check=True, capture_output=True, text=True)
sys.stderr.write(baked.stderr)
if 'FAILED' in baked.stderr: sys.exit('some levels failed to bake')
eng = open(os.path.join(game, 'engine.js')).read()
shell = open(os.path.join(here, 'shell.html')).read()
esc = lambda t: t.replace('</script', '<\\/script')
out = shell.replace('/*__ENGINE__*/', esc(eng)).replace('/*__LEVELS__*/', esc(baked.stdout))

if sys.argv[1:] == ['--check']:
    if open(os.path.join(game, 'index.html')).read() != out:
        sys.exit('index.html is not what the sources build. Do not edit it by hand: run python3 src/build.py and commit the result.')
    print('index.html matches the sources')
else:
    dst = sys.argv[1] if len(sys.argv) > 1 else os.path.join(game, 'index.html')
    open(dst, 'w').write(out)
    print('built', dst, len(out), 'bytes')
