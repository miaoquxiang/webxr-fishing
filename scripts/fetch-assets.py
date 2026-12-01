"""Fetch the public CC0 GLB files and record immutable content hashes."""
import hashlib, json, pathlib, struct, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
MODELS = {
    "clownfish": "f28280ed-888d-4d9b-9d13-af2baf36b749",
    "blue-tang": "f282d1d7-cf41-48e0-bbdc-a9dd0472b2cf",
    "yellow-tang": "ace51e9d-d61b-4477-834a-8e6d0361c6a6",
    "cardinal": "635431b0-7855-4f60-bd33-e79ade18ee6a",
    "puffer": "2b8ee3e9-9fa3-458a-91a8-3d356dc8e6a5",
    "swordfish": "4400228c-a051-4f95-9b59-1293d0754ddd",
    "shark": "fdcb48e0-c02a-431d-a648-6a3b11e54f82",
    "manta": "32b4e08e-4605-4356-8bd3-e0cf32335a0f",
}
folder = ROOT / "public/models"
folder.mkdir(parents=True, exist_ok=True)
manifest = []
for name, key in MODELS.items():
    url = f"https://static.poly.pizza/{key}.glb"
    target = folder / f"{name}.glb"
    data = target.read_bytes() if target.exists() else urllib.request.urlopen(
        urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=30).read()
    if data[:4] != b"glTF":
        raise ValueError(f"{name}: expected GLB, actual magic {data[:16]!r}, URL {url}")
    size = struct.unpack_from("<I", data, 12)[0]
    document = json.loads(data[20:20 + size])
    if not document.get("animations") or not document.get("skins"):
        raise ValueError(f"{name}: missing animation or skeleton")
    target.write_bytes(data)
    manifest.append(dict(id=name, url=url, author="Quaternius", license="CC0-1.0",
                         sha256=hashlib.sha256(data).hexdigest(), bytes=len(data),
                         animations=[a.get("name") for a in document["animations"]]))
    print(f"Verified {name}: {len(data)} bytes", flush=True)
(ROOT / "public/models/manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
