# -*- coding: utf-8 -*-
# 데이터 압축지도 — 말로 묻기(MCP)를 클로드 데스크톱에 한 번에 넣는 꾸러미(.mcpb)로 묶는다. 저장소가 없는 컴퓨터에서도 돈다(자료는 공개 지도 주소에서 읽음).
#   py -3.12 -X utf8 tools/mcp/pack.py [내보낼 자리]   → datamap-<판>.mcpb  (저장소에는 올리지 않는다)
import json, os, re, sys, zipfile
H = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(H)); src = open(os.path.join(H, 'server.js'), encoding='utf-8').read()
ver = re.search(r"VERSION = '([\d.]+)'", src).group(1); out = os.path.join(sys.argv[1] if len(sys.argv) > 1 else H, 'datamap-%s.mcpb' % ver)
tools = [{'name': n, 'description': d} for n, d in re.findall(r"^tool\('(\w+)', '([^']+)'", src, re.M)]
man = {'manifest_version': '0.3', 'name': 'datamap', 'display_name': '데이터 압축지도', 'version': ver, 'description': '서울 교통·생활 공공데이터 지도에 말로 묻기(읽기만)',
       'long_description': '교차로 사고·신호·관할, 동네·역·상권, 지금 막힘을 지도 자료로 답한다. 자료를 읽기만 하고 아무것도 바꾸지 않는다. 답마다 출처와 지도 주소를 붙인다.', 'author': {'name': '340patrolman'}, 'icon': 'icon.png',
       'server': {'type': 'node', 'entry_point': 'server.js', 'mcp_config': {'command': 'node', 'args': ['${__dirname}/server.js'], 'env': {'DATAMAP_DIR': '${user_config.dir}', 'DATAMAP_SCOPE': '${user_config.scope}'}}},
       'user_config': {'dir': {'type': 'string', 'title': '지도 폴더(선택)', 'description': '컴퓨터에 datamap 폴더가 있으면 그 자리를 적는다. 비우면 공개 지도에서 읽는다', 'required': False, 'default': ''},
                       'scope': {'type': 'string', 'title': '범위', 'description': '비우면 형님용 · general 이라고 적으면 경찰청 UTIC 자료를 뺀 일반용', 'required': False, 'default': ''}},
       'tools': tools, 'compatibility': {'platforms': ['win32', 'darwin'], 'runtimes': {'node': '>=18.0.0'}}}
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('manifest.json', json.dumps(man, ensure_ascii=False, indent=1)); z.writestr('server.js', src); z.write(os.path.join(ROOT, 'ontology-core', 'query.js'), 'query.js'); z.write(os.path.join(ROOT, 'icon-map-512.png'), 'icon.png')
print(out, os.path.getsize(out), len(tools), '도구')
