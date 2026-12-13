#!/bin/sh
# Fetch raw OSM data for Even Yehuda + margin from Overpass. Output: data/raw/<name>.json
# Data (c) OpenStreetMap contributors, ODbL.
cd "$(dirname "$0")/../raw" || exit 1
UA="GrandEvenYehudaMapBuilder/0.1 (open-source game data build)"
BB="32.2370,34.8590,32.2985,34.9030"   # S,W,N,E : town bbox + ~500 m margin
EP="${OVERPASS:-https://overpass-api.de/api/interpreter}"
q() { # name, query-body
  for i in 1 2 3; do
    curl -s -m 300 -A "$UA" --data-urlencode "data=[out:json][timeout:240];$2" "$EP" -o "$1.json.tmp" && grep -q '"elements"' "$1.json.tmp" && mv "$1.json.tmp" "$1.json" && echo "ok $1" && return
    echo "retry $1"; sleep 20
  done; echo "FAILED $1"
}
curl -s -m 120 -A "$UA" --data-urlencode 'data=[out:json][timeout:90];relation(1395619);out geom;' "$EP" -o boundary.json
q buildings "(way[building]($BB);relation[building]($BB););out geom;"
q highways  "way[highway]($BB);out geom;"
q areas     "(way[landuse]($BB);way[leisure]($BB);way[natural]($BB);way[waterway]($BB);way[amenity=parking]($BB);way[place=square]($BB);relation[landuse]($BB);relation[leisure]($BB);relation[natural]($BB););out geom;"
q pois      "(node[amenity]($BB);node[shop]($BB);node[tourism]($BB);node[historic]($BB);node[leisure]($BB);node[office]($BB);node[public_transport]($BB);node[highway=bus_stop]($BB);way[amenity]($BB);way[shop]($BB);way[tourism]($BB);way[historic]($BB);way[man_made]($BB););out center tags;"
q trees "node[natural=tree]($BB);out;"
q traffic "(node[highway~\"^(traffic_signals|crossing|stop|give_way|mini_roundabout|speed_camera)$\"]($BB);node[crossing]($BB);node[railway=level_crossing]($BB););out;"
date -u +%FT%TZ > fetched_at.txt
