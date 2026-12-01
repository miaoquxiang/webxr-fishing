"""Fetch licensed decoration models without depending on external assets at runtime."""
import hashlib, json, pathlib, struct, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCE = [
    ('coral', 'a9cdd3fc-df4b-437d-a3a0-c12cda93e250', 'MiniPoly', 'CC0-1.0', 'https://poly.pizza/bundle/Coral-Reef-Kit-ghN8EmbYa6'),
    ('reef', '0ef11bee-3c20-4ad9-b285-963f2ebe45e1', 'MiniPoly', 'CC-BY-3.0', 'https://poly.pizza/bundle/Coral-Reef-Kit-ghN8EmbYa6'),
    ('shell', '5df7d686-c031-49b6-866f-60429ea419f7', 'Kenney', 'CC0-1.0', 'https://poly.pizza/m/eWHAc3Pq8z'),
    ('rock', '20532d7c-3439-4b4b-8593-96f3f3d2eeaf', 'Quaternius', 'CC0-1.0', 'https://poly.pizza/bundle/Pirate-kit-0q5ulmIYqQ'),
    ('chest', 'f7fc0549-9b29-4f22-b173-64e981c5ec5d', 'Quaternius', 'CC0-1.0', 'https://poly.pizza/bundle/Pirate-kit-0q5ulmIYqQ'),
    ('barrel', 'bb7f786f-2204-4dac-afe8-4d47243a3ac2', 'Quaternius', 'CC0-1.0', 'https://poly.pizza/bundle/Pirate-kit-0q5ulmIYqQ'),
]
folder = ROOT / 'public/decorations'
folder.mkdir(parents=True, exist_ok=True)
manifest = []
for name, key, author, license_id, source in SOURCE:
    path = folder / f'{name}.glb'
    url = f'https://static.poly.pizza/{key}.glb'
    data = path.read_bytes() if path.exists() else urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30).read()
    if data[:4] != b'glTF':
        raise ValueError(f'{name}: expected GLB, actual {data[:16]!r}, url={url}')
    length = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20 + length])
    if not doc.get('meshes'):
        raise ValueError(f'{name}: missing meshes')
    if any('uri' in entry and not entry['uri'].startswith('data:') for key in ['buffers', 'images'] for entry in doc.get(key, [])):
        raise ValueError(f'{name}: external resources need explicit acquisition')
    path.write_bytes(data)
    manifest.append(dict(id=name, url=url, source=source, author=author, license=license_id, bytes=len(data), sha256=hashlib.sha256(data).hexdigest()))
    print(f'Verified {name}: {len(data)} bytes', flush=True)
(folder / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
