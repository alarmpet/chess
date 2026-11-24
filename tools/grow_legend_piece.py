# 리마스터 기본 모델을 자람·의젓함 외형으로 변형한다. Blender 5.2의 백그라운드 실행용.
# blender -b --python-exit-code 1 --python tools/grow_legend_piece.py -- <기본.glb> <출력 폴더>
from dataclasses import dataclass
from math import exp
from pathlib import Path
import sys

import bpy
from mathutils import Vector


@dataclass(frozen=True)
class Profile:
    neck: float
    legs: float
    torso: float
    shoulders: float
    waist: float
    stance: float
    depth: float


PROFILES = {
    'lion': Profile(-0.06, 0.65, 0.66, 0.27, 0.06, 0.15, 0.12),
    'tiger': Profile(0.01, 0.78, 0.58, 0.20, -0.19, 0.12, 0.06),
    'rhino': Profile(0.03, 0.53, 0.72, 0.37, 0.11, 0.24, 0.23),
    'panda': Profile(-0.01, 0.63, 0.65, 0.20, 0.02, 0.15, 0.12),
    'kangaroo': Profile(-0.02, 0.90, 0.54, 0.24, -0.16, 0.19, 0.11),
    'meerkat': Profile(-0.01, 0.80, 0.61, 0.17, -0.15, 0.13, 0.07),
}


def smoothstep(start, end, point):
    t = max(0.0, min(1.0, (point - start) / (end - start)))
    return t * t * (3.0 - 2.0 * t)


def stretch_distance(distance, span):
    """구간 끝에서 세로 변형이 자연스럽게 멈추도록 마지막 30%를 완화한다."""
    t = max(0.0, min(1.0, distance / span))
    if t <= 0.7:
        return span * t
    ease = (t - 0.7) / 0.3
    return span * (0.7 + 0.3 * (ease - ease**3 + 0.5 * ease**4))


def growth_map(profile, floor, crest, hips, neck, amount):
    belly = hips.z
    collar = neck.z + profile.neck
    head_transition = (belly + (collar - belly) * 0.76, collar)
    extension = amount * (
        profile.legs * stretch_distance(belly - floor, belly - floor)
        + profile.torso * stretch_distance(collar - belly, collar - belly)
    )
    scale = (crest - floor) / (crest - floor + extension)

    def cross_section(z):
        spread = 1.0 - smoothstep(*head_transition, z)
        t = (z - belly) / (collar - belly)
        shoulders = exp(-((t - 0.68) / 0.38)**2)
        waist = exp(-((t - 0.14) / 0.34)**2)
        stance = 1.0 - smoothstep(-0.15, 0.25, t)
        x_scale = 1.0 + amount * spread * (
            profile.shoulders * shoulders + profile.waist * waist + profile.stance * stance
        )
        y_scale = 1.0 + amount * spread * profile.depth * (0.5 + 0.5 * shoulders)
        shift = amount * (
            profile.legs * stretch_distance(z - floor, belly - floor)
            + profile.torso * stretch_distance(z - belly, collar - belly)
        )
        return x_scale, y_scale, z + shift

    def move(point):
        x_scale, y_scale, z = cross_section(point.z)
        return Vector((
            point.x * x_scale * scale,
            hips.y + (point.y - hips.y) * y_scale * scale,
            floor + (z - floor) * scale,
        ))

    def normal_transform(point, normal):
        # 단면의 크기와 높이가 바뀐 만큼 법선에도 역전치 미분을 적용한다.
        delta = 0.0005
        low = cross_section(point.z - delta)
        mid = cross_section(point.z)
        high = cross_section(point.z + delta)
        dx, dy, dz = ((b - a) / (2.0 * delta) for a, b in zip(low, high))
        nx = normal.x / mid[0]
        ny = normal.y / mid[1]
        nz = (normal.z - point.x * dx * nx - (point.y - hips.y) * dy * ny) / dz
        return Vector((nx, ny, nz)).normalized()

    return move, normal_transform


def move_mesh(mesh, move, normal_transform):
    world = mesh.matrix_world.copy()
    local = world.inverted()
    points = [world @ v.co for v in mesh.data.vertices]
    normals = None
    if mesh.data.has_custom_normals:
        to_world_normal = local.to_3x3().transposed()
        to_local_normal = world.to_3x3().transposed()
        normals = [
            to_local_normal @ normal_transform(points[loop.vertex_index], to_world_normal @ normal.vector)
            for loop, normal in zip(mesh.data.loops, mesh.data.corner_normals)
        ]

    for vertex, point in zip(mesh.data.vertices, points):
        vertex.co = local @ move(point)
    mesh.data.update()
    if normals is not None:
        mesh.data.normals_split_custom_set(normals)


def move_bones(arm, move):
    world = arm.matrix_world.copy()
    local = world.inverted()
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    # 로컬 회전축을 유지하기 위해 각 뼈의 양끝을 같은 방향으로 옮긴다.
    for bone in arm.data.edit_bones:
        bone.use_connect = False
    for bone in arm.data.edit_bones:
        offset = local @ move(world @ bone.head) - bone.head
        bone.head += offset
        bone.tail += offset
    bpy.ops.object.mode_set(mode='OBJECT')


def build(source, folder, stage, amount):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    bpy.ops.import_scene.gltf(filepath=str(source))
    arm, = [ob for ob in bpy.data.objects if ob.type == 'ARMATURE']
    meshes = [ob for ob in bpy.data.objects if ob.type == 'MESH' and ob.vertex_groups and ob.data.materials]
    if not meshes:
        raise ValueError(f'스킨 메시가 없음: {source}')

    arm.animation_data.action = None
    arm.animation_data.use_nla = False
    bpy.context.view_layer.update()
    heights = [(mesh.matrix_world @ v.co).z for mesh in meshes for v in mesh.data.vertices]
    world = arm.matrix_world
    move, normal_transform = growth_map(
        PROFILES[source.stem], min(heights), max(heights),
        world @ arm.data.bones['Hips'].head_local,
        world @ arm.data.bones['Head'].head_local,
        amount,
    )
    for mesh in meshes:
        move_mesh(mesh, move, normal_transform)
    move_bones(arm, move)

    arm.animation_data.use_nla = True
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    for mesh in meshes:
        mesh.select_set(True)
    output = folder / f'{source.stem}_{stage}.glb'
    bpy.ops.export_scene.gltf(
        filepath=str(output), use_selection=True, export_yup=True,
        export_animations=True, export_animation_mode='NLA_TRACKS', export_image_format='WEBP',
    )
    print('DONE', output, flush=True)


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    source, folder = (Path(arg).resolve() for arg in args)
    folder.mkdir(parents=True, exist_ok=True)
    build(source, folder, 's2', 0.57)
    build(source, folder, 's3', 1.25)


if __name__ == '__main__':
    main()
