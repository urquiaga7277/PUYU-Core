import json, sys, unittest, runpy, subprocess, tempfile
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'third_party/garua_engine/src'))
from garua.utils.puyu_csv import station_catalog, station_matches, official_csv
C=runpy.run_path(str(ROOT/'conector.py'))
class Response:
    def __init__(self,raw): self.raw=raw
    def __enter__(self): return self
    def __exit__(self,*a): pass
    def read(self,*a): return json.dumps(self.raw).encode()
class Tests(unittest.TestCase):
    def test_catalog_aliases_python_js(self):
        cat=station_catalog(); pairs=[]
        for st in cat:
            for code in {st.get('cod_ui'),st.get('cod_old')}-{None,'',st['cod']}:
                owners=[s for s in cat if code in {s.get(k) for k in ('cod','cod_ui','cod_old')}]
                pairs.append([st['cod'],code,st['nom'],len(owners)==1 and owners[0] is st])
        self.assertGreater(len(pairs),100)
        for a,b,n,expected in pairs: self.assertEqual(station_matches(a,b,n),expected,(a,b,n))
        script="const fs=require('fs'),S=require('./senamhi-csv');const t=fs.readFileSync('catalog.js','utf8');const c=JSON.parse(t.slice(t.indexOf('['),t.lastIndexOf(']')+1));const pairs=JSON.parse(fs.readFileSync(0,'utf8'));for(const [a,b,n,e] of pairs){if(S.stationMatches(a,b,n,c)!==e)throw Error(a+' '+b)}console.log(pairs.length)"
        self.assertEqual(int(subprocess.check_output(['node','-e',script],cwd=ROOT,input=json.dumps(pairs).encode())),len(pairs))
        print('Equivalencias contrastadas Python/JS:',len(pairs))
    def test_two_reported_cases(self):
        for cod,alias,name in [('112171','006617','CAMPO DE MARTE'),('112059','000642','LAIVE')]:
            raw=f'Estación: {name} - Código: {alias} - Periodo: 2026-01\nFecha,TEMPERATURA MÁXIMA (°C)\n2026-01-01,20\n'.encode()
            self.assertEqual(official_csv(raw,cod,'2026-01')['code'],alias)
            with self.assertRaises(ValueError): official_csv(raw,'240108','2026-01')
            with self.assertRaises(ValueError): official_csv(raw,cod,'2026-02')
    def test_native_gemini_catalog(self):
        class Opener:
            def open(self,request,timeout):
                assert request.full_url=='https://generativelanguage.googleapis.com/v1beta/models'
                assert request.get_header('X-goog-api-key')=='fake-key'
                return Response({'models':[{'name':'models/gemini-test','supportedGenerationMethods':['generateContent']},{'name':'models/embed-test','supportedGenerationMethods':['embedContent']}],'nextPageToken':'more'})
        with patch.dict(C['ai_models'].__globals__,{'build_opener':lambda *a:Opener()}):
            self.assertEqual(C['ai_models']({'provider':'Gemini','key':'fake-key','confirmed':True}),{'models':['gemini-test'],'partial':True})
    def test_native_gemini_query(self):
        class Opener:
            def open(self,request,timeout):
                assert request.full_url.endswith('/v1beta/models/gemini-test:generateContent')
                assert request.get_header('X-goog-api-key')=='fake-key'
                assert json.loads(request.data)['contents'][0]['parts'][0]['text']=='OK?'
                return Response({'candidates':[{'content':{'parts':[{'text':'OK'}]}}],'usageMetadata':{'totalTokenCount':2}})
        with patch.dict(C['ai_query'].__globals__,{'build_opener':lambda *a:Opener()}):
            self.assertEqual(C['ai_query']({'provider':'Gemini','key':'fake-key','model':'gemini-test','input':'OK?','confirmed':True})['text'],'OK')
if __name__=='__main__':unittest.main()
