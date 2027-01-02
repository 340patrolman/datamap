# -*- coding: utf-8 -*-
# 땅 높이를 켰을 때 산 위에 그리지 않을 바탕 길(터널) — 바탕 조각(datamap-tiles t/<칸>.json)의 길 가운데 터널인 것의 차례 → data/sky/elv/tunnel.json
#   터널 표시 = Overture Maps 길(OpenStreetMap is_tunnel). 그 선에서 5m 안에 90% 넘게 겹치고, 땅이 양 끝을 이은 선보다 5m 넘게 솟은 것만(평지 지하차도는 그대로 둔다)
#   py -3.12 -X utf8 tools/sky/tunnel-bake.py <바탕 조각 t 폴더> <Overture segment.parquet>   (바탕 조각을 다시 구우면 이것도 다시 — bake 번호가 다르면 화면이 쓰지 않는다)
import json, os, sys, glob, importlib.util as U
import numpy as np, shapely
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
s = U.spec_from_file_location('r', os.path.join(ROOT, 'tools', 'sky', 'roads-seoul-bake.py')); R = U.module_from_spec(s); s.loader.exec_module(R)
def main():
    tr, G, V = R.flags(sys.argv[2]); z = R.ground(); B = json.load(open(os.path.join(ROOT, 'data', 'base', 'index.json'), encoding='utf-8'))['bake']; T = {}; n = 0
    for f in sorted(glob.glob(os.path.join(sys.argv[1], '*_*.json'))):
        o = []
        for c, L in (json.load(open(f, encoding='utf-8')).get('roads') or {}).items():
            for i, q in enumerate(L):
                a = np.cumsum(np.array(q[2:], float).reshape(-1, 2), 0)
                if len(a) < 2: continue
                p = shapely.LineString(np.column_stack([a[:, 0] + 127.01 * 88800, 37.49 * 111000 - a[:, 1]]))
                if p.length < 60: continue
                h = [G[j].buffer(5) for j in tr.query(p.buffer(5), predicate='intersects') if V[j] == 'T']
                if not h or p.intersection(shapely.union_all(h)).length < .9 * p.length: continue
                e = [z(*p.interpolate(k / 10, normalized=True).coords[0]) for k in range(11)]
                if max(e[k] - (e[0] + (e[-1] - e[0]) * k / 10) for k in range(11)) > 5: o.append(c + str(i)); n += 1
        if o: T[os.path.basename(f)[:-5]] = o
    p = os.path.join(ROOT, 'data', 'sky', 'elv', 'tunnel.json'); json.dump({'schema': 'tg-sky-tunnel/1', 'bake': B, 'source': 'OpenStreetMap 기여자(ODbL) 터널 표시', 'fields': 'tiles{바탕 조각: [길 종류 글자 + 그 종류 안 차례]}', 'tiles': T}, open(p, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':')); print('터널', n, '조각', len(T), os.path.getsize(p))
if __name__ == '__main__': main()
