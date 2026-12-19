"""District street packs. Run from the repo root with Python, osmium + shapely.
Download the northern-zone OSM extract from Geofabrik to .cache/delhi/north.osm.pbf.
Each file is an independent gzip stream, in metres east/south of the district
centroid. Keep a 300 m seam for the camera and pins on the edge of a district.
The detail is for visual context, not for routing. No address or owner tags.
"""
import gzip
import json
import math
import os
import re
from pathlib import Path

import osmium
from shapely import LineString, Polygon, STRtree, box, prepare, intersects_xy

source = Path(os.getenv("OSM_INPUT", ".cache/delhi/north.osm.pbf"))
target = Path("public/geo/streets")
target.mkdir(parents=True, exist_ok=True)
date = osmium.io.Reader(str(source)).header().get("osmosis_replication_timestamp")[:10]
districts = json.loads(Path("data/delhi-districts.json").read_text())["districts"]
areas = [Polygon(d["rings"][0]).buffer(.003) for d in districts]
prepare(areas)
keys = ["roads", "buildings", "green", "water", "rail"]
packs = [dict(id=d["id"], origin=d["centroid"], date=date, attribution="© OpenStreetMap contributors (ODbL) · Geofabrik",
              **{key: [] for key in keys}) for d in districts]
# Cell lookup skips a spatial tree query for each short street or house.
cells = {}
tree = STRtree(areas)
for x in range(7680, 7740):
    for y in range(2835, 2895):
        cells[x,y] = tree.query(box(x/100,y/100,(x+1)/100,(y+1)/100), predicate="intersects")
classes = dict(motorway=0, trunk=0, primary=0, secondary=1, tertiary=2, residential=3,
               living_street=3, unclassified=3, service=4, pedestrian=4)

def height(tags):
    for key, scale in [("height",1), ("building:levels",3.2)]:
        m = re.match(r"^([0-9]+(?:[.][0-9]+)?)", tags.get(key,""))
        if m:
            return min(300,round(float(m.group(1))*scale))
    return 0

def collect(w):
    tags = w.tags
    rank = classes.get(tags.get("highway","").removesuffix("_link"))
    if rank is not None and tags.get("tunnel") != "yes":
        key = "roads"
    elif "building" in tags and tags.get("building") != "no":
        key = "buildings"
    elif tags.get("natural") == "water" or tags.get("waterway") == "riverbank":
        key = "water"
    elif tags.get("leisure") in ("park","garden","pitch","playground","golf_course","nature_reserve") or tags.get("landuse") in ("forest","grass","orchard","recreation_ground","meadow","farmland") or tags.get("natural") in ("wood","scrub","grassland"):
        key = "green"
    elif tags.get("railway") in ("rail","light_rail","subway") and tags.get("tunnel") != "yes":
        key = "rail"
    else:
        return
    polygon = key not in ("roads","rail")
    if len(w.nodes)<(4 if polygon else 2) or polygon and not w.is_closed():
        return
    mid = w.nodes[len(w.nodes)//2].location
    if not mid.valid():
        return
    x,y = mid.lon, mid.lat
    candidates = cells.get((int(x*100),int(y*100)),[])
    if not len(candidates):
        return
    owners = [i for i in candidates if intersects_xy(areas[i], x, y)]
    points = [(p.lon,p.lat) for p in w.nodes if p.location.valid()]
    if len(points)<(4 if polygon else 2):
        return
    line = LineString(points)
    if not polygon and line.length>.002:
        owners = tree.query(line, predicate="intersects")
    if not len(owners):
        return
    points = list(line.simplify(.000006 if polygon else .000012, preserve_topology=False).coords)
    if polygon:
        points = points[:-1]
        if len(points)<3:
            return
    for i in owners:
        pack = packs[i]
        o = pack["origin"]
        scale = 111320*math.cos(math.radians(o["lat"]))
        xy = []
        for lon,lat in points:
            a,b = round((lon-o["lon"])*scale),round((o["lat"]-lat)*110574)
            if not xy or xy[-2:]!=[a,b]:
                xy.extend([a,b])
        if len(xy)<(6 if polygon else 4):
            continue
        if key == "roads":
            value = [rank, tags.get("name:en", tags.get("name","")),xy]
        elif key == "buildings":
            value = [height(tags), xy]
        else:
            value = xy
        pack[key].append(value)

for way in osmium.FileProcessor(str(source)).with_locations("flex_mem").with_filter(osmium.filter.EntityFilter(osmium.osm.WAY)):
    collect(way)
for pack in packs:
    data = gzip.compress(json.dumps(pack,separators=(",",":"),ensure_ascii=False).encode(),compresslevel=8,mtime=0)
    print(pack["id"], len(data), {k:len(pack[k]) for k in keys},flush=True)
    if len(data)>=5_000_000 or len(pack["roads"])<100:
        raise ValueError("Check coverage or pack budget")
    (target/(pack["id"]+".bin")).write_bytes(data)
