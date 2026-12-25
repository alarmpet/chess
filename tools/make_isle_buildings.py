# 섬 건물 여덟을 목표 그림(docs/concepts/2026-12-03-worker-island/1-island-at-work.jpg) 화풍으로 — 2026-12-03 「건물 화풍」.
# 나무 뼈대 · 회벽 · 테라코타 기와 · 점토 장난감 느낌을 한 오두막(tools/make_isle_kit.py cottage)에서 가져와, 건물마다 실루엣이 다르게:
#   house 박공 오두막 · bakery 벽돌 화덕 돔과 굴뚝 · mill 큰 물레바퀴 · market 줄무늬 차양 노점 둘 · shelter 둥근 짚 지붕 오두막
#   power 돌탑 위 빛나는 유리 구슬 · spring 둥근 돌 테두리 온천 · stage 깃발 줄을 단 나무 무대.
# 정점 색 하나 · 재질 하나(건물 하나 = 드로우콜 하나). 문은 +z(섬 장면이 yaw 0 으로 놓는다).
#   "C:\\Program Files\\Blender Foundation\\Blender 5.2\\blender.exe" --background --python tools/make_isle_buildings.py -- public/packs/legend/isle
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_isle_kit import Kit, reset   # noqa: E402

# 문 높이(2026-12-03, MengTo site-3d-game-structures 「먼저 캐릭터 키 · 문 높이」): 섬의 입주 주민은 0.56칸(islandScene.ts syncActors)이고
# 건물은 LOOKS.size / 바닥 폭으로 커진다. 그래서 문은 칸 단위로 0.59 이상(주민 × 1.05)이어야 지나간다 — 건물마다 문 높이를 기록해
# test/isle-doors.test.mjs 가 GLB 의 바닥 폭과 LOOKS 로 칸 단위 문 높이를 다시 잰다.
DOORS = {}
BEAM = 0x6b4426
WALL = 0xf1e6cf
STONE = (0x9c978e, 0x8f8a80)
TILE = (0xcf6a35, 0xbd5b2d, 0xd77a42, 0xc56634)


def foundation(k, x0, z0, W, D, base=0.08):
    k.box((x0, base / 2, z0), (W + 0.04, base, D + 0.04), STONE[1], bevel=0.025)
    n = max(3, int(W / 0.09))
    for i in range(n):
        k.box((x0 - W / 2 + 0.05 + i / n * (W - 0.02), base / 2, z0 + D / 2 + 0.01), (0.085, base, 0.06), STONE[0], bevel=0.02, jitter=0.006)
    return base


def walls(k, x0, z0, W, D, H, base, wall=WALL, beam=BEAM, cross=True):
    k.box((x0, base + H / 2, z0), (W, H, D), wall, bevel=0.012)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box((x0 + sx * W / 2, base + H / 2, z0 + sz * D / 2), (0.05, H + 0.02, 0.05), beam, bevel=0.01)
    for y in (base + 0.02, base + H - 0.01):
        k.box((x0, y, z0 + D / 2 + 0.005), (W + 0.03, 0.04, 0.035), beam, bevel=0.01)
        for sx in (-1, 1):
            k.box((x0 + sx * (W / 2 + 0.005), y, z0), (0.035, 0.04, D + 0.03), beam, bevel=0.01)
    if cross:
        k.box((x0 - W * 0.22, base + H / 2, z0 + D / 2 + 0.01), (0.03, H * 1.05, 0.02), beam, rot=(0, 0, 0.55))


def door(k, x, z, base, w=0.13, h=0.24, col=0x7a4b28):
    k.door = h
    k.box((x, base + h / 2 + 0.01, z + 0.02), (w, h, 0.025), col, bevel=0.012)
    k.ico((x + w * 0.35, base + h / 2, z + 0.04), 0.012, 0xe0b040, sub=1)


def window(k, x, y, z, side='z'):
    if side == 'z':
        k.box((x, y, z + 0.015), (0.14, 0.13, 0.03), BEAM, bevel=0.008)
        k.box((x, y, z + 0.022), (0.1, 0.1, 0.02), 0x3d5f7a, bevel=0.004)
    else:
        k.box((x + 0.015, y, z), (0.03, 0.13, 0.14), BEAM, bevel=0.008)
        k.box((x + 0.022, y, z), (0.02, 0.1, 0.1), 0x3d5f7a, bevel=0.004)


def gable_roof(k, x0, z0, W, D, base, H, rise=0.24, tiles=TILE, thatch=False):
    eave_y = base + H - 0.03
    ridge = base + H + rise
    run = D / 2 + 0.11
    a = math.atan2(ridge - eave_y, run)
    slope = math.hypot(ridge - eave_y, run)
    half = W / 2 + 0.09
    for side in (-1, 1):
        k.box((x0, (ridge + eave_y) / 2, z0 + side * run / 2), (half * 2, 0.04, slope), 0xa94b25 if not thatch else 0xb08a3e, bevel=0.01, rot=(side * a, 0, 0))
        rows = 5 if not thatch else 4
        for row in range(rows):
            t = (row + 0.6) / (rows + 0.4)
            y = ridge - t * (ridge - eave_y) + 0.03 * math.cos(a)
            z = z0 + side * (t * run + 0.03 * math.sin(a))
            if thatch:   # 짚: 줄 하나를 통째로, 끝을 둥글고 두툼하게
                k.box((x0, y, z), (half * 2 + 0.02, 0.05, slope / (rows + 0.6)), 0xd9b25a if row % 2 == 0 else 0xc9a04a, bevel=0.022, seg=2, rot=(side * a, 0, 0), jitter=0.006)
                continue
            n = max(4, int(half * 2 / 0.1))
            off = (row % 2) * 0.5
            for j in range(n):
                x = -half + (j + 0.5 + off * (1 if j < n - 1 else 0)) * (half * 2 / n)
                if x > half - 0.02:
                    continue
                c = tiles[row % 2] if (j + row) % 3 else tiles[2 + row % 2]
                k.box((x0 + x, y, z), (half * 2 / n - 0.012, 0.032, slope / 5.2), c, bevel=0.012, seg=1, rot=(side * a, 0, 0), jitter=0.002)
    for side in (-1, 1):
        x0w, x1w = x0 + side * (W / 2 - 0.02), x0 + side * (W / 2 + 0.015)
        tri = [(z0 - D / 2, base + H), (z0 + D / 2, base + H), (z0, ridge - 0.02)]
        vs = [(x0w, y, z) for z, y in tri] + [(x1w, y, z) for z, y in tri]
        k.poly(vs, [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], 0xece0c6)
    k.box((x0, ridge + 0.015, z0), (half * 2 + 0.02, 0.05, 0.06), 0x8e3f22 if not thatch else 0xa8843a, bevel=0.015)
    return ridge


def awning(k, x, y, z, w, cols=(0xd8463b, 0xf6efe2), depth=0.14, tilt=0.45):
    n = max(3, int(w / 0.035))
    for i in range(n):
        k.box((x - w / 2 + (i + 0.5) * w / n, y, z), (w / n, 0.012, depth), cols[i % 2], rot=(tilt, 0, 0), bevel=0.004)


def crate(k, x, y, z, fill):
    k.box((x, y + 0.04, z), (0.12, 0.08, 0.1), 0x9a6a3c, bevel=0.01)
    for i in range(4):
        k.ico((x - 0.03 + (i % 2) * 0.06, y + 0.09, z - 0.02 + (i // 2) * 0.04), 0.026, fill, sub=1, jitter=0.003)


def chimney(k, x, y, z, smoke=False):
    k.box((x, y, z), (0.1, 0.26, 0.1), 0x9a948a, bevel=0.015, jitter=0.004)
    k.box((x, y + 0.14, z), (0.13, 0.03, 0.13), 0x7d776e, bevel=0.01)


def barrel(k, x, y, z):
    k.cyl((x, y + 0.07, z), 0.055, 0.14, 0x8a5a30, verts=10, bevel=0.01)
    for yy in (y + 0.03, y + 0.11):
        k.cyl((x, yy, z), 0.058, 0.015, 0x4d4a46, verts=10)


# ── 집: 박공 오두막(키트 오두막과 같은 꼴, 장식만 조금 다르게)
def house():
    k = Kit(101)
    W, D, H = 0.62, 0.5, 0.58
    b = foundation(k, 0, 0, W, D)
    walls(k, 0, 0, W, D, H, b)
    door(k, 0.12, D / 2, b, w=0.16, h=0.5)
    window(k, -0.15, b + 0.36, D / 2)
    window(k, W / 2, b + 0.36, 0.06, side='x')
    r = gable_roof(k, 0, 0, W, D, b, H)
    chimney(k, -0.16, r + 0.02, -0.08)
    awning(k, 0.12, b + 0.55, D / 2 + 0.07, 0.2)
    barrel(k, -0.26, b, D / 2 + 0.1)
    k.export('b-house')


# ── 빵집: 집 옆에 벽돌 화덕 돔(굴뚝 둘), 문 위 노란 차양, 빵 간판
def bakery():
    k = Kit(103)
    W, D, H = 0.52, 0.48, 0.58
    b = foundation(k, -0.08, 0, W, D)
    walls(k, -0.08, 0, W, D, H, b, wall=0xf5e2c0)
    door(k, -0.02, D / 2, b, w=0.15, h=0.5)
    window(k, -0.24, b + 0.36, D / 2)
    r = gable_roof(k, -0.08, 0, W, D, b, H)
    chimney(k, -0.22, r, -0.06)
    awning(k, -0.02, b + 0.55, D / 2 + 0.07, 0.2, cols=(0xf2b631, 0xfbf1d8))
    # 화덕: 벽돌 반구 + 입구 + 굴뚝
    k.ico((0.27, b + 0.02, 0.05), 0.17, 0xb85a34, sub=2, squash=(1, 0.95, 1), jitter=0.006)
    k.box((0.27, b + 0.07, 0.21), (0.1, 0.09, 0.03), 0x3a2418, bevel=0.01)
    k.box((0.27, b + 0.07, 0.215), (0.06, 0.05, 0.03), 0xff9a3a, bevel=0.008)
    k.cyl((0.31, b + 0.26, -0.02), 0.035, 0.22, 0x8f4a30, verts=8)
    k.box((-0.3, b + 0.02, D / 2 + 0.12), (0.18, 0.04, 0.1), 0x8a5a30, bevel=0.01)       # 빵 진열 판
    for i in range(3):
        k.ico((-0.32 + i * 0.05, b + 0.03, D / 2 + 0.12), 0.03, 0xd99a45, sub=1, squash=(1.5, 0.7, 1))
    k.export('b-bakery')


# ── 물레방아: 좁고 높은 나무 집 + 옆에 큰 물레바퀴 + 물길
def mill():
    k = Kit(105)
    W, D, H = 0.42, 0.44, 0.64
    b = foundation(k, -0.12, 0, W, D)
    walls(k, -0.12, 0, W, D, H, b, wall=0xc9935a, cross=False)
    for i in range(7):                                                                     # 판자 줄
        k.box((-0.12, b + 0.06 + i * 0.09, D / 2 + 0.008), (W - 0.02, 0.012, 0.01), 0xa8743f)
    door(k, -0.12, D / 2, b, w=0.15, h=0.52)
    window(k, -0.21, b + 0.56, D / 2)
    gable_roof(k, -0.12, 0, W, D, b, H, rise=0.22)
    # 물길과 바퀴(축은 x)
    k.box((0.2, 0.025, 0), (0.22, 0.05, 0.7), 0x8f8a80, bevel=0.015)       # 물길(0.9 → 0.7: 바닥 폭이 줄어 건물이 덜 작아진다)
    k.box((0.2, 0.05, 0), (0.15, 0.02, 0.7), 0x4fa9d6, bevel=0.006)
    cx, cy, R = 0.2, 0.33, 0.27
    # 각 a 에서 바퀴 위 점은 (y, z) = (sin a, cos a)·R. x 축 회전 θ 는 판의 z 를 (0, -sinθ, cosθ) 로, y 를 (0, cosθ, sinθ) 로 보낸다.
    #   테두리 조각(길이 = z)은 접선 (0, cos a, -sin a) 을 따라야 하므로 θ = -(a + π/2), 살 · 물받이(길이 = y)는 반지름 (0, sin a, cos a) 이라 θ = π/2 - a.
    for i in range(16):                                                                    # 테두리(안 · 밖 두 겹)
        a = (i + 0.5) / 16 * math.pi * 2
        for xo in (-0.035, 0.035):
            k.box((cx + xo, cy + math.sin(a) * R, math.cos(a) * R), (0.025, 0.035, 2 * R * math.sin(math.pi / 16) + 0.01), 0x7a4e2b, rot=(-(a + math.pi / 2), 0, 0), bevel=0.005)
    for i in range(8):                                                                     # 살과 물받이
        a = i / 8 * math.pi * 2
        k.box((cx, cy + math.sin(a) * R / 2, math.cos(a) * R / 2), (0.025, R, 0.025), 0x8a5a32, rot=(math.pi / 2 - a, 0, 0))
        k.box((cx, cy + math.sin(a) * (R - 0.02), math.cos(a) * (R - 0.02)), (0.1, 0.1, 0.018), 0x9a6a3c, rot=(math.pi / 2 - a, 0, 0), bevel=0.006)
    k.cyl((cx - 0.06, cy, 0), 0.03, 0.14, 0x4d4a46, verts=8, rot=(0, 0, math.pi / 2))
    k.export('b-mill')


# ── 장터: 줄무늬 차양 노점 둘(빨강 · 청록), 판대 위 채소 상자
def market():
    k = Kit(107)
    for (x0, cols, fills) in ((-0.2, (0xd8463b, 0xf6efe2), (0xe8782a, 0x5fa83a)), (0.22, (0x2f9e98, 0xf6efe2), (0xd23b3b, 0xf2c84a))):
        for sx in (-1, 1):
            for sz in (-1, 1):
                k.box((x0 + sx * 0.15, 0.2, sz * 0.15 - 0.02), (0.03, 0.4, 0.03), BEAM, bevel=0.008)
        k.box((x0, 0.13, 0.08), (0.34, 0.04, 0.16), 0x9a6a3c, bevel=0.012)                  # 판대
        k.box((x0, 0.06, 0.08), (0.32, 0.12, 0.12), 0x8a5a32, bevel=0.01)
        for i in range(2):
            crate(k, x0 - 0.08 + i * 0.16, 0.15, 0.08, fills[i])
        awning(k, x0, 0.42, -0.02, 0.38, cols=cols, depth=0.36, tilt=0.32)
        k.box((x0, 0.47, -0.17), (0.4, 0.03, 0.04), BEAM, bevel=0.008)
    barrel(k, 0.02, 0, -0.3)
    crate(k, 0.38, 0, 0.32, 0xe8782a)
    k.export('b-market')


# ── 산호 쉼터: 둥근 회벽 오두막 + 층진 짚 원뿔 지붕 + 둥근 문, 산호 장식 조금
def shelter():
    k = Kit(109)
    k.cyl((0, 0.04, 0), 0.36, 0.08, STONE[1], verts=16, bevel=0.02)
    WH = 0.64
    k.cyl((0, 0.08 + WH / 2, 0), 0.31, WH, 0xf3e4c4, verts=16, bevel=0.01)
    for i in range(8):
        a = i / 8 * math.pi * 2
        k.box((math.sin(a) * 0.31, 0.08 + WH / 2, math.cos(a) * 0.31), (0.04, WH + 0.02, 0.04), BEAM, rot=(0, a, 0))
    top = 0.08 + WH
    for j, (r, y, h, c) in enumerate(((0.46, top + 0.06, 0.16, 0xd9b25a), (0.36, top + 0.18, 0.16, 0xc9a04a), (0.24, top + 0.3, 0.16, 0xd9b25a))):
        k.cyl((0, y, 0), r, h, c, verts=16, r2=r * 0.62, bevel=0.02)
    k.ico((0, top + 0.42, 0), 0.05, 0xa8843a, sub=1)
    k.door = 0.56
    k.box((0, 0.08 + 0.28, 0.31), (0.16, 0.56, 0.04), 0x7a4b28, bevel=0.03, seg=3)
    window(k, -0.2, 0.5, 0.23)
    for i in range(3):                                                                     # 분홍 산호 화분
        x = -0.3 + i * 0.3
        k.cyl((x, 0.05, 0.4), 0.05, 0.08, 0xb5713e, verts=8)
        for j in range(3):
            k.cyl((x + (j - 1) * 0.02, 0.13, 0.4), 0.012, 0.1, 0xf07aa0, verts=5, r2=0.006, rot=((j - 1) * 0.4, 0, (j - 1) * 0.3))
    k.export('b-shelter')


# ── 플랑크톤 발전소: 돌탑 + 구리 띠 + 꼭대기 큰 유리 구슬(옅은 연두, 밤에 빛은 코드가 켠다)
def power():
    k = Kit(111)
    k.cyl((0, 0.05, 0), 0.32, 0.1, STONE[1], verts=14, bevel=0.02)
    for i in range(3):
        r = 0.24 - i * 0.03
        k.cyl((0, 0.1 + 0.1 + i * 0.18, 0), r, 0.18, STONE[i % 2], verts=12, r2=r - 0.02, bevel=0.02)
        k.cyl((0, 0.1 + 0.19 + i * 0.18, 0), r + 0.01, 0.03, 0xc07a3a, verts=12)
    k.door = 0.46
    k.box((0, 0.1 + 0.23, 0.2), (0.14, 0.46, 0.06), 0x7a4b28, bevel=0.02)
    k.ico((0, 0.84, 0), 0.17, 0xcff7a8, sub=3, smooth=True)
    for i in range(4):
        a = i / 4 * math.pi * 2 + 0.4
        k.box((math.sin(a) * 0.15, 0.74, math.cos(a) * 0.15), (0.025, 0.14, 0.025), 0xc07a3a, rot=(0, a, 0.3))
    k.cyl((0, 1.0, 0), 0.05, 0.05, 0xc07a3a, verts=10)
    k.export('b-power')


# ── 온천: 둥근 돌 테두리 + 맑은 물 + 나무 들통 · 수건 걸이
def spring():
    k = Kit(113)
    k.cyl((0, 0.02, 0), 0.4, 0.04, 0x8f8a80, verts=18)
    k.cyl((0, 0.05, 0), 0.3, 0.03, 0x5fc7d6, verts=18)
    for i in range(14):
        a = i / 14 * math.pi * 2
        k.ico((math.cos(a) * 0.34, 0.07, math.sin(a) * 0.34), 0.07 + (i % 3) * 0.01, STONE[i % 2], sub=1, squash=(1.2, 0.8, 1), jitter=0.01)
    barrel(k, 0.3, 0.02, 0.3)
    for x in (-0.38, -0.2):
        k.box((x, 0.18, -0.36), (0.03, 0.34, 0.03), BEAM)
    k.box((-0.29, 0.34, -0.36), (0.24, 0.025, 0.025), BEAM)
    k.box((-0.29, 0.27, -0.35), (0.14, 0.12, 0.01), 0xf6efe2, bevel=0.004)
    k.export('b-spring')


# ── 축제 무대: 높인 나무 무대 + 뒷벽 + 붉은 휘장 + 깃발 줄 + 등 둘
def stage():
    k = Kit(115)
    k.box((0, 0.08, 0.02), (0.82, 0.16, 0.6), 0x9a6a3c, bevel=0.02)
    for i in range(6):
        k.box((-0.35 + i * 0.14, 0.165, 0.02), (0.13, 0.012, 0.58), 0xb07a45 if i % 2 else 0xa36f3e)
    k.box((0, 0.45, -0.26), (0.82, 0.58, 0.05), 0x8a5a32, bevel=0.015)
    for sx in (-1, 1):
        k.box((sx * 0.4, 0.48, 0.28), (0.05, 0.64, 0.05), BEAM, bevel=0.01)
        k.box((sx * 0.3, 0.44, -0.2), (0.18, 0.5, 0.04), 0xc0353a, bevel=0.02, jitter=0.004)
        k.ico((sx * 0.4, 0.82, 0.28), 0.05, 0xffd27a, sub=1)
    k.box((0, 0.76, -0.24), (0.86, 0.06, 0.07), 0xc0353a, bevel=0.015)
    cols = (0xd8463b, 0xf2c84a, 0x2f9e98, 0xf6efe2, 0x7fb84a)
    for i in range(9):                                                                     # 깃발 줄(무대 앞)
        x = -0.36 + i * 0.09
        y = 0.74 - 0.05 * math.sin(i / 8 * math.pi)
        k.poly([(x - 0.03, y, 0.28), (x + 0.03, y, 0.28), (x, y - 0.07, 0.28)], [(0, 1, 2), (0, 2, 1)], cols[i % 5])
    k.box((0, 0.745, 0.28), (0.8, 0.006, 0.006), 0x4d4a46)
    for i in range(3):
        k.box((-0.2 + i * 0.2, 0.06, 0.36), (0.16, 0.08, 0.05), 0x8a5a32, bevel=0.01)       # 계단
    k.export('b-stage')


# ── 업그레이드 부품(2026-12-03, MengTo site-3d-game-structures 「업그레이드마다 카메라에서 알아볼 변화 하나 · 문 자리는 그대로」).
# 단계 1 화분과 등, 단계 2 옆 덧채(외쪽 지붕 헛간 + 장작), 단계 3 금 깃발 기둥. 칸 단위 그대로 놓는다(섬이 배율 1 로 둔다).
def up_planter():
    k = Kit(201)
    k.box((0, 0.05, 0), (0.24, 0.09, 0.09), 0x8a5a32, bevel=0.012)
    cols = (0xf28bb4, 0xfbf3ea, 0xf6d04d, 0xe8574a)
    for i in range(5):
        x = -0.09 + i * 0.045
        k.ico((x, 0.11, 0), 0.03, 0x6aa63e, sub=1, squash=(1, 0.8, 1))
        k.ico((x, 0.14, 0.005), 0.018, cols[i % 4], sub=1)
    k.box((0.17, 0.16, 0), (0.025, 0.32, 0.025), 0x3f3a36)                   # 등 기둥
    k.box((0.17, 0.34, 0), (0.07, 0.08, 0.07), 0xffd27a, bevel=0.01)
    k.box((0.17, 0.39, 0), (0.09, 0.02, 0.09), 0x3f3a36, bevel=0.006)
    k.export('up-planter')


def up_shed():
    k = Kit(203)
    k.box((0, 0.015, 0), (0.28, 0.03, 0.26), 0x8f8a80, bevel=0.01)
    k.box((0, 0.14, 0), (0.24, 0.22, 0.22), 0xb07a45, bevel=0.01)
    for i in range(4):
        k.box((0, 0.06 + i * 0.05, 0.112), (0.23, 0.008, 0.006), 0x8a5a32)
    k.box((0.04, 0.1, 0.115), (0.08, 0.15, 0.012), 0x6b4426, bevel=0.006)
    a = 0.35
    for row in range(3):                                                      # 외쪽 지붕(뒤가 높다)
        k.box((0, 0.3 - row * 0.035, -0.08 + row * 0.1), (0.32, 0.025, 0.11), TILE[row % 2], bevel=0.008, seg=1, rot=(a, 0, 0))
    for i in range(3):                                                        # 장작
        for j in range(2 - i // 2):
            k.cyl((-0.17, 0.035 + i * 0.05, -0.06 + j * 0.06 + (i % 2) * 0.03), 0.025, 0.14, 0x9a6a3c, verts=6, rot=(0, 0, math.pi / 2))
    k.export('up-shed')


def up_banner():
    k = Kit(205)
    k.cyl((0, 0.03, 0), 0.06, 0.06, 0x8f8a80, verts=8, bevel=0.01)
    k.cyl((0, 0.47, 0), 0.016, 0.88, 0x6b4426, verts=6)
    k.ico((0, 0.93, 0), 0.035, 0xf2c84a, sub=1)
    # 깃발천: 첫 그림에서 막대로만 읽혀(12-03) 크게 — 붉은 사각 천 + 금 테 + 가운데 금 왕관 점, 두께가 있어 옆에서도 보인다
    k.box((0.17, 0.75, 0), (0.3, 0.22, 0.012), 0xc0353a, bevel=0.004)
    k.box((0.17, 0.865, 0), (0.31, 0.025, 0.018), 0xf2c84a)
    k.box((0.17, 0.635, 0), (0.31, 0.025, 0.018), 0xf2c84a)
    k.ico((0.17, 0.75, 0.01), 0.04, 0xf2c84a, sub=1, squash=(1, 1, 0.4))
    k.export('up-banner')


if __name__ == '__main__':
    import make_isle_kit
    _export = make_isle_kit.Kit.export
    def export(self, name):   # 문이 있는 건물은 문 높이(모델 단위)를 남긴다
        if getattr(self, 'door', None):
            DOORS[name] = round(self.door, 4)
        return _export(self, name)
    make_isle_kit.Kit.export = export
    for make in (house, bakery, mill, market, shelter, power, spring, stage, up_planter, up_shed, up_banner):
        reset()
        make()
    with open(os.path.join(make_isle_kit.OUT, 'doors.json'), 'w', encoding='utf8') as f:
        json.dump(DOORS, f, indent=1, sort_keys=True)
    print('DOORS', DOORS)
    print('BUILDINGS DONE')
