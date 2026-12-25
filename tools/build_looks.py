# Build every look-stage GLB the legend pack ships (PLAN §14.2) from the rigged single-colour models:
#   <species>.glb     (stage 1 아기)   → <species>_w.glb / _b.glb
#   <species>_s2.glb  (stage 2 자람)   → <species>_s2_w.glb / _b.glb
#   <species>_s3.glb  (stage 3 의젓함) → <species>_s3_w.glb / _b.glb
#   <species>_s3.glb  + starlit bake   → <species>_s4.glb → <species>_s4_w.glb / _b.glb   (stage 4 별빛 털)
# Kingdom colours come from tools/kingdom_variant.py, stars from tools/starlit_variant.py (Blender 5.2 headless).
#   python tools/build_looks.py [species ...] [--only s1,s2,s3,s4] [--force]
# 리마스터 기본 모델에서 세 성장 단계를 다시 제작하고 별도 폴더에 보관한다.
#   python tools/build_looks.py [species ...] --remaster-growth D:/tmp/growth
import argparse
import os
from pathlib import Path
import subprocess
import time

from growth_clip_data import preserve_growth_clips

CHESS = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BLENDER = r'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
LEG = os.path.join(CHESS, 'public', 'packs', 'legend')
SPECIES = ['lion', 'tiger', 'rhino', 'panda', 'kangaroo', 'meerkat']
parser = argparse.ArgumentParser()
parser.add_argument('species', nargs='*')
parser.add_argument('--force', action='store_true')
parser.add_argument('--only')
parser.add_argument('--remaster-growth', metavar='FOLDER')
args = parser.parse_args()
species = args.species or SPECIES
only = set(args.only.split(',')) if args.only is not None else None
output = os.path.abspath(args.remaster_growth) if args.remaster_growth else LEG
if args.remaster_growth:
    if any(name not in SPECIES for name in species):
        parser.error('--remaster-growth는 전설 팩의 기본 여섯 동물에 적용합니다.')
    if Path(output).resolve().is_relative_to(Path(LEG).resolve()):
        parser.error('--remaster-growth에는 공개 팩 밖의 작업 폴더를 지정하세요.')
    if only is None:
        only = {'s2', 's3', 's4'}
    elif only - {'s2', 's3', 's4'}:
        parser.error('--remaster-growth는 s2, s3, s4를 제작합니다.')

def blender(script, *a):
    t = time.time()
    r = subprocess.run([BLENDER, '--background', '--threads', '6', '--python-exit-code', '1',
                        '--python', os.path.join(CHESS, 'tools', script), '--', *a],
                       capture_output=True, text=True, encoding='utf-8', errors='replace')
    ok = r.returncode == 0 and 'DONE' in (r.stdout or '')
    print(f'  [{round(time.time() - t)} s] {script} {os.path.basename(a[1])} {"ok" if ok else "FAILED"}', flush=True)
    if not ok:
        print((r.stdout or '')[-800:], (r.stderr or '')[-800:]); raise SystemExit(1)

def need(path, source):
    return args.force or not os.path.exists(path) or os.path.getmtime(path) < os.path.getmtime(source)

for n in species:
    print('==', n, flush=True)
    source = Path(LEG, f'{n}.glb')
    if args.remaster_growth:
        blender('grow_legend_piece.py', str(source), output)
    stages = {'s1': n, 's2': f'{n}_s2', 's3': f'{n}_s3', 's4': f'{n}_s4'}
    for st, base in stages.items():
        if only and st not in only: continue
        src = os.path.join(output, f'{base}.glb')
        if st == 's4':
            s3 = os.path.join(output, f'{n}_s3.glb')
            if not os.path.exists(s3): print('  skip s4 (no s3 yet)'); continue
            if need(src, s3): blender('starlit_variant.py', s3, src)
        if not os.path.exists(src): print(f'  skip {st} (no {base}.glb yet)'); continue
        for side in ('w', 'b'):
            out = os.path.join(output, f'{base}_{side}.glb')
            if need(out, src):
                blender('kingdom_variant.py', src, out, side)
    if args.remaster_growth:
        paths = [Path(output, f'{n}_s{stage}.glb') for stage in (2, 3)]
        for stage in sorted(only):
            base = stages[stage]
            if stage == 's4':
                paths.append(Path(output, f'{base}.glb'))
            paths += [Path(output, f'{base}_{side}.glb') for side in ('w', 'b')]
        for path in paths:
            preserve_growth_clips(source, path)
print('BUILD_LOOKS_DONE')
