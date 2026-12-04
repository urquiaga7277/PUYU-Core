"""Local HTTP contract + fake monthly CLI; does not contact SENAMHI."""
import hashlib,json,pathlib,runpy,sys,tempfile,threading,time,urllib.request
root=pathlib.Path(__file__).resolve().parent.parent;m=runpy.run_path(str(root/'conector.py'));fixture=root/'tests/fixtures/111286_202601.csv';raw=fixture.read_bytes()
with tempfile.TemporaryDirectory() as td:
 p=pathlib.Path(td);fake=p/'fake.py';fake.write_text("import sys,pathlib,shutil\nif '--version' in sys.argv:print('motor-test');sys.exit(0)\nout=pathlib.Path(sys.argv[sys.argv.index('-o')+1]);shutil.copyfile(%r,out/'111286_202601.csv')\n"%str(fixture),encoding='utf-8')
 state=m['Acquisition']([sys.executable,str(fake)],p/'work',{'111286':'CARABAYLLO'});server=m['ThreadingHTTPServer'](('127.0.0.1',0),m['Handler']);server.host=f'127.0.0.1:{server.server_port}';server.origin='http://'+server.host;server.state=state
 t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
 try:
  opener=urllib.request.build_opener(urllib.request.ProxyHandler({}));base={'Sec-Fetch-Site':'same-origin'}
  get=lambda path,headers={}:opener.open(urllib.request.Request(server.origin+path,headers=base|headers),timeout=3)
  session=json.load(get('/api/session'));headers={'X-Puyu-Token':session['token']};assert b'SenamhiCSV' in get('/senamhi-csv.js').read();print('PASS: servidor HTTP y script oficial accesible')
  req=urllib.request.Request(server.origin+'/api/start',data=json.dumps({'items':[{'code':'111286','from':'2026-01-01','to':'2026-01-31'}]}).encode(),headers=base|headers|{'Content-Type':'application/json','Origin':server.origin});assert opener.open(req).status==200
  for i in range(60):
   status=json.load(get('/api/status',headers))
   if status['jobs'][0]['state']=='ok':break
   time.sleep(.1)
  f=status['jobs'][0]['files'][0];downloaded=get('/api/file/'+f['id'],headers).read();assert downloaded==raw and hashlib.sha256(downloaded).hexdigest()==f['sha256'];assert f['rows']==737;print('PASS: cola HTTP, subproceso de prueba, original intacto, SHA-256 y 737 registros')
 finally:server.shutdown();server.server_close();t.join(timeout=3)
