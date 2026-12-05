"""
בונה את קווי המסילה האמיתיים (לא קו ישר) בין כל שתי תחנות סמוכות, מתוך shapes.txt של GTFS.

הרצה:  python3 scripts/build_shapes.py <path/to/israel-public-transportation.zip>
פלט:   src/data/shapes.json  –  { "i-j": [lat, lon, lat, lon, ...] }  (i, j = אינדקס תחנה ב-timetable.json)
"""
import csv, io, json, math, os, sys, zipfile

RAIL_AGENCY = '2'
TOL = 20  # מטרים – פישוט הקו


def rows(z, name):
    return csv.DictReader(io.TextIOWrapper(z.open(name), encoding='utf-8-sig'))


def xy(lat, lon, lat0):
    return lon * math.cos(math.radians(lat0)) * 111320, lat * 110540


def simplify(pts, tol):
    """Douglas–Peucker"""
    if len(pts) < 3:
        return pts
    lat0 = pts[0][0]
    P = [xy(a, b, lat0) for a, b in pts]
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        s, e = stack.pop()
        (x1, y1), (x2, y2) = P[s], P[e]
        dx, dy = x2 - x1, y2 - y1
        L = math.hypot(dx, dy) or 1e-9
        best, bi = -1, -1
        for i in range(s + 1, e):
            x, y = P[i]
            d = abs(dy * (x - x1) - dx * (y - y1)) / L
            if d > best:
                best, bi = d, i
        if best > tol:
            keep[bi] = True
            stack += [(s, bi), (bi, e)]
    return [p for p, k in zip(pts, keep) if k]


def main(path):
    here = os.path.dirname(os.path.abspath(__file__))
    tt = json.load(open(os.path.join(here, '..', 'src', 'data', 'timetable.json'), encoding='utf-8'))
    st_index = {s[0]: i for i, s in enumerate(tt['stations'])}
    st_coord = [(s[1], s[2]) for s in tt['stations']]

    z = zipfile.ZipFile(path)
    routes = {r['route_id'] for r in rows(z, 'routes.txt') if r['agency_id'] == RAIL_AGENCY}
    trip_shape = {}
    for t in rows(z, 'trips.txt'):
        if t['route_id'] in routes and t.get('shape_id'):
            trip_shape.setdefault(t['shape_id'], t['trip_id'])  # נסיעה אחת לכל קו
    wanted = {tid: sh for sh, tid in trip_shape.items()}
    print('shapes', len(trip_shape))

    stop_name = {}
    for s in rows(z, 'stops.txt'):
        stop_name[s['stop_id']] = s['stop_name']

    seqs = {}
    for r in rows(z, 'stop_times.txt'):
        if r['trip_id'] in wanted:
            seqs.setdefault(r['trip_id'], []).append((int(r['stop_sequence']), r['stop_id']))
    print('trips with stops', len(seqs))

    need = set(trip_shape)
    shp = {}
    for r in rows(z, 'shapes.txt'):
        if r['shape_id'] in need:
            shp.setdefault(r['shape_id'], []).append((int(r['shape_pt_sequence']), float(r['shape_pt_lat']), float(r['shape_pt_lon'])))
    print('shapes read', len(shp))

    out = {}
    for tid, seq in seqs.items():
        pts = [(a, b) for _, a, b in sorted(shp.get(wanted[tid], []))]
        if len(pts) < 2:
            continue
        stations = [st_index.get(stop_name.get(sid, '')) for _, sid in sorted(seq)]
        stations = [s for s in stations if s is not None]
        # לכל תחנה – נקודת הקו הקרובה אליה, תוך התקדמות קדימה בלבד
        pos, k = [], 0
        for s in stations:
            la, lo = st_coord[s]
            best, bk = 1e18, k
            for j in range(k, len(pts)):
                d = (pts[j][0] - la) ** 2 + ((pts[j][1] - lo) * 0.85) ** 2
                if d < best:
                    best, bk = d, j
            pos.append(bk)
            k = bk
        for (a, pa), (b, pb) in zip(zip(stations, pos), zip(stations[1:], pos[1:])):
            if a == b or pb <= pa:
                continue
            key = f'{a}-{b}'
            if key in out or f'{b}-{a}' in out:
                continue
            seg = simplify([st_coord[a]] + pts[pa:pb + 1] + [st_coord[b]], TOL)
            out[key] = [round(v, 5) for p in seg for v in p]
    dst = os.path.join(here, '..', 'src', 'data', 'shapes.json')
    json.dump(out, open(dst, 'w'), separators=(',', ':'))
    print('segments', len(out), 'bytes', os.path.getsize(dst))


if __name__ == '__main__':
    main(sys.argv[1])
