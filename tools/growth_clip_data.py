"""성장 외형 GLB에 기본 기물의 동작 키와 시간을 그대로 옮긴다."""
from copy import deepcopy
import json
import struct


def read_glb(path):
    data = path.read_bytes()
    magic, version, length, json_length, json_tag = struct.unpack_from('<4sIII4s', data)
    if (magic, version, length, json_tag) != (b'glTF', 2, len(data), b'JSON'):
        raise ValueError(f'GLB 2.0 파일이 필요합니다: {path}')
    end = 20 + json_length
    bin_length, bin_tag = struct.unpack_from('<I4s', data, end)
    if bin_tag != b'BIN\0' or end + 8 + bin_length != length:
        raise ValueError(f'GLB BIN 청크가 필요합니다: {path}')
    return json.loads(data[20:end]), data[end + 8:]


def write_glb(path, doc, binary):
    doc['buffers'][0]['byteLength'] = len(binary)
    json_chunk = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    json_chunk += b' ' * (-len(json_chunk) % 4)
    data = (
        struct.pack('<4sIII4s', b'glTF', 2, 28 + len(json_chunk) + len(binary), len(json_chunk), b'JSON')
        + json_chunk
        + struct.pack('<I4s', len(binary), b'BIN\0')
        + binary
    )
    temp = path.with_suffix('.tmp')
    temp.write_bytes(data)
    temp.replace(path)


def strip_exported_clips(doc, binary):
    clips = doc.pop('animations')
    clip_accessors = {sampler[key] for clip in clips for sampler in clip['samplers'] for key in ('input', 'output')}
    clip_views = {doc['accessors'][i]['bufferView'] for i in clip_accessors}
    first_accessor = min(clip_accessors)
    first_view = min(clip_views)
    # Blender는 동작 데이터를 BIN의 끝에 쓴다. 쓰기 전에 배치를 확인한다.
    kept_views = {a['bufferView'] for a in doc['accessors'][:first_accessor]}
    kept_views.update(img['bufferView'] for img in doc['images'])
    if (clip_accessors != set(range(first_accessor, len(doc['accessors'])))
            or clip_views != set(range(first_view, len(doc['bufferViews'])))
            or any(i >= first_view for i in kept_views)):
        raise ValueError('Blender가 예상과 다른 순서로 동작 데이터를 내보냈습니다.')
    del doc['accessors'][first_accessor:]
    bin_length = doc['bufferViews'][first_view]['byteOffset']
    del doc['bufferViews'][first_view:]
    return bytearray(binary[:bin_length])


def translate_keys(data, accessor, delta):
    if accessor['type'] != 'VEC3' or accessor['componentType'] != 5126:
        raise ValueError('동작의 위치 키는 FLOAT VEC3여야 합니다.')
    keys = [
        tuple(x + step for x, step in zip(key, delta))
        for key in struct.iter_unpack('<3f', data)
    ]
    for prop, compute in (('min', min), ('max', max)):
        if prop in accessor:
            accessor[prop] = [compute(axis) for axis in zip(*keys)]
    return b''.join(struct.pack('<3f', *key) for key in keys)


def preserve_growth_clips(source, path):
    """동작의 위치 키만 바뀐 뼈의 휴지 자세에 맞춰 평행이동한다."""
    original, original_bin = read_glb(source)
    result, result_bin = read_glb(path)
    binary = strip_exported_clips(result, result_bin)
    by_name = {node['name']: (index, node) for index, node in enumerate(result['nodes'])}
    accessor_map = {}

    def copy_accessor(index, delta=None):
        cache_key = (index, delta)
        if cache_key in accessor_map:
            return accessor_map[cache_key]
        accessor = deepcopy(original['accessors'][index])
        view = original['bufferViews'][accessor['bufferView']]
        if accessor.get('byteOffset', 0) or 'byteStride' in view or 'sparse' in accessor:
            raise ValueError('동작 키에는 연속 버퍼 뷰가 필요합니다.')
        start = view.get('byteOffset', 0)
        data = original_bin[start:start + view['byteLength']]
        if delta is not None:
            data = translate_keys(data, accessor, delta)
        accessor['bufferView'] = len(result['bufferViews'])
        result['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data)})
        binary.extend(data)
        new_index = len(result['accessors'])
        result['accessors'].append(accessor)
        accessor_map[cache_key] = new_index
        return new_index

    clips = deepcopy(original['animations'])
    zero = (0.0, 0.0, 0.0)
    identity = (0.0, 0.0, 0.0, 1.0)
    for clip in clips:
        samplers = clip['samplers']
        clip['samplers'] = []
        for channel in clip['channels']:
            target = channel['target']
            old_node = original['nodes'][target['node']]
            target['node'], new_node = by_name[old_node['name']]
            delta = None
            if target['path'] == 'translation':
                delta = tuple(y - x for x, y in zip(old_node.get('translation', zero),
                                                     new_node.get('translation', zero)))
            elif target['path'] == 'rotation':
                a, b = old_node.get('rotation', identity), new_node.get('rotation', identity)
                if abs(sum(x * y for x, y in zip(a, b))) < 0.999999:
                    raise ValueError(f'뼈 회전축이 달라졌습니다: {old_node["name"]}')
            sampler = deepcopy(samplers[channel['sampler']])
            if sampler.get('interpolation', 'LINEAR') not in ('LINEAR', 'STEP'):
                raise ValueError('성장 동작 키에는 LINEAR 또는 STEP 보간이 필요합니다.')
            sampler['input'] = copy_accessor(sampler['input'])
            sampler['output'] = copy_accessor(sampler['output'], delta)
            channel['sampler'] = len(clip['samplers'])
            clip['samplers'].append(sampler)

    result['animations'] = clips
    write_glb(path, result, binary)
