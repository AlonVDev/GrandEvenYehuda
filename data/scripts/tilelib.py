"""Shared helpers for post-trim steps (they run on already-built, trimmed data and can be re-run)."""
import hashlib, json, os, zlib
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
CH = D + "/chunks"
dump = lambda o: json.dumps(o, separators=(",", ":"), ensure_ascii=False).encode()

def load_index(): return json.load(open(CH + "/index.json"))
def load_tiles(idx):
    """dict (ix, iy) -> tile JSON"""
    return {(e["ix"], e["iy"]): json.load(open(f"{CH}/{e['file']}")) for e in idx["tiles"]}

def counts_of(T):
    c = {k: len(T.get(k, [])) for k in ("roads", "sidewalks", "buildings", "areas", "pois", "traffic", "trees")}
    return c

def save_tiles(idx, tiles, only=None):
    """Write tiles (all, or the keys in `only`) and refresh bytes/gzip/sha1/counts of their index entries."""
    for e in idx["tiles"]:
        k = (e["ix"], e["iy"])
        if only is not None and k not in only: continue
        T = tiles[k]; s = dump(T)
        open(f"{CH}/{e['file']}", "wb").write(s)
        e["bytes"] = len(s); e["gzip_bytes"] = len(zlib.compress(s, 6)); e["sha1"] = hashlib.sha1(s).hexdigest()[:12]
        e["counts"].update(counts_of(T))
    json.dump(idx, open(CH + "/index.json", "w"), indent=1, ensure_ascii=False)
