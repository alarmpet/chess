"""로컬 원화나 원본 GLB에서 검증용 전설 팩 기물 세 파일을 만든다."""

import argparse
import hashlib
import json
import msvcrt
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[1]
BLENDER = Path(r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe")
STUDY = Path(r"D:\study-game")
BASE_CLIPS = {"Idle", "Walk", "Run", "Attack", "Hit", "Kneel", "Cheer", "Sit", "Yawn"}
RIG_ENV = ("HEIGHT", "FOOT_Y", "WELD", "NO_TAIL", "HIP", "SKIRT", "ARM_NEAR", "ARM_FALL",
           "LEGSIGN", "TAILW", "ARM_DOWN", "STRIDE", "ATTACK_SIGN")
PACK_ENV = ("SIMPLIFY_ERR", "KEEP_MESH", "TEX_GAIN", "HUE", "SMIN", "VMIN", "EMIT")
SPECIES = {
    "meerkat": (14000, {"TAILW": "6"}, {"Lookout"}),
    "kangaroo": (16000, {"TAILW": "6"}, set()),
    "panda": (17500, {"NO_TAIL": "1", "SKIRT": "0.06"}, set()),
    "rhino": (18000, {"NO_TAIL": "1", "ARM_NEAR": "0.48"}, set()),
    "tiger": (18000, {"NO_TAIL": "1", "SKIRT": "0.06"}, set()),
    "lion": (18000, {"NO_TAIL": "1", "SKIRT": "0.07"}, {"Roar"}),
}


def read_glb(file):
    data = file.read_bytes()
    magic, version, size, length = struct.unpack_from("<4sIII", data)
    if (magic, version, size) != (b"glTF", 2, len(data)) or data[16:20] != b"JSON" or not 2 <= length <= size - 20:
        raise ValueError(f"잘못된 GLB: {file}")
    return json.loads(data[20:20 + length])


def summary(file, species):
    glb = read_glb(file)
    clips = {item["name"] for item in glb["animations"]}
    triangles = sum(glb["accessors"][p["indices"]]["count"] // 3
                    for mesh in glb["meshes"] for p in mesh["primitives"])
    (skin,) = glb["skins"]
    bones = len(skin["joints"])
    if not (BASE_CLIPS | SPECIES[species][2]) <= clips:
        raise ValueError(f"필수 클립 누락: {file} {sorted(clips)}")
    if not (0 < triangles <= 20000 and 0 < bones <= 24 and file.stat().st_size <= 1400 * 1024):
        raise ValueError(f"기물 상한 초과: {file} 삼각형 {triangles}, 본 {bones}")
    return {"bytes": file.stat().st_size, "triangles": triangles, "bones": bones, "clips": sorted(clips)}


def build(args, directory, controls):
    def step(name, output, command, *, cwd=ROOT, env=None):
        if output.exists():
            try:
                read_glb(output)
            except (ValueError, struct.error):
                output.unlink()
            else:
                print(f"재사용 {output.name}", flush=True)
                return
        log = directory / f"{name}.log"
        print(f"{name} → {output.name}", flush=True)
        with log.open("wb") as stream:
            result = subprocess.run(command, cwd=cwd, env=env, stdout=stream, stderr=subprocess.STDOUT)
        if result.returncode:
            raise RuntimeError(f"{name} 실패 ({result.returncode}) · {log}")
        read_glb(output)

    def blender(script, *values):
        return [str(BLENDER), "--background", "--python-exit-code", "1", "--python", str(ROOT / "tools" / script),
                "--", *map(str, values)]

    raw, low, rig, packed = (directory / f"{name}.glb" for name in ("raw", "low", "rig", "packed"))
    if args.raw:
        read_glb(args.raw)
        if args.raw != raw.resolve():
            shutil.copyfile(args.raw, raw)
    else:
        step("trellis", raw, [sys.executable, str(STUDY / "tools/legend/run_trellis_local.py"), str(args.concept),
                              str(raw), str(args.seed), "--steps", str(args.steps), "--tex", "1024"], cwd=STUDY)
    step("keepuv", low, [sys.executable, str(ROOT / "tools/keepuv_low.py"), str(raw), str(low),
                         "--tri", str(args.triangles), "--tex", "1024"])
    env = os.environ | controls
    step("rig", rig, blender("biped_rig.py", low, rig, directory / "probe"), env=env)
    step("pack", packed, ["node", str(STUDY / "tools/legend/pack-statue.mjs"), str(rig), str(packed),
                          str(args.triangles), "88", "1024"], cwd=STUDY)
    base = directory / f"{args.species}.glb"
    step("clips", base, blender("legend_add_clips.py", packed, base, args.species), env=env)
    variants = [base]
    for side in ("w", "b"):
        file = directory / f"{args.species}_{side}.glb"
        step(f"kingdom-{side}", file, blender("kingdom_variant.py", base, file, side))
        variants.append(file)
    return {file.name: summary(file, args.species) for file in variants}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("species", choices=SPECIES)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--concept", type=Path)
    source.add_argument("--raw", type=Path)
    parser.add_argument("--work", type=Path, default=ROOT / ".reports/legend-candidates")
    parser.add_argument("--seed", type=int, default=11)
    parser.add_argument("--steps", type=int, default=16)
    parser.add_argument("--yaw", type=float, default=0)
    parser.add_argument("--triangles", type=int)
    args = parser.parse_args()
    if args.steps < 1:
        parser.error("샘플링 단계는 1 이상이어야 합니다.")
    source_path = (args.concept or args.raw).resolve(strict=True)
    if args.concept:
        args.concept = source_path
        if source_path.stat().st_size > 700 * 1024:
            parser.error("원화를 700KiB 이하 JPEG 또는 PNG로 준비하세요.")
    else:
        args.raw = source_path
    target, defaults, _ = SPECIES[args.species]
    args.triangles = args.triangles if args.triangles is not None else target
    if not 0 < args.triangles <= 20000:
        parser.error("삼각형 목표는 1~20,000입니다.")
    work = args.work.resolve()
    if work.is_relative_to(ROOT / "public") or work.is_relative_to(ROOT / "dist"):
        parser.error("후보 작업 폴더는 배포 경로 밖에 있어야 합니다.")
    rig_overrides = {name: os.environ[name] for name in RIG_ENV if name in os.environ}
    controls = {"STRIDE": "0.45", "YAW": str(args.yaw), **defaults, **rig_overrides}
    record = {
        "species": args.species, "input": "concept" if args.concept else "raw",
        "source_sha256": hashlib.sha256(source_path.read_bytes()).hexdigest(), "seed": args.seed,
        "steps": args.steps, "triangles": args.triangles, "texture": 1024, "rig": controls,
        "pack_env": {name: os.environ[name] for name in PACK_ENV if name in os.environ},
    }
    key = hashlib.sha256(json.dumps(record, sort_keys=True).encode()).hexdigest()[:12]
    directory = work / f"{args.species}-{key}"
    directory.mkdir(parents=True, exist_ok=True)
    lock = directory / "build.lock"
    with lock.open("a+b") as stream:
        if stream.tell() == 0:
            stream.write(b"\0")
            stream.flush()
        stream.seek(0)
        try:
            msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError as exc:
            raise RuntimeError(f"같은 후보가 이미 실행 중입니다: {directory}") from exc
        record["files"] = build(args, directory, controls)
        (directory / "candidate.json").write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(directory, flush=True)


if __name__ == "__main__":
    main()
