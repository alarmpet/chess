# Polyfork(polyfork.dev, CC BY 4.0) 모델을 우리 섬으로 들인다 — 받기 · 섬 규격으로 고치기 · 출처 기록(2026-12-07, 대표 「넣고 크레딧 화면도 만들어 … 최대한 적극 활용해서」).
#   python -X utf8 tools/import_polyfork.py            # tools/polyfork_manifest.json 의 모든 줄(이미 들인 것은 건너뜀)
#   python -X utf8 tools/import_polyfork.py --only prop-bench,furn-pf-cake-stand --force
# 하나씩 받는다(사이트 약관): D:/tools/polyfork/pf.py get <id> --meta → D:/tmp/polyfork-in. 받은 원본은 저장소에 넣지 않는다.
# 고친 모델: public/packs/legend/isle/pf/<as>.glb (정점 색 · 재질 하나 · 칸 단위 · +z 가 앞).
# 출처: public/packs/legend/isle/pf/credits.json(게임의 「만든 사람들」 화면이 읽는다) + CREDITS.md 의 Polyfork 절(이 도구가 다시 쓴다).
import argparse, json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = os.path.join(ROOT, 'tools', 'polyfork_manifest.json')
OUT_DIR = os.path.join(ROOT, 'public', 'packs', 'legend', 'isle', 'pf')
CREDITS_JSON = os.path.join(OUT_DIR, 'credits.json')
CREDITS_MD = os.path.join(ROOT, 'CREDITS.md')
DL = 'D:/tmp/polyfork-in'
PF = 'D:/tools/polyfork/pf.py'
BLENDER = r'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
MARK_A, MARK_B = '<!-- polyfork:start -->', '<!-- polyfork:end -->'


def fetch(pid):
    glb, meta = f'{DL}/{pid}.glb', f'{DL}/{pid}.json'
    if not (os.path.exists(glb) and os.path.exists(meta)):
        subprocess.run([sys.executable, '-I', '-X', 'utf8', PF, 'get', pid, '--dir', DL, '--meta'], check=True)
    m = json.load(open(meta, encoding='utf-8'))
    credit = m['license'].split(' — ', 1)[1] if ' — ' in m['license'] else ''
    if 'CC BY 4.0' not in credit:
        raise SystemExit(f'{pid}: CC BY 4.0 credit 줄을 찾지 못함 — 들이지 않는다')
    return glb, m, credit


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='')
    ap.add_argument('--force', action='store_true')
    a = ap.parse_args()
    only = set(filter(None, a.only.split(',')))
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(DL, exist_ok=True)
    entries = json.load(open(MANIFEST, encoding='utf-8'))['models']
    old = {c['as']: c for c in (json.load(open(CREDITS_JSON, encoding='utf-8')) if os.path.exists(CREDITS_JSON) else [])}
    for e in entries:
        if only and e['as'] not in only:
            continue
        out = os.path.join(OUT_DIR, e['as'] + '.glb')
        if os.path.exists(out) and not a.force and e['as'] in old:
            continue
        glb, meta, credit = fetch(e['id'])
        extras, extra_credits = [], []
        for ex in e.get('extras', []):
            eg, em, ec = fetch(ex['id'])
            extras.append({**ex, 'src': eg})
            extra_credits.append(ec)
        job = {'src': glb, 'out': out.replace('\\', '/'), 'height': e['height'], 'fit': e.get('fit'), 'yaw': e.get('yaw', 0), 'extras': extras}
        jp = f'{DL}/_job_{e["as"]}.json'
        json.dump(job, open(jp, 'w', encoding='utf-8'))
        r = subprocess.run([BLENDER, '--background', '--python', os.path.join(ROOT, 'tools', 'polyfork_blend.py'), '--', jp], capture_output=True, text=True, encoding='utf-8', errors='replace')
        line = next((l for l in r.stdout.splitlines() if l.startswith('PFOUT ')), None)
        if not line:
            print(r.stdout[-2000:], r.stderr[-2000:])
            raise SystemExit(f'{e["as"]}: Blender 변환 실패')
        res = json.loads(line[6:])
        changes = '뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임' + (f', 앞 방향 {e["yaw"]}° 돌림' if e.get('yaw') else '') + (f', {len(extras)}개 모델과 합침' if extras else '')
        old[e['as']] = {'as': e['as'], 'id': e['id'], 'title': meta['name'], 'credit': credit, 'extras': extra_credits, 'use': e.get('use', ''), 'changes': changes, 'tris': res['tris']}
        print(f'{e["as"]:<28} {res["tris"]:>5} tris  {res["size"]}  ← {e["id"]}')
    rows = [old[k] for k in sorted(old)]
    json.dump(rows, open(CREDITS_JSON, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    md = open(CREDITS_MD, encoding='utf-8').read()
    lines = [MARK_A, '', '### Polyfork 모델 (CC BY 4.0, 출처 표기 — `tools/import_polyfork.py` 가 다시 쓴다)', '',
             '| 우리 파일 | 쓰는 곳 | 원본 · credit | 고친 것 |', '| :-- | :-- | :-- | :-- |']
    for c in rows:
        src = c['credit'] + ''.join(f' + {x}' for x in c['extras'])
        lines.append(f'| `isle/pf/{c["as"]}.glb` | {c["use"]} | {src} | {c["changes"]} |')
    lines += ['', MARK_B]
    block = '\n'.join(lines)
    if MARK_A in md:
        md = md[:md.index(MARK_A)] + block + md[md.index(MARK_B) + len(MARK_B):]
    else:
        md = md.replace('## 개발용 에이전트 스킬', block + '\n\n## 개발용 에이전트 스킬', 1)
    open(CREDITS_MD, 'w', encoding='utf-8').write(md)
    print('credits', len(rows))


if __name__ == '__main__':
    main()
