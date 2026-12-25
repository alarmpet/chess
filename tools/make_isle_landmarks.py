# 명소(2026-12-07, docs/plans/2026-12-04-cozy-games-reinterpret-plan.md §3-4 4단계 · 일꾼 섬 계획 §4.2 W4):
# 영웅(장인) 일꾼만 짓는 동물별 명소. 첫 시험은 코뿔소의 「등대」 하나(R1 빵집 방처럼 한 채로 방향을 본다).
# 섬 건물과 같은 점토 장난감 화풍(make_isle_kit.Kit — 정점 색 하나 · 재질 하나, 모델 하나 = 드로우콜 하나). 외부 에셋 없음.
#   "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --python tools/make_isle_landmarks.py -- public/packs/legend/isle
# 여러 판에 걸쳐 짓는다: 섬 장면이 짓기 연출(src/village/buildReveal.js)의 「아래에서 위로」 순서를 단계 ⅓ · ⅔ · 1 에서 멈춰 보여 준다.
# 그래서 높이 순서가 곧 단계다 — 아래 ⅓ = 돌 기초 · 문, 가운데 = 줄무늬 탑, 위 = 난간 · 등실 · 지붕.
# 좌표는 칸 단위(칸 중심이 원점, 문은 +z). 섬 장면이 다른 건물처럼 바닥 폭으로 크기를 맞춘다.
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_isle_kit import Kit, reset   # noqa: E402

STONE = (0x9c978e, 0x8f8a80, 0xa7a196)
RED = 0xd8463b
CREAM = 0xf6efe2
BEAM = 0x6b4426


# ── 등대(코뿔소): 둥근 돌 기초 + 계단 + 붉은 · 흰 줄무늬 탑 + 둘레 난간 + 유리 등실 + 붉은 고깔 지붕 + 꼭대기 풍향 깃
def lm_rhino():
    k = Kit(401)
    # 기초: 둥근 돌 받침 두 겹 + 둘레 돌덩이
    k.cyl((0, 0.04, 0), 0.38, 0.08, STONE[1], verts=16, bevel=0.02)
    k.cyl((0, 0.11, 0), 0.31, 0.07, STONE[0], verts=16, bevel=0.015)
    for i in range(12):
        a = i / 12 * math.pi * 2 + 0.2
        k.ico((math.cos(a) * 0.36, 0.06, math.sin(a) * 0.36), 0.045 + (i % 3) * 0.008, STONE[i % 3], sub=1, squash=(1.2, 0.8, 1), jitter=0.006)
    # 앞 계단 둘 + 문
    for i, (z, y) in enumerate(((0.34, 0.03), (0.3, 0.08))):
        k.box((0, y, z), (0.2 - i * 0.03, 0.05, 0.08), STONE[2], bevel=0.01)
    # 탑: 아래가 넓은 원뿔대 여섯 마디, 붉은 · 흰 줄무늬
    y = 0.145
    r = 0.24
    for i in range(6):
        h = 0.16
        r2 = r - 0.022
        k.cyl((0, y + h / 2, 0), r, h, RED if i % 2 == 0 else CREAM, verts=14, r2=r2, bevel=0.006)
        y += h
        r = r2
    top = y
    # 문(+z) · 작은 창 둘(옆면)
    k.door = 0.26
    k.box((0, 0.145 + 0.13, 0.235), (0.11, 0.26, 0.04), 0x7a4b28, bevel=0.012)
    k.box((0, 0.145 + 0.27, 0.24), (0.13, 0.03, 0.04), BEAM, bevel=0.006)
    for yy, side in ((0.55, 1), (0.82, -1)):
        rr = 0.24 - (yy - 0.145) / 0.16 * 0.022
        k.box((side * rr, yy, 0.0), (0.04, 0.07, 0.06), 0x3b4a5a, bevel=0.008)
    # 난간 받침 + 기둥 + 위 띠
    k.cyl((0, top + 0.02, 0), r + 0.07, 0.04, STONE[1], verts=16, bevel=0.01)
    for i in range(12):
        a = i / 12 * math.pi * 2
        k.box((math.cos(a) * (r + 0.05), top + 0.08, math.sin(a) * (r + 0.05)), (0.018, 0.09, 0.018), BEAM)
    k.cyl((0, top + 0.13, 0), r + 0.06, 0.015, BEAM, verts=16)
    # 등실: 노란 빛 유리 + 기둥 넷 + 위 테
    k.cyl((0, top + 0.13, 0), r - 0.02, 0.18, 0xfff2a8, verts=12)
    for i in range(4):
        a = i / 4 * math.pi * 2 + math.pi / 4
        k.box((math.cos(a) * (r - 0.01), top + 0.13, math.sin(a) * (r - 0.01)), (0.022, 0.19, 0.022), 0x3a3a3a)
    k.cyl((0, top + 0.23, 0), r + 0.02, 0.03, 0x3a3a3a, verts=12)
    # 지붕: 붉은 고깔 + 꼭대기 공 · 깃
    k.cyl((0, top + 0.32, 0), r + 0.03, 0.16, RED, verts=12, r2=0.015, bevel=0.004)
    k.ico((0, top + 0.42, 0), 0.025, 0x3a3a3a, sub=1)
    k.box((0.04, top + 0.47, 0), (0.07, 0.04, 0.005), 0xf4c542)
    k.box((0, top + 0.46, 0), (0.008, 0.1, 0.008), 0x3a3a3a)
    k.export('lm-rhino')


if __name__ == '__main__':
    for make in (lm_rhino,):
        reset()
        make()
    print('LANDMARKS DONE')
