# 건물 안 꾸미기 R1 · R2(2026-12-04, docs/plans/2026-12-04-building-interiors-plan.md): 빵집 · 산호 쉼터 방 껍데기와 가구 다섯씩.
# 대표 「건물안에도 가구 배치나 , 디자인 가능하게 … 식당이면 식당에 맞는 가구들」 · 「빵집으로 시작」.
# 섬 건물과 같은 점토 장난감 화풍(make_isle_kit.Kit — 정점 색 하나 · 재질 하나, 모델 하나 = 드로우콜 하나). 외부 에셋 없음.
#   "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --python tools/make_isle_rooms.py -- public/packs/legend/isle
# 좌표: three.js 기준 **칸 단위 그대로**(섬 장면이 배율 1 로 놓는다). 칸 중심이 원점, 문(앞)은 +z, 방 바닥 윗면은 y = FLOOR.
# 방은 칸의 0.8 × 0.8 을 4×4 방 칸(0.2)으로 나눈다(src/village/rooms.js 와 같은 수). 카메라 쪽(앞 +z · 오른쪽 +x) 벽은 무릎 높이로 잘려 있다.
# 가구 모델은 자기 바닥 가운데가 원점, 앞이 +z. 크기는 방 칸 수(1×1 = 0.2 × 0.2) 안에 들어간다.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_isle_kit import Kit, reset   # noqa: E402

FLOOR = 0.05          # 방 바닥 두께(윗면 높이) — rooms.js ROOM_FLOOR 와 같다
HALF = 0.43           # 방 바깥 반폭(벽 두께 포함)
WALL_H = 0.6          # 뒤 · 왼쪽 벽 높이 — 주민 키 0.56 보다 조금 높게
CUT_H = 0.09          # 걷어 낸 앞 · 오른쪽 벽의 남은 턱
WOOD = 0xb57f4c
DARK = 0x6b4426
PLASTER = 0xf5e2c0
BRICK = (0xb85a34, 0xa8553a, 0xc4683e)


def room_bakery():
    k = Kit(301)
    # 바닥: 돌 기초 + 나무 마루(널 여덟 줄, 두 색이 엇갈린다)
    k.box((0, FLOOR / 2 - 0.01, 0), (2 * HALF, FLOOR - 0.01, 2 * HALF), 0x9c978e, bevel=0.012)
    for i in range(8):
        z = -0.4 + 0.05 + i * 0.1
        k.box((0.02, FLOOR - 0.004, z), (0.8, 0.012, 0.096), 0xd2a46a if i % 2 else 0xc39058, bevel=0.003)
    # 뒤 벽(-z) · 왼쪽 벽(-x): 회벽 + 아래 나무 판 + 위 들보
    for side in ('back', 'left'):
        if side == 'back':
            k.box((0, FLOOR + WALL_H / 2, -HALF + 0.02), (2 * HALF, WALL_H, 0.04), PLASTER, bevel=0.008)
            k.box((0, FLOOR + 0.08, -HALF + 0.045), (2 * HALF - 0.04, 0.16, 0.012), WOOD, bevel=0.004)
            k.box((0, FLOOR + WALL_H - 0.02, -HALF + 0.045), (2 * HALF, 0.04, 0.02), DARK)
        else:
            k.box((-HALF + 0.02, FLOOR + WALL_H / 2, 0), (0.04, WALL_H, 2 * HALF), PLASTER, bevel=0.008)
            k.box((-HALF + 0.045, FLOOR + 0.08, 0), (0.012, 0.16, 2 * HALF - 0.04), WOOD, bevel=0.004)
            k.box((-HALF + 0.045, FLOOR + WALL_H - 0.02, 0), (0.02, 0.04, 2 * HALF), DARK)
    k.box((-HALF + 0.02, FLOOR + WALL_H / 2, -HALF + 0.02), (0.06, WALL_H + 0.02, 0.06), DARK, bevel=0.006)   # 모서리 기둥
    # 뒤 벽 창(오른쪽 위): 틀 · 하늘빛 유리 · 십자 살
    k.box((0.22, FLOOR + 0.42, -HALF + 0.045), (0.2, 0.16, 0.014), DARK, bevel=0.004)
    k.box((0.22, FLOOR + 0.42, -HALF + 0.05), (0.17, 0.13, 0.01), 0xbfe8f5)
    k.box((0.22, FLOOR + 0.42, -HALF + 0.056), (0.012, 0.13, 0.006), DARK)
    k.box((0.22, FLOOR + 0.42, -HALF + 0.056), (0.17, 0.012, 0.006), DARK)
    # 왼쪽 벽 메뉴판(칠판)과 분필 줄
    k.box((-HALF + 0.045, FLOOR + 0.4, 0.12), (0.012, 0.13, 0.17), DARK, bevel=0.004)
    k.box((-HALF + 0.05, FLOOR + 0.4, 0.12), (0.008, 0.11, 0.15), 0x2f4a3a)
    for i in range(3):
        k.box((-HALF + 0.055, FLOOR + 0.43 - i * 0.03, 0.11), (0.004, 0.008, 0.09 - i * 0.02), 0xf3efe2)
    # 걷어 낸 앞(+z) · 오른쪽(+x) 벽의 턱 — 잘린 단면이 보이게 윗면을 밝게
    k.box((0, FLOOR + CUT_H / 2, HALF - 0.02), (2 * HALF, CUT_H, 0.04), PLASTER, bevel=0.006)
    k.box((HALF - 0.02, FLOOR + CUT_H / 2, 0), (0.04, CUT_H, 2 * HALF), PLASTER, bevel=0.006)
    k.box((0, FLOOR + CUT_H + 0.004, HALF - 0.02), (2 * HALF, 0.008, 0.044), 0xfff6e4)
    k.box((HALF - 0.02, FLOOR + CUT_H + 0.004, 0), (0.044, 0.008, 2 * HALF), 0xfff6e4)
    k.box((-0.04, FLOOR + 0.004, HALF - 0.03), (0.2, 0.012, 0.06), 0x9c978e)       # 문턱(앞 가운데 — 문 칸)
    k.export('room-bakery')


def furn_oven():
    """빵집 고정 가구: 벽돌 화덕(2×2). 아궁이에 불빛, 뒤로 굴뚝이 벽을 따라 오른다."""
    k = Kit(311)
    k.box((0, 0.06, 0), (0.36, 0.12, 0.34), BRICK[1], bevel=0.02, jitter=0.003)
    for i in range(5):
        k.box((-0.14 + i * 0.07, 0.03 + (i % 2) * 0.05, 0.172), (0.06, 0.035, 0.01), BRICK[2], bevel=0.004)
    k.ico((0, 0.15, -0.01), 0.165, BRICK[0], sub=2, squash=(1, 0.9, 1), jitter=0.005)
    k.box((0, 0.17, 0.15), (0.13, 0.1, 0.04), 0x3a2418, bevel=0.012)
    k.box((0, 0.155, 0.165), (0.09, 0.055, 0.02), 0xff9a3a, bevel=0.008)
    k.ico((-0.02, 0.14, 0.16), 0.018, 0xffd36b, sub=1)
    k.cyl((0.07, 0.42, -0.12), 0.04, 0.4, 0x8f4a30, verts=8)
    k.box((0.07, 0.62, -0.12), (0.1, 0.03, 0.1), 0x7a3c26, bevel=0.006)
    k.box((-0.13, 0.135, 0.15), (0.05, 0.01, 0.05), 0x8a5a30)                       # 빵 삽 받침
    k.box((-0.13, 0.2, 0.15), (0.012, 0.13, 0.012), 0x8a5a30)
    k.export('furn-oven')


def furn_bread_shelf():
    """빵 진열장(2×1): 세 단 선반에 둥근 빵 · 바게트 · 꽈배기."""
    k = Kit(312)
    for x in (-0.17, 0.17):
        k.box((x, 0.2, 0), (0.025, 0.4, 0.13), WOOD, bevel=0.004)
    k.box((0, 0.2, -0.06), (0.36, 0.4, 0.012), 0xc98f58)
    for i, y in enumerate((0.04, 0.17, 0.3)):
        k.box((0, y, 0), (0.36, 0.018, 0.13), WOOD, bevel=0.004)
        for j in range(4):
            x = -0.12 + j * 0.08
            if i == 0:
                k.ico((x, y + 0.035, 0.01), 0.033, 0xd99a45, sub=1, squash=(1.2, 0.8, 1))
            elif i == 1:
                k.cyl((x, y + 0.025, 0.01), 0.018, 0.1, 0xe0a85a, verts=8, rot=(1.5708, 0, 0))
            else:
                k.ico((x, y + 0.03, 0.01), 0.028, 0xc9823c, sub=1, squash=(1.4, 0.7, 1))
    k.box((0, 0.41, 0), (0.39, 0.02, 0.14), DARK, bevel=0.004)
    k.export('furn-bread-shelf')


def furn_dough_table():
    """반죽대(1×1): 밀가루 뿌린 상판 · 반죽 · 밀대."""
    k = Kit(313)
    k.box((0, 0.145, 0), (0.17, 0.025, 0.15), 0xd2a46a, bevel=0.005)
    for x in (-0.07, 0.07):
        for z in (-0.06, 0.06):
            k.box((x, 0.068, z), (0.022, 0.135, 0.022), WOOD, bevel=0.003)
    k.box((0.01, 0.159, 0.0), (0.12, 0.004, 0.1), 0xf6efe2)
    k.ico((0.0, 0.18, 0.0), 0.035, 0xfaf1dc, sub=2, squash=(1.2, 0.7, 1))
    k.cyl((0.04, 0.17, 0.05), 0.012, 0.12, 0xb57f4c, verts=8, rot=(0, 0, 1.5708))
    k.export('furn-dough-table')


def furn_cafe_table():
    """손님 탁자(1×1): 둥근 탁자 · 의자 둘 · 접시 위 빵."""
    k = Kit(314)
    k.cyl((0, 0.125, 0), 0.07, 0.018, 0xc98f58, verts=14)
    k.cyl((0, 0.06, 0), 0.014, 0.12, DARK, verts=8)
    k.cyl((0, 0.008, 0), 0.04, 0.016, DARK, verts=10)
    for x in (-0.07, 0.07):
        k.cyl((x, 0.07, 0.05), 0.03, 0.014, 0xd9483b, verts=10)
        k.cyl((x, 0.033, 0.05), 0.01, 0.066, DARK, verts=6)
    k.cyl((0.01, 0.137, 0), 0.03, 0.006, 0xfaf6ee, verts=12)
    k.ico((0.01, 0.152, 0), 0.02, 0xd99a45, sub=1, squash=(1.3, 0.8, 1))
    k.export('furn-cafe-table')


def furn_flour():
    """밀가루 자루(1×1): 둘은 서고 하나는 눕는다."""
    k = Kit(315)
    for (x, z, s) in ((-0.04, -0.03, 1.0), (0.05, 0.02, 0.85)):
        k.ico((x, 0.07 * s, z), 0.06 * s, 0xeadcc0, sub=2, squash=(1, 1.3, 1), jitter=0.004)
        k.cyl((x, 0.155 * s, z), 0.022 * s, 0.02, 0xc8a06a, verts=8)
        k.box((x, 0.08 * s, z + 0.058 * s), (0.04 * s, 0.03 * s, 0.004), 0xd9483b)
    k.ico((0.0, 0.035, 0.06), 0.045, 0xe2d2b2, sub=2, squash=(1.5, 0.7, 1), jitter=0.004)
    k.export('furn-flour')


# ── 산호 쉼터(집) 방 — R2. 짚 돗자리 바닥 · 갈대 엮은 벽 · 대나무 기둥 · 둥근 창 · 조개 줄 장식.
REED = 0xe8d3a0
BAMBOO = 0x9bb35a


def room_shelter():
    k = Kit(321)
    k.box((0, FLOOR / 2 - 0.01, 0), (2 * HALF, FLOOR - 0.01, 2 * HALF), 0x9c978e, bevel=0.012)
    for i in range(8):                                   # 돗자리: 가로 · 세로 엮음이 엇갈린다
        for j in range(8):
            c = 0xdcc584 if (i + j) % 2 else 0xcfb672
            k.box((-0.35 + i * 0.1, FLOOR - 0.004, -0.35 + j * 0.1), (0.096, 0.01, 0.096), c, bevel=0)
    k.box((0, FLOOR + WALL_H / 2, -HALF + 0.02), (2 * HALF, WALL_H, 0.04), REED, bevel=0.008)
    k.box((-HALF + 0.02, FLOOR + WALL_H / 2, 0), (0.04, WALL_H, 2 * HALF), REED, bevel=0.008)
    for i in range(9):                                   # 갈대 줄
        y = FLOOR + 0.05 + i * 0.065
        k.box((0, y, -HALF + 0.043), (2 * HALF - 0.04, 0.008, 0.006), 0xcdb37c, bevel=0)
        k.box((-HALF + 0.043, y, 0), (0.006, 0.008, 2 * HALF - 0.04), 0xcdb37c, bevel=0)
    for (x, z) in ((-HALF + 0.02, -HALF + 0.02), (0.1, -HALF + 0.03), (-HALF + 0.03, 0.1)):
        k.cyl((x, FLOOR + WALL_H / 2, z), 0.025, WALL_H + 0.02, BAMBOO, verts=8)
        for y in (0.15, 0.35, 0.55):
            k.cyl((x, FLOOR + y, z), 0.029, 0.012, 0x7d9442, verts=8)
    k.cyl((0.26, FLOOR + 0.4, -HALF + 0.04), 0.08, 0.02, 0x8a5a32, verts=16, rot=(1.5708, 0, 0))     # 둥근 창
    k.cyl((0.26, FLOOR + 0.4, -HALF + 0.05), 0.065, 0.012, 0xbfe8f5, verts=16, rot=(1.5708, 0, 0))
    for i in range(5):                                   # 왼쪽 벽 조개 줄
        z = -0.2 + i * 0.1
        k.ico((-HALF + 0.05, FLOOR + 0.48 - abs(i - 2) * 0.02, z), 0.022, (0xffb3a7, 0xfff1d6, 0xffd08a)[i % 3], sub=1, squash=(0.5, 1, 1))
    k.box((-HALF + 0.045, FLOOR + 0.5, 0.0), (0.006, 0.006, 0.42), 0x8a5a32)
    k.box((0, FLOOR + CUT_H / 2, HALF - 0.02), (2 * HALF, CUT_H, 0.04), REED, bevel=0.006)
    k.box((HALF - 0.02, FLOOR + CUT_H / 2, 0), (0.04, CUT_H, 2 * HALF), REED, bevel=0.006)
    k.box((0, FLOOR + CUT_H + 0.004, HALF - 0.02), (2 * HALF, 0.008, 0.044), 0xfff3d4)
    k.box((HALF - 0.02, FLOOR + CUT_H + 0.004, 0), (0.044, 0.008, 2 * HALF), 0xfff3d4)
    k.box((-0.04, FLOOR + 0.004, HALF - 0.03), (0.2, 0.012, 0.06), 0x9c978e)
    k.export('room-shelter')


def furn_straw_bed():
    """쉼터 고정 가구: 짚 침대(2×1, 머리는 뒤 벽). 나무 틀 · 짚 요 · 청록 이불 · 베개."""
    k = Kit(331)
    k.box((0, 0.05, 0), (0.38, 0.06, 0.18), WOOD, bevel=0.01)
    k.box((0, 0.1, -0.075), (0.38, 0.16, 0.025), DARK, bevel=0.008)          # 머리판(뒤)
    k.box((0, 0.095, 0.005), (0.35, 0.035, 0.15), 0xe8c86a, bevel=0.012, jitter=0.003)
    k.box((0.04, 0.118, 0.02), (0.27, 0.02, 0.12), 0x5fb3b0, bevel=0.01)
    k.box((-0.14, 0.12, 0.0), (0.06, 0.03, 0.11), 0xfaf6ee, bevel=0.012)
    k.export('furn-straw-bed')


def furn_shell_lamp():
    """조개 등(1×1): 받침 · 대 · 분홍 가리비 갓 · 노란 불빛."""
    k = Kit(332)
    k.cyl((0, 0.012, 0), 0.045, 0.024, DARK, verts=12)
    k.cyl((0, 0.12, 0), 0.01, 0.2, 0x8a5a32, verts=8)
    k.ico((0, 0.26, 0), 0.07, 0xffb3a7, sub=1, squash=(1, 0.55, 1))
    for i in range(5):
        k.box((-0.05 + i * 0.025, 0.27, 0.0), (0.008, 0.035, 0.12), 0xf59a8c)
    k.ico((0, 0.225, 0), 0.03, 0xffe38a, sub=1)
    k.export('furn-shell-lamp')


def furn_low_table():
    """낮은 탁자(1×1): 둥근 상판 · 짧은 다리 셋 · 찻잔 둘."""
    k = Kit(333)
    k.cyl((0, 0.07, 0), 0.075, 0.016, 0xc98f58, verts=16)
    for i in range(3):
        import math
        a = i / 3 * math.pi * 2
        k.cyl((math.cos(a) * 0.05, 0.032, math.sin(a) * 0.05), 0.01, 0.064, DARK, verts=6)
    k.cyl((-0.025, 0.09, 0.01), 0.016, 0.025, 0xfaf6ee, verts=10)
    k.cyl((0.03, 0.09, -0.02), 0.016, 0.025, 0x9ed6cf, verts=10)
    k.export('furn-low-table')


def furn_cushion():
    """방석(1×1): 산호빛 둥근 방석 · 가운데 단추."""
    k = Kit(334)
    k.ico((0, 0.025, 0), 0.075, 0xff8f7a, sub=2, squash=(1, 0.35, 1), jitter=0.002)
    k.ico((0, 0.05, 0), 0.012, 0xfff1d6, sub=1)
    k.export('furn-cushion')


def furn_coral_pot():
    """산호 화분(1×1): 토분 · 분홍 · 주황 산호 가지."""
    k = Kit(335)
    k.cyl((0, 0.045, 0), 0.06, 0.09, 0xc8683e, verts=12, r2=0.045)
    k.cyl((0, 0.092, 0), 0.064, 0.012, 0xb35a33, verts=12)
    for (x, z, h, a, c) in ((0, 0, 0.16, 0, 0xff7a9c), (0.03, 0.01, 0.12, 0.4, 0xffa04a), (-0.03, -0.01, 0.11, -0.45, 0xff7a9c), (0.0, 0.03, 0.1, 0.3, 0xffc36b)):
        k.cyl((x + a * 0.05, 0.1 + h / 2, z), 0.012, h, c, verts=6, rot=(0, 0, a))
        k.ico((x + a * 0.11, 0.1 + h, z), 0.018, c, sub=1)
    k.export('furn-coral-pot')


# ── R3: 장터 · 물레방아 · 발전소 · 온천 — 같은 방 틀(shell)에 바닥 · 벽 · 장식만 바꾼다.
import math


def shell(k, floor, wall, trim, plank=True):
    """방 틀: 돌 기초 · 바닥(널 여덟 줄 또는 판석 4×4) · 뒤 · 왼쪽 벽(아래 띠 · 위 들보) · 잘린 앞 · 오른쪽 턱 · 문턱."""
    k.box((0, FLOOR / 2 - 0.01, 0), (2 * HALF, FLOOR - 0.01, 2 * HALF), 0x9c978e, bevel=0.012)
    if plank:
        for i in range(8):
            k.box((0.02, FLOOR - 0.004, -0.35 + i * 0.1), (0.8, 0.012, 0.096), floor[i % 2], bevel=0.003)
    else:
        for i in range(4):
            for j in range(4):
                k.box((-0.3 + i * 0.2, FLOOR - 0.004, -0.3 + j * 0.2), (0.19, 0.012, 0.19), floor[(i + j) % 2], bevel=0.004)
    k.box((0, FLOOR + WALL_H / 2, -HALF + 0.02), (2 * HALF, WALL_H, 0.04), wall, bevel=0.008)
    k.box((-HALF + 0.02, FLOOR + WALL_H / 2, 0), (0.04, WALL_H, 2 * HALF), wall, bevel=0.008)
    k.box((0, FLOOR + 0.08, -HALF + 0.045), (2 * HALF - 0.04, 0.16, 0.012), trim, bevel=0.004)
    k.box((-HALF + 0.045, FLOOR + 0.08, 0), (0.012, 0.16, 2 * HALF - 0.04), trim, bevel=0.004)
    k.box((0, FLOOR + WALL_H - 0.02, -HALF + 0.045), (2 * HALF, 0.04, 0.02), DARK)
    k.box((-HALF + 0.045, FLOOR + WALL_H - 0.02, 0), (0.02, 0.04, 2 * HALF), DARK)
    k.box((-HALF + 0.02, FLOOR + WALL_H / 2, -HALF + 0.02), (0.06, WALL_H + 0.02, 0.06), DARK, bevel=0.006)
    k.box((0, FLOOR + CUT_H / 2, HALF - 0.02), (2 * HALF, CUT_H, 0.04), wall, bevel=0.006)
    k.box((HALF - 0.02, FLOOR + CUT_H / 2, 0), (0.04, CUT_H, 2 * HALF), wall, bevel=0.006)
    k.box((0, FLOOR + CUT_H + 0.004, HALF - 0.02), (2 * HALF, 0.008, 0.044), 0xfff6e4)
    k.box((HALF - 0.02, FLOOR + CUT_H + 0.004, 0), (0.044, 0.008, 2 * HALF), 0xfff6e4)
    k.box((-0.04, FLOOR + 0.004, HALF - 0.03), (0.2, 0.012, 0.06), 0x9c978e)


def back_window(k, x=0.22, y=0.42):
    k.box((x, FLOOR + y, -HALF + 0.045), (0.2, 0.16, 0.014), DARK, bevel=0.004)
    k.box((x, FLOOR + y, -HALF + 0.05), (0.17, 0.13, 0.01), 0xbfe8f5)
    k.box((x, FLOOR + y, -HALF + 0.056), (0.012, 0.13, 0.006), DARK)
    k.box((x, FLOOR + y, -HALF + 0.056), (0.17, 0.012, 0.006), DARK)


def room_market():
    k = Kit(341)
    shell(k, (0xd2a46a, 0xc39058), 0xf3e3c3, 0x5fa86b)
    back_window(k)
    for i in range(6):                                  # 왼쪽 벽 위 줄무늬 차양 조각(장터 노점 색)
        k.box((-HALF + 0.06, FLOOR + 0.52, -0.25 + i * 0.1), (0.03, 0.05, 0.1), (0xd8463b, 0xf6efe2)[i % 2], bevel=0.004)
    k.export('room-market')


def room_mill():
    k = Kit(342)
    shell(k, (0xb98a55, 0xa8784a), 0xc9935a, 0x8a5a32)
    for i in range(8):                                  # 판자 벽 줄
        y = FLOOR + 0.2 + i * 0.05
        k.box((0, y, -HALF + 0.043), (2 * HALF - 0.04, 0.006, 0.006), 0xa8743f, bevel=0)
        k.box((-HALF + 0.043, y, 0), (0.006, 0.006, 2 * HALF - 0.04), 0xa8743f, bevel=0)
    k.cyl((0.22, FLOOR + 0.4, -HALF + 0.04), 0.07, 0.02, DARK, verts=14, rot=(1.5708, 0, 0))
    k.cyl((0.22, FLOOR + 0.4, -HALF + 0.05), 0.056, 0.012, 0xbfe8f5, verts=14, rot=(1.5708, 0, 0))
    k.export('room-mill')


def room_power():
    k = Kit(343)
    shell(k, (0x8f8a80, 0x9c978e), 0x6f8fa6, 0x4a5d6e, plank=False)
    back_window(k)
    for i in range(4):                                  # 벽의 빛나는 관
        k.cyl((-HALF + 0.06, FLOOR + 0.2 + i * 0.1, 0.1), 0.012, 0.5, 0x7ff0ff, verts=8, rot=(1.5708, 0, 0))
    k.export('room-power')


def room_spring():
    k = Kit(344)
    shell(k, (0xc7c2b6, 0xb3ada0), 0xe9e1d0, 0x7aa6a0, plank=False)
    back_window(k, x=0.24)
    for i in range(5):                                  # 왼쪽 벽 나무 살
        k.box((-HALF + 0.05, FLOOR + 0.35, -0.3 + i * 0.15), (0.012, 0.36, 0.03), 0xb57f4c, bevel=0.003)
    k.export('room-spring')


# 장터 가구
def furn_counter():
    """장터 고정 가구: 계산대(2×1). 나무 몸통 · 초록 판 · 주판 · 동전 그릇."""
    k = Kit(351)
    k.box((0, 0.08, 0), (0.36, 0.16, 0.14), WOOD, bevel=0.01)
    k.box((0, 0.17, 0), (0.39, 0.02, 0.17), 0x5fa86b, bevel=0.006)
    k.box((-0.1, 0.2, 0), (0.1, 0.04, 0.05), DARK, bevel=0.004)
    for i in range(4):
        k.ico((-0.13 + i * 0.02, 0.205, 0.0), 0.009, 0xd9483b, sub=1)
    k.cyl((0.1, 0.19, 0.01), 0.035, 0.02, 0xc98f58, verts=12)
    for i in range(3):
        k.cyl((0.1 + (i - 1) * 0.015, 0.205, 0.01), 0.012, 0.005, 0xf2c84a, verts=10)
    k.export('furn-counter')


def furn_fruit_crate():
    k = Kit(352)
    k.box((0, 0.045, 0), (0.17, 0.09, 0.13), WOOD, bevel=0.008)
    for i, c in enumerate((0xd9483b, 0xf2a03a, 0xd9483b, 0x8cc63f, 0xf2a03a, 0xd9483b)):
        k.ico((-0.05 + (i % 3) * 0.05, 0.1, -0.03 + (i // 3) * 0.05), 0.026, c, sub=1)
    k.export('furn-fruit-crate')


def furn_scale():
    k = Kit(353)
    k.box((0, 0.015, 0), (0.1, 0.03, 0.08), DARK, bevel=0.006)
    k.cyl((0, 0.09, 0), 0.008, 0.13, 0xc9944a, verts=8)
    k.box((0, 0.155, 0), (0.16, 0.008, 0.01), 0xc9944a)
    for x in (-0.07, 0.07):
        k.cyl((x, 0.11, 0), 0.035, 0.01, 0xc9944a, verts=12)
    k.ico((0.07, 0.125, 0), 0.02, 0x8cc63f, sub=1)
    k.export('furn-scale')


def furn_display_rack():
    """진열 선반(2×1, 벽): 세 단에 병 · 바구니 · 천."""
    k = Kit(354)
    for x in (-0.17, 0.17):
        k.box((x, 0.2, 0), (0.025, 0.4, 0.12), WOOD, bevel=0.004)
    for i, y in enumerate((0.05, 0.18, 0.31)):
        k.box((0, y, 0), (0.36, 0.018, 0.12), WOOD, bevel=0.004)
        for j in range(4):
            x = -0.12 + j * 0.08
            if i == 0:
                k.cyl((x, y + 0.04, 0), 0.025, 0.06, 0xc8a06a, verts=10)
            elif i == 1:
                k.cyl((x, y + 0.04, 0), 0.016, 0.07, (0x7fc4d9, 0xf2c84a, 0xd9483b, 0x8cc63f)[j], verts=8)
            else:
                k.box((x, y + 0.025, 0), (0.06, 0.04, 0.08), (0xd8463b, 0xf6efe2)[j % 2], bevel=0.006)
    k.export('furn-display-rack')


def furn_basket_pile():
    k = Kit(355)
    for (x, z, y) in ((-0.04, 0.0, 0.03), (0.04, 0.02, 0.03), (0.0, 0.0, 0.085)):
        k.cyl((x, y, z), 0.05, 0.05, 0xc8a06a, verts=12, r2=0.04)
        k.cyl((x, y + 0.03, z), 0.052, 0.008, 0xa8743f, verts=12)
    k.export('furn-basket-pile')


# 물레방아 가구
def furn_millstone():
    """물레방아 고정 가구: 맷돌(2×2). 돌 두 장 · 나무 축 · 곡물 깔때기."""
    k = Kit(361)
    k.cyl((0, 0.04, 0), 0.16, 0.08, 0x9c978e, verts=20, bevel=0.01)
    k.cyl((0, 0.11, 0), 0.14, 0.06, 0x8f8a80, verts=20, bevel=0.01)
    k.cyl((0, 0.25, 0), 0.02, 0.36, DARK, verts=8)
    k.cyl((0, 0.36, 0), 0.07, 0.1, WOOD, verts=10, r2=0.02)
    k.box((0.1, 0.15, 0.0), (0.12, 0.015, 0.02), DARK)
    for i in range(6):
        a = i / 6 * math.pi * 2
        k.ico((math.cos(a) * 0.17, 0.085, math.sin(a) * 0.17), 0.015, 0xf3e2b0, sub=1)
    k.export('furn-millstone')


def furn_grain_sacks():
    k = Kit(362)
    for (x, z, s) in ((-0.035, -0.02, 1.0), (0.045, 0.02, 0.9)):
        k.ico((x, 0.07 * s, z), 0.058 * s, 0xcfae78, sub=2, squash=(1, 1.3, 1), jitter=0.004)
        k.cyl((x, 0.15 * s, z), 0.02 * s, 0.02, 0x8a5a32, verts=8)
    k.export('furn-grain-sacks')


def furn_tool_rack():
    """공구 걸이(2×1, 벽): 판 · 갈퀴 · 삽 · 낫."""
    k = Kit(363)
    k.box((0, 0.3, -0.04), (0.36, 0.2, 0.02), WOOD, bevel=0.004)
    for i, (x, c) in enumerate(((-0.12, 0x9c978e), (0.0, 0x8f8a80), (0.12, 0xc9944a))):
        k.box((x, 0.2, -0.02), (0.012, 0.32, 0.012), DARK)
        k.box((x, 0.06, -0.02), (0.06, 0.06 if i == 1 else 0.02, 0.01), c, bevel=0.003)
    k.box((0, 0.01, 0), (0.3, 0.02, 0.06), DARK)
    k.export('furn-tool-rack')


def furn_barrel():
    k = Kit(364)
    k.cyl((0, 0.07, 0), 0.055, 0.14, 0xa8743f, verts=12, r2=0.055)
    k.ico((0, 0.07, 0), 0.062, 0xa8743f, sub=1, squash=(1, 1.1, 1))
    for y in (0.03, 0.11):
        k.cyl((0, y, 0), 0.064, 0.012, 0x5b4a33, verts=12)
    k.cyl((0, 0.142, 0), 0.05, 0.006, 0xc98f58, verts=12)
    k.export('furn-barrel')


# 발전소 가구
def furn_orb_stand():
    """발전소 고정 가구: 빛나는 플랑크톤 구슬 받침(2×2)."""
    k = Kit(371)
    k.cyl((0, 0.06, 0), 0.15, 0.12, 0x6f8fa6, verts=8, bevel=0.01)
    k.cyl((0, 0.14, 0), 0.1, 0.05, 0xc9944a, verts=12)
    k.ico((0, 0.26, 0), 0.11, 0x7ff0ff, sub=2)
    for i in range(4):
        a = i / 4 * math.pi * 2 + 0.4
        k.cyl((math.cos(a) * 0.12, 0.22, math.sin(a) * 0.12), 0.01, 0.2, 0xc9944a, verts=6, rot=(math.sin(a) * 0.4, 0, -math.cos(a) * 0.4))
    k.export('furn-orb-stand')


def furn_jar_shelf():
    k = Kit(372)
    for x in (-0.17, 0.17):
        k.box((x, 0.18, 0), (0.025, 0.36, 0.1), 0x4a5d6e, bevel=0.004)
    for i, y in enumerate((0.06, 0.2, 0.32)):
        k.box((0, y, 0), (0.36, 0.016, 0.1), 0x6f8fa6, bevel=0.004)
        for j in range(4):
            k.cyl((-0.12 + j * 0.08, y + 0.035, 0), 0.022, 0.055, (0x7ff0ff, 0xc89bff, 0x7fffb0, 0xffe38a)[(i + j) % 4], verts=10)
    k.export('furn-jar-shelf')


def furn_gauge_panel():
    k = Kit(373)
    k.box((0, 0.17, 0), (0.15, 0.24, 0.07), 0x4a5d6e, bevel=0.01)
    for (x, y) in ((-0.035, 0.22), (0.035, 0.22)):
        k.cyl((x, y, 0.037), 0.026, 0.008, 0xfaf6ee, verts=14, rot=(1.5708, 0, 0))
        k.box((x + 0.008, y + 0.008, 0.043), (0.004, 0.02, 0.003), 0xd9483b)
    for i in range(3):
        k.box((-0.04 + i * 0.04, 0.12, 0.037), (0.02, 0.02, 0.01), (0x7fffb0, 0xffe38a, 0xd9483b)[i], bevel=0.004)
    k.export('furn-gauge-panel')


def furn_work_stool():
    k = Kit(374)
    k.cyl((0, 0.1, 0), 0.045, 0.02, 0xc98f58, verts=12)
    for i in range(3):
        a = i / 3 * math.pi * 2
        k.cyl((math.cos(a) * 0.03, 0.05, math.sin(a) * 0.03), 0.008, 0.1, DARK, verts=6)
    k.export('furn-work-stool')


def furn_cable_reel():
    k = Kit(375)
    for x in (-0.05, 0.05):
        k.cyl((x, 0.07, 0), 0.07, 0.012, WOOD, verts=14, rot=(0, 0, 1.5708))
    k.cyl((0, 0.07, 0), 0.045, 0.09, 0x2f4a3a, verts=12, rot=(0, 0, 1.5708))
    k.export('furn-cable-reel')


# 온천 가구
def furn_bath():
    """온천 고정 가구: 둥근 돌 탕(2×2) · 김."""
    k = Kit(381)
    for i in range(12):
        a = i / 12 * math.pi * 2
        k.ico((math.cos(a) * 0.15, 0.04, math.sin(a) * 0.15), 0.045, (0x9c978e, 0x8f8a80)[i % 2], sub=1, jitter=0.004)
    k.cyl((0, 0.03, 0), 0.14, 0.04, 0x8f8a80, verts=16)
    k.cyl((0, 0.055, 0), 0.13, 0.01, 0x7fd6e0, verts=16)
    for (x, z, y) in ((-0.03, 0.0, 0.12), (0.04, -0.02, 0.15), (0.0, 0.03, 0.19)):
        k.ico((x, y, z), 0.03, 0xffffff, sub=1, squash=(1, 0.7, 1))
    k.export('furn-bath')


def furn_towel_shelf():
    k = Kit(382)
    for x in (-0.17, 0.17):
        k.box((x, 0.17, 0), (0.025, 0.34, 0.1), WOOD, bevel=0.004)
    for i, y in enumerate((0.05, 0.18, 0.3)):
        k.box((0, y, 0), (0.36, 0.016, 0.1), WOOD, bevel=0.004)
        for j in range(3):
            k.box((-0.1 + j * 0.1, y + 0.03, 0), (0.08, 0.04, 0.07), (0xfaf6ee, 0x9ed6cf, 0xffb3a7)[(i + j) % 3], bevel=0.012)
    k.export('furn-towel-shelf')


def furn_bath_stool():
    k = Kit(383)
    k.box((0, 0.06, 0), (0.1, 0.02, 0.08), 0xd2a46a, bevel=0.006)
    for x in (-0.04, 0.04):
        k.box((x, 0.025, 0), (0.015, 0.05, 0.07), 0xb57f4c, bevel=0.003)
    k.export('furn-bath-stool')


def furn_bucket():
    k = Kit(384)
    k.cyl((0, 0.04, 0), 0.045, 0.08, 0xd2a46a, verts=12, r2=0.055)
    for y in (0.015, 0.065):
        k.cyl((0, y, 0), 0.056, 0.008, DARK, verts=12)
    k.cyl((0, 0.075, 0), 0.044, 0.004, 0x7fd6e0, verts=12)
    k.cyl((0.0, 0.11, 0), 0.004, 0.11, DARK, verts=6, rot=(0, 0, 1.5708))
    k.export('furn-bucket')


def furn_paper_lantern():
    k = Kit(385)
    k.cyl((0, 0.01, 0), 0.04, 0.02, DARK, verts=10)
    k.cyl((0, 0.08, 0), 0.008, 0.12, DARK, verts=6)
    k.ico((0, 0.18, 0), 0.05, 0xffe9b0, sub=2, squash=(1, 1.3, 1))
    for y in (0.13, 0.23):
        k.cyl((0, y, 0), 0.03, 0.01, 0xd9483b, verts=10)
    k.export('furn-paper-lantern')


if __name__ == '__main__':
    only = os.environ.get('ROOMS_ONLY', '').split(',') if os.environ.get('ROOMS_ONLY') else None
    for make in (room_bakery, furn_oven, furn_bread_shelf, furn_dough_table, furn_cafe_table, furn_flour,
                 room_shelter, furn_straw_bed, furn_shell_lamp, furn_low_table, furn_cushion, furn_coral_pot,
                 room_market, furn_counter, furn_fruit_crate, furn_scale, furn_display_rack, furn_basket_pile,
                 room_mill, furn_millstone, furn_grain_sacks, furn_tool_rack, furn_barrel,
                 room_power, furn_orb_stand, furn_jar_shelf, furn_gauge_panel, furn_work_stool, furn_cable_reel,
                 room_spring, furn_bath, furn_towel_shelf, furn_bath_stool, furn_bucket, furn_paper_lantern):
        if only and make.__name__ not in only:
            continue
        reset()
        make()
    print('ROOMS DONE')
