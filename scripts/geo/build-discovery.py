"""Extract named public points from the same OSM file as build-streets.py."""
import json
from pathlib import Path
import osmium
from shapely import Polygon, Point, STRtree

source = ".cache/delhi/north.osm.pbf"
districts = json.loads(Path("data/delhi-districts.json").read_text())["districts"]
tree = STRtree([Polygon(d["rings"][0]) for d in districts])
places = []
seen = set()
for obj in osmium.FileProcessor(source).with_locations("flex_mem").with_filter(osmium.filter.KeyFilter("leisure","tourism","historic","amenity")):
    tags = obj.tags
    name = tags.get("name:en") or tags.get("name")
    if not name or tags.get("access") in ("private", "no"):
        continue
    if tags.get("leisure") in ("park","garden","nature_reserve"):
        kind = "park"
    elif tags.get("tourism") in ("museum","attraction","zoo","gallery") or tags.get("historic") in ("fort","monument","memorial","tomb","castle"):
        kind = "landmark"
    elif tags.get("amenity") in ("library","theatre","arts_centre") or tags.get("leisure") == "stadium":
        kind = "culture"
    else:
        continue
    if obj.is_node() and obj.location.valid():
        point = Point(obj.lon, obj.lat)
    elif obj.is_way() and obj.is_closed():
        coords = [(n.lon,n.lat) for n in obj.nodes if n.location.valid()]
        if len(coords) < 4:
            continue
        point = Polygon(coords).representative_point()
    else:
        continue
    ids = tree.query(point,predicate="intersects")
    key = (name.lower(),round(point.x,3),round(point.y,3))
    if not len(ids) or key in seen or name.lower() in ("india gate","lodhi garden","lodi garden","lodhi gardens"):
        continue
    seen.add(key)
    places.append(dict(id=obj.type_str()+str(obj.id),name=name,kind=kind,district=districts[min(ids)]["id"],
                       location=dict(lat=round(point.y,6),lon=round(point.x,6))))
date = osmium.io.Reader(source).header().get("osmosis_replication_timestamp")[:10]
Path("data/delhi-discovery.json").write_text(json.dumps(dict(source="© OpenStreetMap contributors (ODbL) · Geofabrik",date=date,places=places),ensure_ascii=False,separators=(",",":"))+"\n")
print(len(places))
