# Polyfork GLB 하나를 우리 섬 규격으로 바꾼다(2026-12-07, 대표 「넣고 … 최대한 적극 활용해서 진행해」). CC BY 4.0 — 고친 것은 credits.json 에 남는다.
#   "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --python tools/polyfork_blend.py -- <job.json>
# job.json: { "src": 받은 GLB, "out": 내보낼 GLB, "height": 칸 단위 최대 높이, "fit": 칸 단위 최대 바닥 폭, "yaw": 도(+z 가 앞이 되게),
#             "extras": [{ "src": GLB, "height": .., "offset": [x, y, z] (칸 단위, 본체 바닥 가운데 기준), "yaw": 도 }] }
# 하는 일: 불러오기 → 뼈 · 빈 것 · 뼈 표시 Icosphere 지우기 → 변환 굳히기 → 메시 하나로 합치기(재질 하나: 정점 색 → 바탕색, 섬 Kit 과 같다)
#          → 바닥 가운데를 원점으로 · 높이/폭에 맞춰 줄이기 · 앞 방향 돌리기 → GLB(정점 색 · 재질 하나 = 드로우콜 하나).
import bpy, json, math, sys
from mathutils import Vector, Matrix

job = json.load(open(sys.argv[sys.argv.index('--') + 1], encoding='utf-8'))


def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    meshes = []
    for o in new:
        if o.type == 'MESH' and not o.name.lower().startswith('icosphere'):
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            meshes.append(o)
    for o in new:
        if o not in meshes:
            bpy.data.objects.remove(o, do_unlink=True)
    for o in meshes:
        for m in list(o.modifiers):
            if m.type == 'ARMATURE':
                o.modifiers.remove(m)
        o.data = o.data.copy()
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix.Identity(4)
        if o.data.shape_keys:
            o.shape_key_clear()
    return meshes


def bounds(objs):
    pts = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def fit_objs(objs, height, fit, yaw_deg):
    lo, hi = bounds(objs)
    w, d, h = hi.x - lo.x, hi.y - lo.y, hi.z - lo.z
    s = min(height / max(h, 1e-6), fit / max(w, d, 1e-6)) if fit else height / max(h, 1e-6)
    c = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    m = Matrix.Rotation(math.radians(yaw_deg), 4, 'Z') @ Matrix.Scale(s, 4) @ Matrix.Translation(-c)
    for o in objs:
        o.data.transform(m)
    return s


bpy.ops.wm.read_factory_settings(use_empty=True)
main = load(job['src'])
fit_objs(main, job['height'], job.get('fit'), job.get('yaw', 0))
parts = list(main)
for ex in job.get('extras', []):
    objs = load(ex['src'])
    fit_objs(objs, ex['height'], ex.get('fit'), ex.get('yaw', 0))
    ox, oy, oz = ex.get('offset', [0, 0, 0])
    t = Matrix.Translation(Vector((ox, -oz, oy)))   # three.js (x, y, z) → Blender (x, -z, y)
    for o in objs:
        o.data.transform(t)
    parts += objs

# 정점 색이 없는 부품(드물다)은 재질 바탕색으로 칠해 둔다 — 합친 뒤 재질 하나로 그리기 위해
for o in parts:
    me = o.data
    if not me.color_attributes:
        col = (0.8, 0.8, 0.8, 1)
        if me.materials and me.materials[0] and me.materials[0].use_nodes:
            b = next((n for n in me.materials[0].node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if b: col = tuple(b.inputs['Base Color'].default_value)
        a = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
        for d in a.data: d.color = col
    else:
        me.color_attributes[0].name = 'Col'

bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
if len(parts) > 1:
    bpy.ops.object.join()
o = bpy.context.active_object
mat = bpy.data.materials.new('pf-clay')
mat.use_nodes = True
nt = mat.node_tree
bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
ca = nt.nodes.new('ShaderNodeVertexColor')
ca.layer_name = o.data.color_attributes[0].name
nt.links.new(ca.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 0.88
o.data.materials.clear()
o.data.materials.append(mat)
tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
bpy.ops.object.select_all(action='DESELECT')
o.select_set(True)
bpy.ops.export_scene.gltf(filepath=job['out'], use_selection=True, export_yup=True, export_vertex_color='MATERIAL', export_materials='EXPORT', export_animations=False, export_skins=False)
lo, hi = bounds([o])
print('PFOUT', json.dumps({'out': job['out'], 'tris': tris, 'size': [round(hi.x - lo.x, 3), round(hi.z - lo.z, 3), round(hi.y - lo.y, 3)]}))
