# 섬 꾸미기 한 귀퉁이 시험 키트(2026-12-03, docs/plans/2026-12-03-island-decor-quality-plan.md C1 · C2 · C3 · C5 의 첫 시험).
# 목표 그림: docs/concepts/2026-12-03-worker-island/1-island-at-work.jpg — 두툼한 흙 단면 · 나무 뼈대 오두막 · 둥근 덤불 · 당근 밭 · 낮은 울타리.
# Blender 헤드리스로 기본 도형을 깎고 휘어 「점토 장난감」 느낌을 낸다. 텍스처 없이 정점 색 하나 · 재질 하나(모델 하나 = 드로우콜 하나).
#   "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --python tools/make_isle_kit.py -- public/packs/legend/isle
# 좌표(three.js 기준): 칸 하나 = 1.0 × 1.0, 칸 윗면이 y=0. 흙 단면은 x 가 칸 폭, +z 가 섬 바깥, 아래로 y=-1.05 까지.
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix

OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv and len(sys.argv) > sys.argv.index('--') + 1 else os.path.abspath('public/packs/legend/isle')
os.makedirs(OUT, exist_ok=True)


def hexrgb(h, k=1.0):
    """화면 색(sRGB hex) → Blender 색 속성이 받는 선형 값. 그냥 /255 로 넣으면 내보낸 색이 바랜다(12-03 첫 시험)."""
    lin = lambda c: (c / 255) ** 2.2
    return (lin((h >> 16) & 255) * k, lin((h >> 8) & 255) * k, lin(h & 255) * k, 1.0)


def t2b(x, y, z):
    """three.js (x, y, z) → Blender (x, -z, y)."""
    return Vector((x, -z, y))


class Kit:
    def __init__(self, seed):
        self.parts = []
        self.rnd = random.Random(seed)

    def _finish(self, o, color, bevel=0.0, seg=2, jitter=0.0, shade=True, smooth=False):
        bpy.context.view_layer.objects.active = o
        if bevel > 0:
            m = o.modifiers.new('bv', 'BEVEL')
            m.width = bevel
            m.segments = seg
            m.limit_method = 'ANGLE'
            bpy.ops.object.modifier_apply(modifier='bv')
        if jitter > 0:
            for v in o.data.vertices:
                v.co += Vector((self.rnd.uniform(-1, 1), self.rnd.uniform(-1, 1), self.rnd.uniform(-1, 1))) * jitter
        me = o.data
        attr = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
        # 위쪽 면은 조금 밝게, 아래쪽 면은 조금 어둡게 — 점토 인형의 부드러운 명암을 색에 미리 넣는다
        for poly in me.polygons:
            k = 1.0
            if shade:
                k = 0.86 + 0.14 * max(0.0, poly.normal.z) + 0.04 * self.rnd.random()
            c = hexrgb(color, k) if isinstance(color, int) else color
            for li in poly.loop_indices:
                attr.data[li].color = c
        for p in me.polygons:
            p.use_smooth = smooth
        self.parts.append(o)
        return o

    def box(self, c, s, color, bevel=0.02, rot=(0, 0, 0), jitter=0.0, seg=2):
        bpy.ops.mesh.primitive_cube_add(size=1, location=t2b(*c))
        o = bpy.context.active_object
        o.scale = (s[0], s[2], s[1])
        o.rotation_euler = (rot[0], -rot[2], rot[1])
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        return self._finish(o, color, bevel, seg, jitter)

    def ico(self, c, r, color, sub=1, squash=(1, 1, 1), jitter=0.0, smooth=False):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=t2b(*c))
        o = bpy.context.active_object
        o.scale = (squash[0], squash[2], squash[1])
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        return self._finish(o, color, 0, 1, jitter, smooth=smooth)

    def poly(self, verts, faces, color):
        """three.js 좌표 꼭짓점 · 면으로 바로 만든다(박공 삼각 벽 같은 것)."""
        me = bpy.data.meshes.new('poly')
        me.from_pydata([t2b(*v) for v in verts], [], faces)
        me.update()
        o = bpy.data.objects.new('poly', me)
        bpy.context.collection.objects.link(o)
        bpy.context.view_layer.objects.active = o
        return self._finish(o, color, 0.0)

    def cyl(self, c, r, h, color, verts=8, rot=(0, 0, 0), r2=None, bevel=0.0):
        if r2 is None:
            bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=t2b(*c))
        else:
            bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=t2b(*c))
        o = bpy.context.active_object
        o.rotation_euler = (rot[0], -rot[2], rot[1])
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
        return self._finish(o, color, bevel, 1)

    def export(self, name):
        bpy.ops.object.select_all(action='DESELECT')
        for o in self.parts:
            o.select_set(True)
        bpy.context.view_layer.objects.active = self.parts[0]
        bpy.ops.object.join()
        o = bpy.context.active_object
        o.name = name
        mat = bpy.data.materials.new(name + '-clay')
        mat.use_nodes = True
        nt = mat.node_tree
        bsdf = nt.nodes['Principled BSDF']
        ca = nt.nodes.new('ShaderNodeVertexColor')
        ca.layer_name = 'Col'
        nt.links.new(ca.outputs['Color'], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = 0.88
        o.data.materials.clear()
        o.data.materials.append(mat)
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        path = os.path.join(OUT, name + '.glb')
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_yup=True, export_vertex_color='MATERIAL', export_materials='EXPORT')
        print('KIT', name, 'tris', tris, 'bytes', os.path.getsize(path))
        for p in list(bpy.data.objects):
            bpy.data.objects.remove(p, do_unlink=True)
        self.parts = []


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ── 흙 단면 한 칸(섬 가장자리에 칸마다 하나). 잔디 턱이 바깥으로 살짝 흘러내리고, 흙 세 겹 · 뿌리 · 아래 돌 받침.
def rim():
    k = Kit(11)
    k.box((0, -0.04, 0.035), (1.0, 0.13, 0.09), 0x7fb84a, bevel=0.035, seg=3)              # 잔디 턱
    for i in range(5):                                                                     # 흘러내리는 잔디 혹
        x = -0.4 + i * 0.2 + k.rnd.uniform(-0.04, 0.04)
        k.ico((x, -0.1, 0.075 + k.rnd.uniform(0, 0.02)), 0.07, 0x76ad44, sub=1, squash=(1.3, 0.8, 0.7), jitter=0.006)
    # 12-03 둘레 전체로 넓힐 때: 흙 세 겹을 -0.64 까지 줄이고 그 아래를 단면 높이의 ⅓ 쯤 되는 큰 돌 블록으로(목표 그림 1번)
    bands = [(-0.14, -0.32, 0xa0703f, 0.06), (-0.32, -0.49, 0x7a4c2d, 0.05), (-0.49, -0.64, 0x94643c, 0.055)]
    for top, bot, col, out in bands:                                                     # 흙 세 겹 — 띠마다 조금씩 튀어나온 정도가 다르다
        h = top - bot
        k.box((0, (top + bot) / 2, out / 2), (0.99, h, out + 0.02), col, bevel=0.025, seg=2, jitter=0.008)
        for j in range(3):                                                                 # 흙덩이 혹
            x = k.rnd.uniform(-0.38, 0.38)
            k.ico((x, (top + bot) / 2 + k.rnd.uniform(-0.05, 0.05), out + 0.01), k.rnd.uniform(0.035, 0.055), col, sub=1, squash=(1.4, 0.8, 0.6), jitter=0.004)
    for j in range(2):                                                                     # 뿌리
        x = k.rnd.uniform(-0.35, 0.35)
        k.cyl((x, -0.3, 0.075), 0.012, 0.22, 0x5a3a22, verts=5, rot=(0, 0, k.rnd.uniform(-0.5, 0.5)))
    x = -0.5
    while x < 0.46:                                                                        # 돌 받침: 큰 블록 한 줄, 흙보다 조금 더 튀어나온다
        w = min(k.rnd.uniform(0.3, 0.4), 0.5 - x)
        if w < 0.12:
            break
        h = k.rnd.uniform(0.34, 0.4)
        k.box((x + w / 2, -0.65 - h / 2, 0.06), (w - 0.035, h, 0.17), 0xa39e94 if k.rnd.random() < 0.55 else 0x8f8a80, bevel=0.06, seg=2, jitter=0.012)
        x += w
    k.export('rim')


# ── 나무 뼈대 오두막: 돌 기초 · 흰 회벽 + 짙은 나무 기둥 · 테라코타 기와 지붕(줄마다 겹친 판) · 굴뚝 · 문 · 창 · 줄무늬 차양 · 통.
def cottage():
    k = Kit(23)
    W, D, H = 0.62, 0.5, 0.36
    base = 0.08
    for i in range(7):                                                                     # 돌 기초
        a = i / 7
        k.box((-W / 2 + 0.05 + a * (W - 0.02), base / 2, D / 2 + 0.01), (0.09, base, 0.06), 0x9c978e, bevel=0.02, jitter=0.006)
    k.box((0, base / 2, 0), (W + 0.04, base, D + 0.04), 0x8f8a80, bevel=0.025)
    k.box((0, base + H / 2, 0), (W, H, D), 0xf1e6cf, bevel=0.012)                          # 회벽
    beam = 0x6b4426
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box((sx * W / 2, base + H / 2, sz * D / 2), (0.05, H + 0.02, 0.05), beam, bevel=0.01)
    for y in (base + 0.02, base + H - 0.01):
        k.box((0, y, D / 2 + 0.005), (W + 0.03, 0.04, 0.035), beam, bevel=0.01)
        k.box((W / 2 + 0.005, y, 0), (0.035, 0.04, D + 0.03), beam, bevel=0.01)
    k.box((-0.13, base + H / 2, D / 2 + 0.01), (0.03, H * 1.05, 0.02), beam, rot=(0, 0, 0.55))    # 엇대
    k.box((W / 2 + 0.01, base + H / 2, -0.1), (0.02, H * 1.05, 0.03), beam, rot=(0.55, 0, 0))
    k.box((0.12, base + 0.13, D / 2 + 0.02), (0.13, 0.24, 0.025), 0x7a4b28, bevel=0.012)   # 문
    k.ico((0.165, base + 0.13, D / 2 + 0.04), 0.012, 0xe0b040, sub=1)
    for (x, z, sx, sz) in ((-0.15, D / 2 + 0.015, 0.11, 0.02), (W / 2 + 0.015, 0.06, 0.02, 0.11)):   # 창(짙은 유리 + 나무 틀 + 십자)
        k.box((x, base + 0.22, z), (sx + 0.03, 0.13, sz + 0.01), beam, bevel=0.008)
        k.box((x, base + 0.22, z + (0.006 if sz < 0.05 else 0)), (max(sx, 0.02), 0.1, max(sz, 0.02)), 0x3d5f7a, bevel=0.004)
    # 지붕: 박공. 비탈마다 바탕 판 하나 + 그 위에 기와 줄 다섯(줄마다 조금 튀어나와 계단 그림자). 처마가 벽 밖으로 나온다
    eave_y = base + H - 0.03
    ridge = base + H + 0.24
    run = D / 2 + 0.11
    a = math.atan2(ridge - eave_y, run)
    slope = math.hypot(ridge - eave_y, run)
    half = W / 2 + 0.09
    for side in (-1, 1):
        mid = (ridge + eave_y) / 2
        k.box((0, mid, side * run / 2), (half * 2, 0.04, slope), 0xa94b25, bevel=0.01, rot=(side * a, 0, 0))
        for row in range(5):
            t = (row + 0.6) / 5.4
            y = ridge - t * (ridge - eave_y) + 0.03 * math.cos(a)
            z = side * (t * run + 0.03 * math.sin(a))
            col = 0xcf6a35 if row % 2 == 0 else 0xbd5b2d
            n = 7                                                                          # 줄 하나를 기와 일곱 장으로 — 긴 널빤지로 읽히지 않게
            off = (row % 2) * 0.5
            for j in range(n):
                x = -half + (j + 0.5 + off * (1 if j < n - 1 else 0)) * (half * 2 / n)
                if x > half - 0.02:
                    continue
                c = col if (j + row) % 3 else (0xd77a42 if row % 2 == 0 else 0xc56634)
                k.box((x, y, z), (half * 2 / n - 0.012, 0.032, slope / 5.2), c, bevel=0.012, seg=1, rot=(side * a, 0, 0), jitter=0.002)
    for side in (-1, 1):                                                                    # 박공 벽(삼각 기둥)
        x0, x1 = side * (W / 2 - 0.02), side * (W / 2 + 0.015)
        tri = [(-D / 2, base + H), (D / 2, base + H), (0, ridge - 0.02)]
        vs = [(x0, y, z) for z, y in tri] + [(x1, y, z) for z, y in tri]
        k.poly(vs, [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], 0xece0c6)
    k.box((0, ridge + 0.015, 0), (half * 2 + 0.02, 0.05, 0.06), 0x8e3f22, bevel=0.015)     # 용마루
    k.box((-0.16, ridge + 0.02, -0.08), (0.1, 0.26, 0.1), 0x9a948a, bevel=0.015, jitter=0.004)   # 굴뚝
    k.box((-0.16, ridge + 0.16, -0.08), (0.13, 0.03, 0.13), 0x7d776e, bevel=0.01)
    for i in range(5):                                                                     # 줄무늬 차양(문 위)
        k.box((0.04 + i * 0.035, base + 0.29, D / 2 + 0.07), (0.035, 0.012, 0.13), 0xd8463b if i % 2 == 0 else 0xf6efe2, rot=(0.45, 0, 0), bevel=0.004)
    k.cyl((-0.26, base + 0.07, D / 2 + 0.1), 0.055, 0.14, 0x8a5a30, verts=10, bevel=0.01)   # 통
    for y in (base + 0.03, base + 0.11):
        k.cyl((-0.26, y, D / 2 + 0.1), 0.058, 0.015, 0x4d4a46, verts=10)
    k.export('cottage')


# ── 둥근 덤불: 혹 여섯 덩이, 아래는 짙고 위는 밝은 초록.
def bush():
    k = Kit(37)
    blobs = [(0, 0.16, 0, 0.17), (0.13, 0.12, 0.05, 0.13), (-0.12, 0.11, 0.06, 0.12), (0.04, 0.1, -0.12, 0.12), (-0.06, 0.24, -0.02, 0.11), (0.08, 0.22, 0.08, 0.1)]
    for i, (x, y, z, r) in enumerate(blobs):
        col = 0x5f9e3a if y < 0.15 else 0x74b544
        k.ico((x, y, z), r, col, sub=2, squash=(1, 0.88, 1), jitter=0.01, smooth=True)
    k.export('bush')


# ── 당근 밭 한 칸: 흙 두둑 넷 · 두둑마다 당근 넷(주황 어깨 + 잎 셋) · 낮은 나무 테두리.
def veg():
    k = Kit(41)
    k.box((0, 0.025, 0), (0.86, 0.06, 0.86), 0x6e4a2e, bevel=0.03)
    for i in range(4):
        z = -0.3 + i * 0.2
        k.box((0, 0.07, z), (0.74, 0.06, 0.11), 0x7d5434, bevel=0.03, jitter=0.006)
        for j in range(4):
            x = -0.27 + j * 0.18 + k.rnd.uniform(-0.02, 0.02)
            k.cyl((x, 0.11, z), 0.03, 0.04, 0xe8782a, verts=7, r2=0.02)
            for a in range(3):
                ang = a * 2.1 + k.rnd.uniform(-0.3, 0.3)
                k.cyl((x + math.cos(ang) * 0.02, 0.17, z + math.sin(ang) * 0.02), 0.018, 0.12, 0x5fa83a, verts=4, r2=0.002,
                      rot=(math.sin(ang) * 0.35, 0, -math.cos(ang) * 0.35))
    for sx, sz, w, d in ((0, 0.44, 0.9, 0.04), (0, -0.44, 0.9, 0.04), (0.44, 0, 0.04, 0.9), (-0.44, 0, 0.04, 0.9)):
        k.box((sx, 0.05, sz), (w, 0.07, d), 0x8c5f35, bevel=0.012)
    k.export('veg')


# ── 낮은 울타리 한 칸: 기둥 셋 · 가로대 둘.
def fence():
    k = Kit(53)
    for x in (-0.42, 0, 0.42):
        k.box((x, 0.12, 0), (0.05, 0.24, 0.05), 0x8a5a32, bevel=0.012, jitter=0.004)
        k.box((x, 0.25, 0), (0.06, 0.02, 0.06), 0x7a4e2b, bevel=0.008)
    for y in (0.08, 0.18):
        k.box((0, y, 0), (0.92, 0.035, 0.03), 0x9a6a3c, bevel=0.01, jitter=0.004)
    k.export('fence')


# ── 꽃 무리: 낮은 잎 둔덕 위에 다섯 갈래 꽃 아홉(분홍 · 흰 · 노랑). 목표 그림의 길가 꽃 무리.
def flowers():
    k = Kit(61)
    k.ico((0, 0.04, 0), 0.16, 0x6aa63e, sub=2, squash=(1.2, 0.45, 1.0), jitter=0.008, smooth=True)
    cols = [0xf28bb4, 0xfbf3ea, 0xf6d04d]
    for i in range(9):
        a = i * 2.4
        r = 0.04 + 0.1 * (i / 9)
        x, z = math.cos(a) * r, math.sin(a) * r
        y = 0.1 + k.rnd.uniform(0, 0.03)
        c = cols[i % 3]
        for p in range(5):
            pa = p * 2 * math.pi / 5
            k.ico((x + math.cos(pa) * 0.022, y, z + math.sin(pa) * 0.022), 0.017, c, sub=1, squash=(1, 0.5, 1))
        k.ico((x, y + 0.006, z), 0.012, 0xe8a530, sub=1, squash=(1, 0.6, 1))
    k.export('flowers')


if __name__ == '__main__':   # tools/make_isle_buildings.py 가 Kit 만 빌려 쓸 때는 키트를 다시 만들지 않는다
    for make in (rim, cottage, bush, veg, fence, flowers):
        reset()
        make()
    print('KIT DONE', OUT)
