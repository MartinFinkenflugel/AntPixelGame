#!/usr/bin/env python3
"""Bake solver-verified stacks for levels.js with engine.js, inline both into shell.html -> ../index.html.
usage: build.py [output file] | build.py --check   (is the committed index.html exactly what the sources build?)"""
import datetime, os, re, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__)); game = os.path.dirname(here)
baked = subprocess.run(['node', os.path.join(here, 'bake.js'), game], check=True, capture_output=True, text=True)
sys.stderr.write(baked.stderr)
if 'FAILED' in baked.stderr: sys.exit('some levels failed to bake')

def version():
    """Build date (UTC) + last commit that changed the sources; '+' means built with uncommitted source changes on top."""
    date = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M UTC')
    git = lambda *a: subprocess.run(['git', '-C', game, *a, '--', 'src', 'engine.js', 'levels.js'], check=True, capture_output=True, text=True).stdout.strip()
    try:
        commit = git('log', '-1', '--abbrev=7', '--format=%h')
        if commit and git('status', '--porcelain'): commit += '+'
    except (OSError, subprocess.CalledProcessError): commit = ''   # not a git checkout
    return date + ' · ' + (commit or 'no commit')

def build(ver):
    eng = open(os.path.join(game, 'engine.js')).read()
    shell = open(os.path.join(here, 'shell.html')).read()
    esc = lambda t: t.replace('</script', '<\\/script')
    return shell.replace('/*__ENGINE__*/', esc(eng)).replace('/*__LEVELS__*/', esc(baked.stdout)).replace('__VERSION__', ver)

if sys.argv[1:] == ['--check']:
    page = open(os.path.join(game, 'index.html')).read()
    # Only the version line may differ from a fresh build, and only as a date and a commit, so nothing can hide in it.
    ver = re.search(r'Version: (\d{4}-\d\d-\d\d \d\d:\d\d UTC · (?:[0-9a-f]{7,40}\+?|no commit))</p>', page)
    if not ver or build(ver[1]) != page:
        sys.exit('index.html is not what the sources build. Do not edit it by hand: run python3 src/build.py and commit the result.')
    print('index.html matches the sources')
else:
    ver = version(); out = build(ver)
    dst = sys.argv[1] if len(sys.argv) > 1 else os.path.join(game, 'index.html')
    open(dst, 'w').write(out)
    print('built', dst, len(out), 'bytes, version', ver)
