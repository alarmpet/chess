# 화면 한 장의 픽셀 통계 — threejs-game-skills 의 「측정 증거」(색 엔트로피 · 가장자리 밀도 · 휘도 대비 · 지배색 비율)를
# 우리 캡처에 재 보려고 다시 썼다. 정의(160×90 격자 · RGB 4비트 통 · 이웃 휘도 차 > 12 · p95−p5)는
# majidmanzarpour/threejs-game-skills(MIT, 8cbda8b) `inspect-threejs-canvas.mjs` 의 computePixelMetrics 를 읽고 따랐다.
# 원문 스크립트는 실행하지 않았다. 점수표 캡처(tools/scorecard_capture.mjs)가 부른다. 쓰는 법은 맨 아래.
import json, math, sys
from PIL import Image


def metrics(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    sx, sy = max(1, w // 160), max(1, h // 90)
    cols, rows = w // sx, h // sy
    px = im.load()
    lum, buckets = [], {}
    for gy in range(rows):
        for gx in range(cols):
            r, g, b = px[gx * sx, gy * sy]
            lum.append(0.2126 * r + 0.7152 * g + 0.0722 * b)
            k = (r >> 4, g >> 4, b >> 4)
            buckets[k] = buckets.get(k, 0) + 1
    n = len(lum)
    s = sorted(lum)
    ent = -sum(c / n * math.log2(c / n) for c in buckets.values())
    edges = checked = 0
    for gy in range(rows - 1):
        for gx in range(cols - 1):
            i = gy * cols + gx
            if max(abs(lum[i] - lum[i + 1]), abs(lum[i] - lum[i + cols])) > 12:
                edges += 1
            checked += 1
    return {
        'file': path.replace('\\', '/').split('/')[-1],
        'size': f'{w}x{h}',
        'entropy': round(ent, 2),
        'edges': round(edges / checked, 3),
        'contrast': round(s[int(n * 0.95)] - s[int(n * 0.05)], 1),
        'mean': round(sum(s) / n, 1),
        'dominant': round(max(buckets.values()) / n, 3),
    }


def diff(a, b):
    """두 그림의 평균 절대차(0~255, 채널 평균)와 다른 픽셀 비율(채널 차 > 8). 크기가 다르면 None."""
    A, B = Image.open(a).convert('RGB'), Image.open(b).convert('RGB')
    if A.size != B.size:
        return None
    pa, pb = A.tobytes(), B.tobytes()
    tot = sum(abs(x - y) for x, y in zip(pa, pb))
    big = sum(1 for i in range(0, len(pa), 3) if max(abs(pa[i] - pb[i]), abs(pa[i + 1] - pb[i + 1]), abs(pa[i + 2] - pb[i + 2])) > 8)
    return {'mad': round(tot / len(pa), 3), 'changed': round(big / (len(pa) // 3), 4)}


if __name__ == '__main__':
    # python tools/pixel_metrics.py <그림...>               → 장마다 통계 JSON 한 줄
    # python tools/pixel_metrics.py --diff <가> <나>         → 평균 절대차 · 바뀐 픽셀 비율
    # python tools/pixel_metrics.py --jpg <원본.png> <사본.jpg> → 기록용 JPEG(품질 85)
    a = sys.argv[1:]
    if a and a[0] == '--diff':
        print(json.dumps(diff(a[1], a[2])))
    elif a and a[0] == '--jpg':
        Image.open(a[1]).convert('RGB').save(a[2], quality=85)
    else:
        for p in a:
            print(json.dumps(metrics(p), ensure_ascii=False))
