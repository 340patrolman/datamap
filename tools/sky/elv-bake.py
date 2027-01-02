# -*- coding: utf-8 -*-
# 입체 지도 땅 높이(서울 전체) — 위성으로 잰 겉높이(Copernicus DEM GLO-30)에서 건물·나무를 걷어 낸 땅을 어림해 한 장으로 굽는다(구마다 나누면 경계에서 땅이 끊긴다. 서울 전체가 압축 110KB 쯤이라 나눌 까닭도 없다)
#   원자료 = Copernicus DEM GLO-30 (AWS 공개 버킷 copernicus-dem-30m · Copernicus_DSM_COG_10_N37_00_E126_00_DEM 과 E127) → 저장소 밖 07_API키/out/dem/
#   왜 100m 칸인가: 30m 자료는 건물 꼭대기가 섞인 겉높이라 도심에서 그대로 쓰면 땅이 울퉁불퉁하다. 둘레 150m 에서 낮은 쪽 값만 남겨 펴면 실제로 알 수 있는 것은 100m 칸쯤이다.
#     국토지리정보원 보안관리규정 별표1 이 「90m 보다 정밀하고 3차원 좌표가 든 3차원 공간정보」를 공개제한으로 적고 있어(국내 기관 자료의 기준) 그보다 성기게 낸다.
#   py -3.12 -X utf8 tools/sky/elv-bake.py <DEM 폴더> → data/sky/elv/seoul.json + index.json
#   필요한 것: numpy scipy rasterio
import json, os, sys, glob, time
import numpy as np, rasterio
from rasterio.merge import merge
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy import ndimage as nd
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, 'data', 'sky', 'elv')
BOX = (126.66, 37.34, 127.30, 37.79)                     # 읽는 상자(둘레 성긴 칸까지)
GU = {'seoul': {'name': '서울', 'box': [126.752, 37.417, 127.196, 37.713]}}   # 서울 경계 + 둘레 1km
KX, KY, FINE, WIDE, STEP = 88800, 111000, 100, 500, 0.5
CREDIT = 'produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.'

def surface(folder):
    fs = sorted(glob.glob(os.path.join(folder, '*.tif'))); S = [rasterio.open(f) for f in fs]
    if not S: sys.exit('DEM 파일(.tif)이 없다: ' + folder)
    a, t = merge(S, bounds=BOX); return a[0].astype('float64'), t

def cover(shape, t):   # 칸마다 건물이 덮은 몫(지도 건물 조각 bld6 + sky/bld)
    P = []
    for f in glob.glob(os.path.join(ROOT, 'data', 'sky', 'bld', '*_*.json')):
        for b in json.load(open(f, encoding='utf-8'))['b']:
            c = np.cumsum(np.array(b[2:]).reshape(-1, 2), 0) / 2; r = [[(x - 2438) / KX + 127.0077, 37.4917 - (z - 1743) / KY] for x, z in c.tolist()]
            P.append(({'type': 'Polygon', 'coordinates': [r + [r[0]]]}, 1))
    for f in glob.glob(os.path.join(ROOT, 'data', 'maps', 'bld6', 'c', '*.json')):
        for b in json.load(open(f, encoding='utf-8'))['buildings']:
            r = [[(x - 2438) / KX + 127.0077, 37.4917 - (z - 1743) / KY] for x, z in b['p']]
            if len(r) > 2: P.append(({'type': 'Polygon', 'coordinates': [r + [r[0]]]}, 1))
    k = 4; m = rasterize(P, out_shape=(shape[0] * k, shape[1] * k), transform=from_origin(t.c, t.f, t.a / k, -t.e / k), dtype='uint8')
    return m.reshape(shape[0], k, shape[1], k).mean((1, 3))

def ground(a, cov, t):
    px, py = t.a * KX, -t.e * KY
    low = nd.percentile_filter(a, 20, size=7); gy, gx = np.gradient(nd.gaussian_filter(low, 3), py, px); s = np.hypot(gx, gy)
    near = nd.maximum_filter(nd.uniform_filter(cov, 3), 5)
    hill = nd.gaussian_filter(np.clip((s - .10) / .08, 0, 1) * np.clip(1 - near / .06, 0, 1), 1.5)   # 건물이 거의 없고 가파른 곳 = 산 → 겉높이 그대로(나무 높이가 섞인다)
    city = nd.gaussian_filter(nd.percentile_filter(a, 25, size=5), 2.2)                              # 그 밖 = 둘레 150m 의 낮은 쪽 값을 편다
    return city * (1 - hill) + nd.gaussian_filter(a, 1.2) * hill

def grid(g, t, box, m):   # 미터 칸으로 평균 내어 다시 뜬다(칸 가운데 값)
    w, h = int(round((box[2] - box[0]) * KX / m)), int(round((box[3] - box[1]) * KY / m)); dx, dy = (box[2] - box[0]) / w, (box[3] - box[1]) / h
    k = max(1, int(round(m / 30))); f = nd.uniform_filter(g, k); lo = box[0] + (np.arange(w) + .5) * dx; la = box[3] - (np.arange(h) + .5) * dy; LO, LA = np.meshgrid(lo, la)
    z = nd.map_coordinates(f, [(t.f - LA) / -t.e - .5, (LO - t.c) / t.a - .5], order=1, mode='nearest'); q = np.maximum(0, np.round(z / STEP)).astype(int)
    d = q.copy(); d[:, 1:] = q[:, 1:] - q[:, :-1]; d[1:, 0] = q[1:, 0] - q[:-1, 0]
    return {'box': box, 'w': w, 'h': h, 'm': m, 'd': d.ravel().tolist()}, q * STEP

def main():
    a, t = surface(sys.argv[1]); g = ground(a, cover(a.shape, t), t); os.makedirs(OUT, exist_ok=True); ix = []
    for k, v in GU.items():
        fine, q = grid(g, t, v['box'], FINE); wide, _ = grid(g, t, list(BOX), WIDE)
        doc = {'schema': 'tg-sky-elv/1', 'name': v['name'], 'made': time.strftime('%Y-%m-%d'), 'source': 'Copernicus DEM GLO-30 (30m 겉높이)', 'credit': CREDIT,
               'liability': 'The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.',
               'fields': 'fine 서울과 둘레 1km · 100m 칸 / wide 더 먼 둘레 · 500m 칸(산줄기가 끊겨 보이지 않게). box [서, 남, 동, 북] · w·h 칸 수 · d 북서쪽부터 줄마다, step m 단위. 줄 첫 값은 윗줄 첫 값과의 차이, 나머지는 왼쪽 값과의 차이',
               'note': '땅 높이는 어림이다. 30m 겉높이에서 건물 둘레의 낮은 쪽 값을 골라 폈다. 지하차도·고가·다리·축대는 나오지 않는다. 산은 나무 높이가 섞인다. 침수나 경사를 판단하는 측량값이 아니다', 'step': STEP, 'fine': fine, 'wide': wide}
        p = os.path.join(OUT, k + '.json'); json.dump(doc, open(p, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
        ix.append({'k': k, 'name': v['name'], 'box': v['box'], 'bytes': os.path.getsize(p)}); print(v['name'], fine['w'], 'x', fine['h'], '낮은 곳', q.min(), '높은 곳', q.max(), os.path.getsize(p), 'bytes')
    json.dump({'schema': 'tg-sky-elv-index/1', 'source': 'Copernicus DEM GLO-30', 'note': '단추를 켤 때 지금 보는 자리가 든 장만 받는다(지금은 서울 한 장)', 'gu': ix}, open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))

if __name__ == '__main__': main()
