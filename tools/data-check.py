# -*- coding: utf-8 -*-
# 데이터 갱신 점검 — Claude Code 세션이 열릴 때(SessionStart 훅) 돈다. 통신 0 · 2초 안.
# 소유자 지시(2026-10-04): 「클로드코드를 켜면 자동으로 찾아서 수정·보완·입력·삭제가 되도록」
# 하는 일: 데이터 압축지도 자료 파일마다 마지막 커밋 날짜를 보고, 다시 굽는 주기를 넘긴 것을 목록으로 낸다.
#          이 출력은 세션 문맥에 들어가고, 그 세션의 Claude 가 목록대로 다시 굽고 검증해 커밋한다(MAP2D.md §6·§8).
# 키·자료 값은 읽지 않는다(파일 날짜만 본다).
import datetime, json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KB = os.path.dirname(ROOT)
# [파일, 주기(일), 다시 굽는 법(auto = 키만 있으면 혼자 돈다 / hand = 사람·브라우저 단계가 있다), 명령·절차]
SETS = [
    ['data/ltrade-progress.json', 1, 'auto', '🏷 토지·공장창고 실거래 전국 이어 받기(소유자 2026-11-16 「서울 경기 인천 순으로 전국」) — **받기는 PC 예약 작업 datamap_ltrade(매일 06:20 · 07_API키/RUN_ltrade.bat · 기록 07_API키/out/ltrade/_run.log)가 한다 · 세션은 또 돌리지 않는다**: `py -3.12 -X utf8 tools/region/ltrade-run.py prog`(진행표만 다시 씀 · 1초) → 바뀐 data/ltrade-progress.json·data/regions.json 만 `git commit -- <경로>` · _run.log 가 이틀 넘게 조용할 때만 `ltrade-run.py` 를 직접(429 로 멈추면 정상) · 마감 = 07_API키/jobs/jobs.json 의 ltrade end(지나면 이 줄은 저절로 안 뜬다)'],
    ['data/nowcast.json', 7, 'auto', '🔮 30분 뒤 막힘 어림(지도 보라 점선) — 쌓인 ITS 실측(07_API키/out/livespd)이 늘면 `py -3.12 -X utf8 tools/sim/nowcast.py`(성적 nowcast-score.json · 짝수 날 판정이 「그대로」보다 나은지 먼저 확인) → `py -3.12 -X utf8 tools/sim/nowcast.py --bake`(지도 자료) → pagecheck map 「🔮」 → 두 파일 함께 커밋'],
    ['data/rally-hist-seoul.json', 31, 'auto', '서울 주요 집회 달마다(2021~) — `py -3.12 -X utf8 tools/region/rallyhist-bake.py`(새 글만 받고 다시 묶음)'],
    ['data/rally-sdc.json', 365, 'auto', '집회 전국·청 해마다 — 공공데이터포털 파일 새 해(대개 봄)면 07_API키/out/dg/<번호> 를 지우고 dgfile.py 로 다시 받은 뒤 `py -3.12 -X utf8 tools/region/rallysdc-bake.py`'],
    ['data/police-func.json', 120, 'auto', '경찰 기능별 지표(동·시군구·경찰서) — 상가업소(storecls)·주민·외국인·학령·TAAS·police-staff 를 다시 구우면 `py -3.12 -X utf8 tools/region/policefunc-bake.py` → policeidx-bake.py'],
    ['data/police-staff.json', 120, 'auto', '경찰 통계 모음(KOSIS) — 경찰청 범죄통계 새 해(대개 다음 해 봄)·분기(분기마다)가 나오면 07_API키/out/policestaff/ 의 그 표 json 을 지우고 `py -3.12 -X utf8 tools/region/policestaff-bake.py` → policeidx-bake.py · 보도 숫자는 tools/region/police-press.json 에 원문 대조한 것만 덧붙인다'],
    ['data/npa-stats.json', 90, 'auto', '경찰청 누리집 경찰통계자료 표 — `py -3.12 -X utf8 tools/region/npastat-bake.py`(표가 바뀌면 카드의 표 이름 찾기 npaT 를 확인)'],
    ['data/police-index.json', 365, 'auto', '경찰서·시도청 지표표(사건 ÷ 주민·학생·자동차·주행·넓이·길·가게) — police-card · acc-rate-police · dui-catch-st · call112 · police-stats · dong-kidage · gu-tax 가운데 하나라도 다시 구우면 `py -3.12 -X utf8 tools/region/policeidx-bake.py`'],
    ['data/acc-rate-police.json', 365, 'auto', '경찰서별 사고 비율(주민·자동차·넓이·길·주행거리) — KOSIS 교통안전공단 시군구 주행거리 새 해(대개 다음 해 여름)가 나오면 accrate-bake.py 의 YEAR 를 올리고(2023 대조도 한 해 올림) `py -3.12 -X utf8 tools/region/accrate-bake.py` · police-card(사고·주민)를 다시 구웠을 때도 다시 · 표준노드링크 새 판이면 07_API키/out/accrate/road_dong.json 을 지우고 다시'],
    ['data/runaway-sido.json', 365, 'auto', '가출·실종 신고(시도경찰청 · 해마다 · 대개 5~9월에 지난해 줄이 올라옴) — 열두 파일을 `tools/region/dgfile.py <번호>` 로 다시 받고(번호는 runaway-bake.py 머리말) `py -3.12 -X utf8 tools/region/runaway-bake.py` → ai-guide-bake → 커밋 · 일곱 청(서울·인천·대전·세종·경기남부·경기북부·경남)이 새로 내면 SRC 에 더한다 · 정보공개청구(경찰서별) 회신이 오면 시군구로 바꾼다'],
    ['data/rone-shop.json', 92, 'auto', '상가·오피스 임대료·공실률·수익률(한국부동산원 R-ONE 임대동향 · 분기 · 전국 표본 상권) — 분기 공표 뒤(대개 다음 분기 둘째 달) `py -3.12 -X utf8 tools/region/roneshop-bake.py fetch`(rone-shop.json + data/r/rent.json 같이) → ai-guide-bake → guide-bake → 커밋 · 새 상권이 생기면 자리 찾기 결과(역·행정동·장소 검색)를 눈으로 확인'],
    ['data/onto-loop-hist.json', 3, 'auto', '지난 고리 막힘 실측(엮임 보기 고리 칸) — 속도 기록이 쌓인 만큼 `py -3.12 -X utf8 tools/onto/loop-hist.py` → 커밋(link.js 는 안 고쳐도 됨) · 후보 찾기 tools/onto/loop-find.py 는 저장소 밖 07_API키/out/onto_logs 에만'],
    ['data/spd-normal-six/index.json', 31, 'auto', '평소 속도 여섯 구(tg-spd-normal-index/1 + 구별 16장 · 가르고가 길이 지나는 구만 읽음) — 서초 판과 같이 굽는다: `py -3.12 -X utf8 tools/signal/spdnormal-bake.py` 다음 `… spdnormal-bake.py six` → 커밋'],
    ['data/spd-normal-seocho.json', 31, 'auto', '평소 속도 서초(tg-spd-normal/1 · 11-08 판 = 월~목 16·금 4·토 4·일 5날 → 네 갈래 모두 잠정 끝 · 주기 31일 · 10-18 첫 판 = 월~목 4날·금 1·토 1·일 2 → 금·토·일 갈래는 잠정) — 이레마다 `py -3.12 -X utf8 tools/signal/spdnormal-bake.py` 다음 `… spdnormal-bake.py six`(둘 다 · 가르고는 여섯 구 판 data/spd-normal-six/ 를 읽고 업무·예비로 서초 판을 읽는다 — 날 수가 어긋나지 않게)(07_API키/out/livespd 가 쌓인 만큼) → ai-guide-bake → 커밋(data/spd-normal-six 도 같이) · 네 갈래 모두 3날 넘으면(provisional 모두 False) 주기를 31일로 · 카카오 결과는 쓰지 않는다(RULE-NAV-4)'],
    ['data/cctv-utic-seoul.json', 7, 'auto', '교차로 CCTV 목록(UTIC · 서울 TOPIS) — `py -3.12 -X utf8 tools/region/utic-cctv-bake.py fetch` → `build --publish`(이 PC IP 에서만 · **하루 1번 넘게 부르지 않는다** — 1초 5회면 IP 차단) → 커밋 · 출처 「경찰청 도시교통정보센터(UTIC)」 표기 유지'],
    ['data/live-spd-filler.json', 7, 'auto', 'ITS 통행속도 채움 값 링크(2026-11-10 · 새벽에도 제한의 60% 아래로 내내 같은 숫자 = 실측 없을 때 내는 고정 값 · 가르고가 올림픽대로를 피하던 까닭) — `py -3.12 -X utf8 tools/signal/livefiller-bake.py`(07_API키/out/livespd 최근 14일 · 1분 안쪽) → 커밋 · livespd-bake.py 가 다음 받기부터 그 값을 뺀다 · 줄 수가 크게 늘면(지금 144줄 22km) MAP2D 에 한 줄'],
    ['data/eta-cal.json', 7, 'auto', '막힘 배율(ITS 실측 · 2026-10-15 첫 판 5일치 · 토요일 칸 빔) — `py -3.12 -X utf8 tools/signal/etacal-its.py --bake`(07_API키/out/livespd 가 쌓인 만큼 · 1분) → ai-guide-bake → 커밋 · 배율이 크게 바뀌면 MAP2D 에 한 줄'],
    ['data/station-events.json', 1, 'auto', '역 둘레 큰 행사(공연 끝·집회 · 가르고 「열차 안 신고」 혼잡 가산) — rally-seoul 다음에 `py -3.12 -X utf8 tools/region/stnevent-bake.py`(1초) → ai-guide-bake → 커밋'],
    ['data/rally-seoul.json', 1, 'auto', '서울경찰청 「오늘의 주요집회」 날마다(전날 올라옴) — `py -3.12 -X utf8 tools/region/rally-bake.py`(새 글만 받음 · 지난 90일 · 자리 = 지하철 출입구·브이월드 장소 검색·동 가운데 · 끝에서 data/rally-seocho.ics 도 굽는다) → ai-guide-bake → 커밋'],
    ['../07_API키/out/onto/onto-reach-seocho.json', 14, 'manual', '🧩 온톨로지 도착(지구대·파출소 → 교차로 초 · **비공개** 07_API키/out/onto — 공개 저장소에 두지 않는다) — 평소 속도(spd-normal)가 쌓이면 다시: `py -3.12 -X utf8 tools/onto/reach-bake.py` · `… six` → ontology-core/build.py(서초·--area six · 비공개 전체 판은 ontology-core/data/private/) → 07_API키 backup.bat'],
    ['data/onto-events.json', 1, 'auto', '🧩 온톨로지 사건(집회·공연·침수·돌발) — rally-bake.py 끝에서 evt-bake → ontology-core/build.py(서초) 로 같이 굽는다 · 돌발은 07_API키/out/liveacc·utic/ims 받은 기록 · 여섯 구 코어는 손으로 `py -3.12 -X utf8 ontology-core/build.py --area six` → 커밋'],
    ['data/decide-seocho.json', 1, 'auto', '🧭 오늘의 결정 — 서초 한 장 + 여섯 구 data/decide/<구>.json·index.json(2026-11-07 · 커밋할 때 data/decide 도 같이) — rally-bake.py 끝에서 같이 굽는다(집회·공연 날짜) · 따로 굽기 `py -3.12 -X utf8 tools/onto/decide-bake.py` · ontology-core·침수·음주 자료를 다시 구우면 같이 다시 → 커밋'],
    ['data/r/41111/lamp.json', 183, 'hand', '경기데이터드림 시트 다시 받기(regionwork/ggsheet.py) → `tools/region/gg-life-bake.py`(AED·화장실·주차장·충전소·응급·축제·보안등)'],
    ['data/r/11680/fac.json', 365, 'auto', 'KOSIS 서울 동별 사업체(해마다 새 해) — `tools/region/biz10-bake.py fetch` → `build`(fac-bake 다음)'],
    ['data/r/11650/itscctv.json', 30, 'auto', 'ITS CCTV 목록(영상 주소) — `tools/region/itscctv-bake.py fetch` → `build`(ITS 2건) · 지도에서 영상이 안 열리면 더 자주'],
    ['data/biz-rates.json', 365, 'hand', '해마다 1월 — 최저임금·4대보험·산재·카드 우대수수료·기준금리 고시를 확인해 data/biz-rates.json 을 고친다'],
    ['data/biz-krei.json', 365, 'hand', '농식품부 「외식업체 경영실태 조사 통계보고서」 새 해 PDF → `tools/region/krei-bake.py <pdf>`(표 번호가 바뀌었는지 먼저 본다)'],
    ['data/biz-bench.json', 365, 'auto', 'KOSIS 소상공인실태조사 새 해 → `tools/region/sbiz-bake.py fetch` → `build`'],
    ['data/r/11650/dongw.json', 92, 'auto', '`tools/region/dongw-bake.py fetch` → `build`(서울 아파트·직장인구-행정동 분기)'],
    ['data/gu-tax.json', 365, 'auto', '`tools/region/guTax-bake.py`(국세통계 새 해)'],
    ['data/gu-proptax.json', 365, 'auto', '시·군·구 실제 재산세(행안부 지방세통계 · KOSIS 110 · 해마다 가을에 전년도분) — `py -3.12 -X utf8 tools/region/lofin-bake.py list R_18 R_18` → 07_API키/out/lofin 의 표 파일을 지우고 `fetch` → `build`'],
    ['data/police-card.json', 92, 'auto', '경찰서·기관 카드 묶음 — police.json·juris.json·profile.json 을 다시 구운 뒤 `tools/region/polcard-bake.py` · `agcard-bake.py` · 소방서·주민센터 새 파일은 `dgfile.py 15048243`·`15065056`·`15059715` → `agpts-bake.py`'],
    ['data/ai.json', 14, 'auto', '🤖 AI 길잡이(자료 목록·열쇠·읽는 차례) — 자료 파일을 더하거나 다시 구운 뒤 `py -3.12 -X utf8 tools/region/ai-guide-bake.py`(새로 받는 것 없음 · 1초) → 커밋'],
    ['data/ptax-dong.json', 365, 'auto', '동별 주택 보유세 범위(추정) — hp.json(공동주택 공시가격 새 해)이나 data/tax-rules.json 재산세·종부세 공제 규칙이 바뀌면 `py -3.12 -X utf8 tools/region/ptax-bake.py`'],
    ['data/r/41111/ggdong.json', 183, 'hand', '경기데이터드림 카드매출_행정동·유동인구 요일별 행정동 새 달 확인 → `tools/region/gg-dong-bake.py fetch` → `build`(빠짐없이 담긴 달만 MONTHS 에)'],
    ['data/cpi.json', 31, 'auto', '`tools/region/cpi-bake.py`(소비자물가 다음 달)'],
    ['data/area-ref.json', 92, 'auto', '`tools/region/ref-bake.py`(dong·jgg 다시 구운 뒤)'],
    ['data/airkorea-stations.json', 365, 'auto', '에어코리아 측정소 자리 — `tools/region/airkorea-bake.py fetch` → `build`(504 가 나면 다시)'],
    ['data/r/11650/live250.json', 31, 'auto', '서울 250m 생활인구 — `tools/region/live250-bake.py` 의 DAYS 를 최근 평범한 한 주(명절·연휴 피함)로 바꾸고 `fetch` → `build` → **`tools/region/dong-live250.py`(동 카드 시간대 생활인구를 이 격자로 다시 묶음 · 2026-11-08~ · 서울시 행정동 생활인구는 07-31 생산 끝)** · ⚠ 지난 달은 달 묶음(seq=YYMM)만 남는다 — 받아서 날마다 zip 으로 풀어 두면 fetch 가 건너뜀(11-08 10-19~25) → `publish-data.py push 11`'],
    ['data/r/11650/rtms.json', 31, 'auto', '상업업무용 매매 실거래 — `tools/region/rtms-bake.py` 의 END 를 지난달로 올리고 `fetch`(새 달·새 지번 좌표만 받음) → `build`'],
    ['data/foreign.json', 365, 'auto', '외국인 — 행안부 외국인주민(해마다 11월 1일 · 다음 해 말 공표) · 법무부 등록외국인(연말) → `tools/region/foreign-bake.py` → `tools/region/foreign-detail.py`'],
    ['data/police.json', 183, 'auto', '경찰 관할·지구대 — 별표2 개정(직제 시행규칙)·지구대 주소 새 판(공공데이터포털 15077036) → 13_관할경계 다시 맞춤 → `tools/region/police-bake.py`'],
    ['data/base/index.json', 182, 'auto', '전국 바탕 조각 — kr.pbf 새로 → `tools/map2d-build/tiles-bake.py`(5분) → `tools/map2d-build/sgg-bake.py` → `tools/region/publish-data.py tiles`'],
    ['data/r/11650/home.json', 31, 'auto', '주택 실거래 — 2026-10-18 지번 좌표 다 참(좌표 있음 2,861,120 · 없음 18,437 = 주소 변환이 못 찾은 것) → 주기 31일 · 새 달은 home-bake.py 의 END 를 올리고 `fetch <서비스>` 8개 동시 → `geo`(새 지번만) → `build` → profile-bake → `publish-data.py push <시도…>`'],
    ['data/home-gap.json', 31, 'auto', '📐 구마다 실거래 변화·공시 대비(v2.460.0) — **home-bake.py build 가 끝에서 저절로 다시 굽는다(v2.460.1)** → data/home-gap.json 을 같이 커밋 · 공시가격(hp-bake)만 다시 구웠을 때는 손으로 `py -3.12 -X utf8 tools/region/homegap-bake.py`(통신 없음 · 5초 · 구가 80% 미만이면 안 덮음) → `tools/check/pagecheck.py gap`(화면 셈과 같은지)'],
    ['data/r/11650/pts250.json', 92, 'auto', '점 자료 250m 칸 — 상가·안전·생활시설·정류장·사고 중 하나를 다시 구우면 `tools/region/pts250-bake.py`(3분)'],
    ['data/r/11650/taas250.json', 365, 'hand', 'TAAS 사고 250m — 앱 안 브라우저 TAAS GIS 화면에서 법정동 5자리 코드 × 해 × 등급으로 다시 모아(MAP2D.md v2.4.0 ⑧ · 새 해 자료가 열리면) 07_API키/out/region/taas250/raw_*.json → `tools/region/taas250-bake.py`'],
    ['data/r/11650/grid.json', 365, 'auto', '250m 격자 뼈대 — 행정동 경계(hjd)가 바뀌면 `tools/region/grid250.py`(약 5분) 다음 live250·rtms build'],
    ['data/b2a.json', 365, 'auto', '법정동→행정동 표 — 07_API키/out/b2a 를 비우고 `tools/region/b2a-bake.py`(브이월드 법정동 경계 · 행정구역 개편 때)'],
    ['data/r/11650/jcnm.json', 183, 'hand', 'itsl 과 같은 NODELINKDATA 새 판으로 `tools/region/jcnm-bake.py <풀어 둔 폴더> <판 날짜>`(교차로·도로 이름 · 1분)'],
    ['data/r/11650/itsl.json', 183, 'hand', 'its.go.kr 「전국표준노드링크」 새 판 NODELINKDATA.zip 받기(약 270MB · 공개) → 풀어서 `tools/region/itsl-bake.py <MOCT_LINK.shp> <판 날짜>`'],
    ['data/r/11650/jgg.json', 365, 'auto', '통계청 SGIS 새 해 집계구 통계 — `tools/region/sgis-bake.py` 의 YEAR 를 올리고 07_API키/out/sgis 를 비운 뒤 `fetch` → `build`(1,027동 · 약 1시간)'],
    ['data/r/11650/trdhl.json', 92, 'auto', '`py -3.12 -X utf8 tools/region/trdhl-bake.py fetch` → `build`(서울 골목상권 배후지 · 분기)'],
    ['data/r/41111/ggtrd.json', 92, 'hand', '경기데이터드림 발달·골목상권 영역(시트) + TBGGESTDEVALLSTM 새 분기 → `tools/region/gg-trdar-bake.py`'],
    ['data/live-seocho.json', 0.5, 'auto', '작업 스케줄러 「SEOUL-PATROL 실시간 지도 갱신」(3시간마다) — 멈췄으면 `py -3.12 tools/live-refresh.py`'],
    ['data/flow-seocho.json', 31, 'auto', '`py -3.12 -X utf8 tools/flow-bake.py flow`(교통카드 = bake_flow 의 YM 한 줄 · transit-bake 와 같은 달 · 그 달 날 수로 나눔 · 동 매출은 저절로 가장 최근 분기)'],
    ['data/pubdata-seocho.json', 365, 'human', '옛 묶음(09-28 · 생활인구·음주다발·위험지역·지하철·버스·병의원 등) — 굽는 `perl tools/map2d-build/build_pub.pl` 은 그때 임시 폴더 원자료(lp.txt 등 · 이 PC 에 없음)를 읽고 출력도 옛 traffic-game/data 로 간다 · 행정동 생활인구는 2026-07-31 생산 끝(live250 으로 바뀜) → 2026-11-08 다시 굽지 않고 묶어 둠 · 2026-11-08 지도 세션 판단: 버스·지하철은 자리만 쓰고 시간대 값은 flow-seocho(10월) · 병원은 지도에 hira(심평원)가 따로 있음 · 음주다발·위험지역은 해마다 · 시설은 OSM · 행정동 생활인구는 생산 끝 → 동 카드는 dong-live250.py 가 live250 으로 묶음(이 묶음의 livepop 칸은 지도가 안 씀 — 서초 동도 r/11650/dong.json 을 읽는다) → **「seoul」 칸(주차·무더위·한파쉼터·따릉이·병의원·약국)만 `py -3.12 -X utf8 tools/region/pub-seoul-refresh.py`(6초 · 키 seoul · 종전의 절반 아래면 그 갈래 안 바꿈)** — 한파쉼터는 겨울 앞(11월)·무더위쉼터는 여름 앞(5~6월)에'],
    ['data/events-seocho.json', 31, 'auto', '서울시 문화행사 OA-15486 — `py -3.12 -X utf8 tools/region/culture-bake.py`(서초 + 서초 쪽 한강공원 · 오늘 뒤 끝나는 것 · 집회 칸은 그대로 — 지도는 rally-seoul 을 먼저 씀) → ai-guide-bake → 커밋'],
    ['data/trend-seocho.json', 92, 'auto', '`py -3.12 tools/trend-bake.py`(새 분기 매출 · 해마다 6월 지하철)'],
    ['data/trdar-seocho.json', 92, 'hand', '상권 영역 shp(OA-15560) 받은 뒤 `py -3.12 tools/trdar-bake.py <shp>` — 새 분기(STDR_YYQU_CD)가 나왔는지 먼저 본다 · ⚠ 구운 뒤 `tools/region/q3-fix.py`(분기 합계 → 한 달 평균)'],
    ['data/stores-seocho.json', 92, 'auto', '소상공인 상가정보 storeListInDong(키 data_go_kr · CLAUDE.md v0.10.65)'],
    ['data/pop-seocho.json', 92, 'hand', '행안부 주민등록 인구(jumin.mois.go.kr POST · CLAUDE.md v0.10.26)'],
    ['data/traffic-vol-seocho.json', 92, 'auto', '서울시 VolInfo `…/VolInfo/1/40/{지점}/{YYYYMMDD}/{HH}/`(CLAUDE.md v0.10.44)'],
    ['data/safety-seocho.json', 182, 'auto', '`py -3.12 tools/safety-bake.py`'],
    ['data/base/index.json', 182, 'auto', 'Geofabrik south-korea-latest.osm.pbf 를 C:/Users/knpth/osmwork/kr.pbf 로 받고(영문 경로) → `py -3.12 -X utf8 tools/map2d-build/tiles-bake.py`(2분) → `tools/map2d-build/sgg-bake.py`'],
    ['data/cameras-seocho.json', 182, 'auto', '전국무인교통단속카메라표준데이터(키 data_go_kr)'],
    ['data/schoolzone-seocho.json', 182, 'auto', '전국어린이보호구역표준데이터 tn_pubr_public_child_prtc_zn_api(키 data_go_kr)'],
    ['data/tgis-seocho.json', 365, 'hand', '서울시 T-GIS A008_P(소유자가 받아 둔 shp) → `perl tools/map2d-build/tgis.pl`'],
    ['data/police-seocho.json', 365, 'hand', '경찰청 지구대·파출소·치안센터 주소 CSV(data.go.kr 15077036·15076962 — 해마다 12월 말 기준) → police_*.pl'],
    ['data/hot10-seocho.json', 365, 'auto', '도로교통공단 다발지 OpenAPI(키 koroad · MAP2D.md §7) — 새 해가 나왔는지'],
    ['data/taas10-seocho.json', 365, 'hand', 'TAAS GIS — 브라우저 안 절차(MAP2D.md §8 ⑧) · 새 해(2026) 자료가 열리면'],
    ['data/season-seocho.json', 182, 'auto', '침수흔적도(OA-15636 · 해마다 봄에 전년분)·제설함·열선·전진기지 다시 받기 → `py -3.12 -X utf8 tools/season-bake.py`(받는 법은 파일 머리 주석)'],
    ['data/pedbtn-seocho.json', 182, 'auto', '서울 API trafficSafetyA077PInfo(OA-15545) → 07_API키/out/season/ped_button.json → `py -3.12 -X utf8 tools/pedbtn-bake.py`'],
    ['data/enforce-seocho.json', 365, 'hand', '경찰청 서울특별시경찰청_경찰서별 교통법규 위반 단속 수(공공데이터포털 15097296 · 해마다 새 해 파일)'],
    ['data/police-stats.json', 365, 'hand', '공공데이터포털 15097296(단속)·15114082(112 출동)·15054738(5대 범죄)·15114084(지역경찰)·15126908(경기남부 범죄) 새 해 파일 → 07_API키/단속통계_20260929/seoul_years 집계 → `py -3.12 -X utf8 tools/map2d-build/police-stats-bake.py`'],
    ['data/heritage-seocho.json', 365, 'auto', '국가유산청 목록 OpenAPI(키 없음)'],
    ['data/r/biz/index.json', 92, 'auto', '서울 상권 1,650곳(매출 분기 · 1년 전 · 점포 · 유동·직장·상주 · 변화지표) — 07_API키/out/region/trdar_* 를 지우고 `py -3.12 -X utf8 tools/region/trdar-bake.py fetch` → `build`(dong-bake build 뒤에 — r/index.json 에 상권 바이트를 더한다) → ⚠ `tools/region/q3-fix.py`(분기 합계 → 한 달 평균) → `profile-bake.py 11`'],
    ['data/r/stores-index.json', 92, 'auto', '서울 상가 점포(소상공인 상가정보 · 분기마다 기준 연월 갱신) — 07_API키/out/region/stores_* 를 지우고 `py -3.12 -X utf8 tools/region/store-bake.py fetch` → `build`(dong·trdar build 뒤에)'],
    ['data/r/rent.json', 92, 'hand', '한국부동산원 임대동향(R-ONE 화면 「임대동향 지역별 임대료·공실률(2024년3분기~)」 5개 표 — CLAUDE.md v0.10.93 받는 법) → `py -3.12 -X utf8 tools/region/rent-bake.py`'],
    ['data/r/11680/transit.json', 31, 'auto', '서울 버스·지하철 승하차(다음 달 교통카드 CSV·CardSubwayTime) — 새 달 CSV 를 열린데이터광장 OA-12913 에서 받고(POST infId·seq·infSeq=3) transit-bake.py 의 YM 한 줄을 새 달로(11-08 10월) → `publish-data.py push 11` · `py -3.12 -X utf8 tools/region/transit-bake.py`'],
    ['data/r/11680/safety.json', 182, 'auto', '서울 단속 카메라·어린이보호구역·생활안전 시설 — 07_API키/out/region/safe_* 를 지우고 `py -3.12 -X utf8 tools/region/safety-bake.py fetch` → `build`'],
    ['data/r/11680/taas10.json', 365, 'hand', 'TAAS 사고 서울 25개 구 — TAAS GIS 화면 안에서 모으기(CLAUDE.md v0.10.96 절차) → 07_API키/out/region/taas10_raw.json → `py -3.12 -X utf8 tools/region/taas10-bake.py` · 새 해(2026) 자료가 열리면'],
    ['data/r/11560/season.json', 182, 'auto', '서울 계절 위험(침수흔적도 봄마다 전년분 · 제설함 · 열선) — tools/season-bake.py 와 같은 원자료를 다시 받은 뒤 `py -3.12 -X utf8 tools/region/season-bake.py`(바탕 조각 data/base/t 길을 쓴다)'],
    ['data/r/11680/fac.json', 92, 'auto', '동 현황 보강(남녀 · 어린이집·유치원 해마다 · 경로당 · 입시학원 · 상권변화지표 · 점포 추이) — 07_API키/out/region/fac 의 받은 것을 지우고 `py -3.12 -X utf8 tools/region/fac-fetch.py` → (dong-bake fetch 로 jumin_<월>g) → `tools/region/fac-bake.py` · 경로당 자리는 osmwork/addr_scan.py(OSM 도로명주소)'],
    ['data/r/41591/fac.json', 92, 'auto', '경기 동 현황 — 경기 어린이집 ChildHouse·유치원 Kndrgrschoolstus(`tools/region/gg-fac-fetch.py` · ggfac 파일 지우고) · 경기 카드 매출 TB25BPTCARDDONGM(`tools/region/gg-card-fetch.py` · ggcard 폴더 비우고) · 학교·관공서·경로당 OSM(`edu_scan.py`·`gov_scan.py` — pbf 새로 받으면) → `tools/region/fac-bake.py`'],
    ['data/r/11680/jct.json', 365, 'auto', '교차로별 사고 10년 — 사고 10년(taas10) 또는 바탕 조각 교차로가 바뀌면 `py -3.12 -X utf8 tools/region/jct-bake.py`'],
    ['data/r/11680/hot10.json', 365, 'auto', '다발지 10년 서울·경기 — 새 공표 해가 나오면 `tools/region/hot10-bake.py fetch`(1개씩 · 동시 호출하면 막힘) → `build`'],
    # v2.99.0(2026-10-09) 이번 판들에서 생긴 자료
    ['data/esig/index.json', 365, 'auto', '📶 업종 조기 신호 — 인허가 개업·폐업(bizsv)이나 서울 상권분석 점포(storind)를 다시 구운 뒤 `py -3.12 -X utf8 tools/onto/esig-bake.py`(data/r 를 읽음 · 업종 사전을 고쳤으면 먼저 `tools/onto/inddict-bake.py`)'],
    ['data/venue-events-kopis.json', 31, 'auto', 'KOPIS 공연 일정 — 날마다 회차(day)는 받은 날 앞뒤 95일뿐이라 달마다 다시 받는다(안 받으면 석 달 뒤 지도·T-Book 의 🎭 공연 시각이 빈다) · `py -3.12 -X utf8 tools/region/kopis-bake.py fetch` → `build`(열쇠 keys.json kopis · 서울·경기·인천)'],
    ['data/mig-dong.json', 31, 'auto', '동별 전입·전출(행정안전부 지역별 인구이동 15108093 · 달마다 · 다음 달 중순쯤 나옴) — `07_API키/ppltnmove.py <새 달> <새 달>`(2026-11-10 · ps1 판은 새 달에서 resultCode 10) → `07_API키/mig_agg.py` → `py -3.12 -X utf8 tools/region/mig-bake.py "<자료 이름 (받은 날)>"` · 지금 서초·강남만(전국은 받는 방식부터)'],
    ['data/redev.json', 31, 'hand', '입주 예정 단지(손 목록 · 출처·checked) — 새 입주 예정(고시·국토부 15160169·언론)을 더하고, 주민 기준월보다 앞이 된 단지는 add=false 로'],
    ['data/home-ref.json', 92, 'auto', '시도·시군구 집값 기준표 — 실거래(home.json)를 다시 구운 뒤 `py -3.12 -X utf8 tools/region/homeref-bake.py`'],
    ['data/ind-age.json', 92, 'auto', '업종×나이 카드 비중(서울 추정매출 분기) — `py -3.12 -X utf8 tools/region/indage-bake.py`'],
    ['data/popproj.json', 365, 'hand', '통계청 시군구 장래인구추계(KOSIS DT_1BPB002E · 몇 해에 한 번 새 기준) — 새 기준이 공표됐는지 확인 → 다시 굽고 `ppProject` 기준 해(2026·2036) 확인'],
    ['data/r/index.json', 92, 'auto', '서울 25개 구 행정동(주민 연령 매월 · 상권 매출 분기 · 생활인구 월 파일) — 07_API키/out/region 의 받은 것을 지우거나 JUMIN_YM·LOCAL_PEOPLE 달을 올리고 `py -3.12 -X utf8 tools/region/dong-bake.py fetch` → `build`'],
]

# 작업 대장(07_API키/jobs/jobs.json · 2026-11-16 형님 「수집 작업을 한곳에서 · 마감일이 되면 스스로 정리」) — 마감이 지난 작업의 점검 줄은 띄우지 않는다(세션이 다시 켜지 않게)
JOBOF = {'data/ltrade-progress.json': 'ltrade'}
def job_ended(path):
    try:
        jid = JOBOF.get(path)
        if not jid: return False
        jobs = json.load(open(os.path.join(KB, '07_API키', 'jobs', 'jobs.json'), encoding='utf-8-sig'))['jobs']
        end = [j.get('end') for j in jobs if j.get('id') == jid]
        return bool(end and end[0] and datetime.date.today().isoformat() > end[0])
    except Exception: return False

def last_commit(path):
    try:
        # 지금 git 이 안 들고 있는 파일(data/r/ 는 v2.6.0 부터 권역 저장소로 나가 git 밖)은 옛 커밋 날짜가 아니라 구운 시각(파일 시각)으로 본다
        tracked = subprocess.run(['git', '-C', ROOT, 'ls-files', '--', path], capture_output=True, text=True, timeout=5).stdout.strip()
        out = subprocess.run(['git', '-C', ROOT, 'log', '-1', '--format=%cI', '--', path], capture_output=True, text=True, timeout=5).stdout.strip() if tracked else ''
        if out: return datetime.datetime.fromisoformat(out)
    except Exception: pass
    p = os.path.join(ROOT, path)
    if os.path.exists(p): return datetime.datetime.fromtimestamp(os.path.getmtime(p)).astimezone()
    return None

# v2.99.0 날짜가 정해진 일 — 기한 DUE_SOON 일 앞부터 알린다 [날짜, 누가(형님/코워크/Claude), 할 일]
DATES = [
    ['2026-11-24', 'Claude', '🚦 T-Data 신호 하루치 파일(10382) — 새 날짜 받기 `py -3.12 -X utf8 tools/signal/tfile-bake.py get` → PowerShell robocopy /MOV 로 NAS datamap-raw/tdata_file(11-21 에 10-14~11-20 38개 30.5GB 옮김 · 보관 기간 모름) · 파일은 교차로마다 8분마다 1분 창이라 주기 읽기가 수집기와 71~87%만 맞아 운영 red 에는 안 넣음(tfile-bake red 는 TFILE_RED 시험 폴더만) · 여러 날 겹쳐 95% 넘기면 풀기 · 역사 API 가 실제로 끊기면(공지 11-15 종료 · 11-21 현재 받아짐) 그 몫을 Fusion 으로 · 형님 몫 = 미래첨단교통과 문의·계획값 원본(코워크_결과_신호_20261121.md)'],
    ['2026-11-06', 'Claude→형님', '🧭 오늘의 결정 2주 되돌아보기(시범 10-23 시작) — 형님 폰 지도 「📒 기록」 → CSV 복사를 받아 1순위가 아닌 곳을 고른 까닭을 모은다 · 쓸모 보이면 다음 차례 = 후보 카드에 「할 일 체크」(T-Book 원문 절차 그대로 · 후보 목록 ../14_팔란티어AIP/할일체크_후보.md) · 「시설 개선 건의」 입구 · 기록이 0이면 결정 넷 중 무엇이 안 쓰였는지 형님께 묻기'],
    ['2027-04-04', '코워크→형님', '브이월드 개발키 만료(2027-04-04) — 3월 초까지 운영키 전환 신청 · 바뀌면 각 기기 🔑 와 맛보기 중계 VW_KEY 다시 넣기'],
    ['2027-01-31', 'Claude', '해마다 1월 — data/biz-rates.json(최저임금·4대보험·카드 수수료·기준금리) · 세금 계산 요율(tax-rules.json) 새 해 고시 확인'],
    ['2027-05-31', 'Claude', '해마다 4~5월 — 공동주택·개별 공시가격 새 해(hp·jiga) · 침수흔적도 전년분(season)'],
    ['2027-10-08', 'Claude', '해마다 10월 초 — 학교알리미 공시 다시 받기(OpenAPI 는 최근 3년만 준다 — 07_API키/out/schoolinfo/fetch_api.py <시도> → tools/region/schoolraw-pack.py · 값·칸을 고치지 않는다) · 학교 달력(schoolcal-bake)도 새 학년도로'],
]
DUE_SOON = 60

def main():
    now = datetime.datetime.now().astimezone()
    for d, who, what in DATES:
        left = (datetime.date.fromisoformat(d) - now.date()).days
        if left <= DUE_SOON: print('⏰ ' + ('기한 지남 ' + str(-left) + '일' if left < 0 else str(left) + '일 남음') + ' [' + who + '] ' + what)
    stale, missing = [], []
    for f, days, kind, how in SETS:
        if job_ended(f): continue
        t = last_commit(f)
        if t is None: missing.append(f); continue
        age = (now - t).total_seconds() / 86400
        if age > days: stale.append((f, age, days, kind, how))
    # 실시간 자동 갱신 기록(마지막 줄)
    log = os.path.join(KB, '07_API키', 'out', 'live-refresh.log'); last = ''
    try:
        with open(log, encoding='utf-8') as h: lines = [l.strip() for l in h if l.strip()]
        last = lines[-1] if lines else ''
    except Exception: pass
    if not stale and not missing:
        print('📋 데이터 압축지도 자료 점검(' + now.strftime('%Y-%m-%d %H:%M') + ') — 기한 지난 자료 없음.' + (' 실시간 갱신 마지막: ' + last if last else ''))
        return
    print('📋 데이터 압축지도 자료 점검(' + now.strftime('%Y-%m-%d %H:%M') + ') — 다시 굽는 주기를 넘긴 자료 ' + str(len(stale)) + '건')
    for f, age, days, kind, how in sorted(stale, key=lambda x: (x[3] != 'auto', -x[1] / x[2])):
        print('- [' + ('자동' if kind == 'auto' else '사람 단계') + '] ' + f + ' — 마지막 ' + (str(round(age * 24)) + '시간' if age < 2 else str(int(age)) + '일') + ' 전(주기 ' + (str(int(days * 24)) + '시간' if days < 1 else str(int(days)) + '일') + ') · ' + how)
    for f in missing: print('- [없음] ' + f)
    if last: print('실시간 갱신 마지막 기록: ' + last)
    print('소유자 지시(2026-10-04): 세션이 열리면 이 목록을 찾아 수정·보완·입력·삭제까지 한다 — 1차 출처에 새 자료가 있는지 먼저 확인하고(없으면 「새 자료 없음」으로 끝), '
          '[자동] 은 다시 굽고 [사람 단계] 는 할 수 있는 데까지 한 뒤 막힌 단계를 소유자에게 알린다. 굽은 뒤 map2d 브라우저 검사(콘솔 0 · 해당 층 카드) → 판올림 없이 「data:」 커밋·푸시 · CLAUDE.md 한 줄. '
          '키는 07_API키/keys.json 에서만 읽고 출력·커밋하지 않는다. 지어낸 값·개인정보 금지(MAP2D.md 원칙).')

if __name__ == '__main__':
    try: main()
    except Exception as e: print('📋 데이터 점검 실패: ' + str(e))
    sys.exit(0)
