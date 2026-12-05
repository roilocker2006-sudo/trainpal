"""
בונה את קובץ לוח הזמנים של הרכבות מתוך המידע הפתוח של משרד התחבורה (GTFS).

הורדה:  https://gtfs.mot.gov.il/gtfsfiles/israel-public-transportation.zip
הרצה:   python3 scripts/build_timetable.py <path/to/israel-public-transportation.zip>
פלט:    src/data/timetable.json  (רק רכבת ישראל, בפורמט קומפקטי)

כדאי להריץ מחדש פעם בשבוע-שבועיים, כי משרד התחבורה מעדכן את הקובץ באופן שוטף.
"""
import csv, io, json, sys, zipfile, os, datetime

RAIL_AGENCY = '2'  # רכבת ישראל ב-agency.txt


def rows(z, name):
    return csv.DictReader(io.TextIOWrapper(z.open(name), encoding='utf-8-sig'))


def hm(t):
    h, m, _ = t.split(':')
    return int(h) * 60 + int(m)


def main(path, dst=None):
    z = zipfile.ZipFile(path)
    routes = {r['route_id']: r for r in rows(z, 'routes.txt') if r['agency_id'] == RAIL_AGENCY}
    trips = {t['trip_id']: t for t in rows(z, 'trips.txt') if t['route_id'] in routes}
    services_used = {t['service_id'] for t in trips.values()}
    cal = {c['service_id']: c for c in rows(z, 'calendar.txt') if c['service_id'] in services_used}

    stops_by_trip = {}
    for st in rows(z, 'stop_times.txt'):  # ~800MB, נקרא בזרימה
        tid = st['trip_id']
        if tid in trips:
            stops_by_trip.setdefault(tid, []).append((int(st['stop_sequence']), st['stop_id'], hm(st['departure_time'] or st['arrival_time'])))

    used = {s for lst in stops_by_trip.values() for _, s, _ in lst}
    stops = {s['stop_id']: s for s in rows(z, 'stops.txt') if s['stop_id'] in used}

    # תחנה אחת לכל שם (יש תחנות עם כמה רציפים / מזהים)
    names, idx = [], {}
    for sid in sorted(stops, key=lambda k: stops[k]['stop_name']):
        s = stops[sid]
        name = s['stop_name'].strip()
        if name not in idx:
            idx[name] = len(names)
            names.append([name, round(float(s['stop_lat']), 5), round(float(s['stop_lon']), 5)])
    st_index = {sid: idx[stops[sid]['stop_name'].strip()] for sid in stops}

    days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    svc_list, svc_idx = [], {}
    for sid, c in cal.items():
        mask = sum(1 << i for i, d in enumerate(days) if c[d] == '1')
        svc_idx[sid] = len(svc_list)
        svc_list.append([mask, int(c['start_date']), int(c['end_date'])])

    out_trips = []
    for tid, lst in stops_by_trip.items():
        t = trips[tid]
        if t['service_id'] not in svc_idx or len(lst) < 2:
            continue
        lst.sort()
        flat = []
        for _, s, m in lst:
            flat += [st_index[s], m]
        train_no = routes[t['route_id']]['route_desc'] or t['trip_headsign']
        out_trips.append([train_no, svc_idx[t['service_id']], flat])
    out_trips.sort(key=lambda x: x[2][1])

    starts = [s[1] for s in svc_list] or [0]
    ends = [s[2] for s in svc_list] or [0]
    out = {
        'source': 'משרד התחבורה – מידע פתוח לתחבורה ציבורית (GTFS)',
        'generated': datetime.date.today().isoformat(),
        'validFrom': min(starts), 'validTo': max(ends),
        'stations': names,
        'services': svc_list,  # [ימים בשבוע כ-bitmask (ראשון=1), מתאריך, עד תאריך]
        'trips': out_trips,    # [מספר רכבת, אינדקס service, [תחנה, דקות מחצות, תחנה, דקות, ...]]
    }
    dst = dst or os.path.join(os.path.dirname(__file__), '..', 'src', 'data', 'timetable.json')
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print(f'stations={len(names)} trips={len(out_trips)} services={len(svc_list)} valid={out["validFrom"]}..{out["validTo"]} size={os.path.getsize(dst)//1024}KB')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
