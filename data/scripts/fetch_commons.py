"""Log metadata (not images) of Wikimedia Commons files near Even Yehuda: license, date, author, coords. -> data/raw/commons.json"""
import json, urllib.request, urllib.parse, urllib.error, os, time
UA = {"User-Agent": "GrandEvenYehudaMapBuilder/0.1 (open-source game data build)"}
API = "https://commons.wikimedia.org/w/api.php"
def get(**p):
    p["format"] = "json"
    for wait in (5, 20, 60, 120, 0):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(API + "?" + urllib.parse.urlencode(p), headers=UA), timeout=60))
        except urllib.error.HTTPError as e:
            if e.code != 429 or not wait: raise
            time.sleep(wait)
g = get(action="query", list="geosearch", gscoord="32.2680|34.8800", gsradius=5000, gsnamespace=6, gslimit=500)["query"]["geosearch"]
pos = {x["title"]: x for x in g}; titles = list(pos); out = []
for i in range(0, len(titles), 40):
    time.sleep(3)
    r = get(action="query", titles="|".join(titles[i:i+40]), prop="imageinfo|categories", iiprop="url|extmetadata|size", iiextmetadatafilter="LicenseShortName|LicenseUrl|Artist|DateTimeOriginal|ImageDescription|Restrictions", cllimit="max")
    for v in r["query"]["pages"].values():
        if "imageinfo" not in v: continue
        m = v["imageinfo"][0]["extmetadata"]; gx = lambda k: m.get(k, {}).get("value", "")
        out.append({"title": v["title"], "page": "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(v["title"].replace(" ", "_")), "lat": pos[v["title"]]["lat"], "lon": pos[v["title"]]["lon"],
                    "license": gx("LicenseShortName"), "license_url": gx("LicenseUrl"), "author": gx("Artist"), "date": gx("DateTimeOriginal"), "desc": gx("ImageDescription"), "restrictions": gx("Restrictions"),
                    "cats": [c["title"] for c in v.get("categories", [])]})
json.dump(out, open(os.path.join(os.path.dirname(__file__), "..", "raw", "commons.json"), "w"), ensure_ascii=False, indent=1)
print(len(out))
