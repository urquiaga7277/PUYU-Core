'use strict';

const Explorer = (() => {
  const modalities = [
    ['REAL', 'Convencional en tiempo real'],
    ['DIFERIDO', 'Convencional diferida'],
    ['AUTOMATICA', 'Automática']
  ];
  const symbols = [
    ['Meteorológica convencional', '#E5AB39', '<circle cx="15" cy="8" r="4"/><path d="M4 18h13a3 3 0 0 0 0-6h-2a5 5 0 0 0-9 0H4a3 3 0 0 0 0 6Z"/>'],
    ['Meteorológica automática', '#64D7BB', '<path d="M6 14H4a3 3 0 0 1 0-6h2a5 5 0 0 1 9-2h2a4 4 0 0 1 0 8h-2m-3-3-4 5h4l-2 5"/>'],
    ['Hidrológica convencional', '#75C7F0', '<path d="M3 7q3-4 6 0t6 0 6 0M3 12q3-4 6 0t6 0 6 0M3 17q3-4 6 0t6 0 6 0"/>'],
    ['Hidrológica automática', '#E9A2D6', '<path d="M2 12h5l3-7 4 14 3-7h5"/>']
  ];
  const levels = [['dep', 'Departamento'], ['prov', 'Provincia'], ['dist', 'Distrito']];
  let map, layer, found = [], zooming = false, pendingFit = false, area=null, areaLayer=null, bufferKm=0;

  function symbol(index) {
    const [, color, path] = symbols[index];
    return '<span class="station-symbol" style="background:' + color + '" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg></span>';
  }

  function utmToLonLat(e,n,zone,south){
    const a=6378137, f=1/298.257223563, es=f*(2-f), ep=es/(1-es), k=.9996;
    const x=e-500000,y=n-(south?10000000:0),m=y/k,mu=m/(a*(1-es/4-3*es**2/64-5*es**3/256)),e1=(1-Math.sqrt(1-es))/(1+Math.sqrt(1-es));
    const fp=mu+(3*e1/2-27*e1**3/32)*Math.sin(2*mu)+(21*e1**2/16-55*e1**4/32)*Math.sin(4*mu)+151*e1**3/96*Math.sin(6*mu)+1097*e1**4/512*Math.sin(8*mu);
    const c=ep*Math.cos(fp)**2,t=Math.tan(fp)**2,N=a/Math.sqrt(1-es*Math.sin(fp)**2),R=a*(1-es)/(1-es*Math.sin(fp)**2)**1.5,d=x/(N*k);
    const lat=fp-N*Math.tan(fp)/R*(d*d/2-(5+3*t+10*c-4*c*c-9*ep)*d**4/24+(61+90*t+298*c+45*t*t-252*ep-3*c*c)*d**6/720);
    const lon=(zone*6-183)+(d-(1+2*t+c)*d**3/6+(5-2*c+28*t-3*c*c+8*ep+24*t*t)*d**5/120)/Math.cos(fp)*180/Math.PI;
    return [lon,lat*180/Math.PI];
  }
  function projectArea(g,epsg){if(epsg==='4326')return g;const z=Number(epsg.slice(-2));if(!/^32[67](17|18|19)$/.test(epsg))throw Error('Sistema de coordenadas no compatible');function walk(v){if(!Array.isArray(v))return v;if(typeof v[0]==='number'){if(v[0]<100000||v[0]>900000||v[1]<0||v[1]>10000000)throw Error('Coordenadas fuera del rango UTM; comprueba el EPSG de origen.');return utmToLonLat(v[0],v[1],z,epsg.startsWith('327'));}return v.map(walk);}function visit(v){if(!v)return;if(v.coordinates)v.coordinates=walk(v.coordinates);if(v.geometry)visit(v.geometry);if(v.features)v.features.forEach(visit);if(v.geometries)v.geometries.forEach(visit);}visit(g);return g;}
  function polygons(g){const out=[];function visit(v){if(v.type==='FeatureCollection')v.features.forEach(visit);else if(v.type==='Feature')visit(v.geometry);else if(v.type==='Polygon')out.push(v.coordinates);else if(v.type==='MultiPolygon')out.push(...v.coordinates);else if(v.type==='GeometryCollection')v.geometries.forEach(visit);}visit(g);if(!out.length||out.some(p=>!p.length||p.some(r=>r.length<4||r.some(c=>!Number.isFinite(c[0])||!Number.isFinite(c[1])||Math.abs(c[0])>180||Math.abs(c[1])>90))))throw Error('Se requieren polígonos válidos en coordenadas WGS84. Reproyecta en tu SIG si es necesario.');return out;}
  function within(p,rings,km){function inside(r){let hit=false;for(let i=0,j=r.length-1;i<r.length;j=i++){let a=r[i],b=r[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}if(inside(rings[0])&&!rings.slice(1).some(inside))return true;const scale=111.195,cos=Math.cos(p[1]*Math.PI/180);for(const r of rings)for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],ax=(a[0]-p[0])*scale*cos,ay=(a[1]-p[1])*scale,bx=(b[0]-p[0])*scale*cos,by=(b[1]-p[1])*scale,dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));if(Math.hypot(ax+t*dx,ay+t*dy)<=km+1e-8)return true;}return false;}
  function kml(text){const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))throw Error('KML inválido');const list=Array.from(doc.getElementsByTagNameNS('*','Polygon'));return {type:'MultiPolygon',coordinates:list.map(p=>Array.from(p.getElementsByTagNameNS('*','coordinates')).map(n=>n.textContent.trim().split(/\s+/).map(v=>v.split(',').slice(0,2).map(Number))))};}
  function shp(bytes){const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);if(v.byteLength<100||v.getInt32(0)!==9994)throw Error('SHP inválido');const features=[];for(let pos=100;pos+8<=v.byteLength;){const len=v.getInt32(pos+4)*2,start=pos+8,end=start+len;if(len<4||end>v.byteLength)throw Error('SHP truncado');const type=v.getInt32(start,true);if([5,15,25].includes(type)){if(len<44)throw Error('SHP inválido');const n=v.getInt32(start+36,true),m=v.getInt32(start+40,true),off=start+44+4*n;if(n<1||m<4||off+16*m>end)throw Error('SHP inválido');const rings=[];for(let i=0;i<n;i++){const a=v.getInt32(start+44+4*i,true),b=i+1<n?v.getInt32(start+48+4*i,true):m;if(a<0||b>m||b-a<4)throw Error('Anillo inválido');const ring=[];for(let j=a;j<b;j++)ring.push([v.getFloat64(off+16*j,true),v.getFloat64(off+16*j+8,true)]);rings.push(ring);}const groups=[];for(const r of rings){let sum=0;for(let i=0;i<r.length-1;i++)sum+=(r[i+1][0]-r[i][0])*(r[i+1][1]+r[i][1]);if(sum>0)groups.push([r]);else if(groups.length)groups.at(-1).push(r);else throw Error('Anillos SHP no compatibles; exporta a GeoJSON.');}features.push({type:'Feature',properties:{},geometry:{type:'MultiPolygon',coordinates:groups}});}else if(type!==0)throw Error('El SHP debe contener polígonos');pos=end;}return {type:'FeatureCollection',features};}
  function detectCRS(wkt){const t=String(wkt||'');if(!t)return '';const ids=[...t.matchAll(/(?:AUTHORITY|ID)\s*\[\s*"EPSG"\s*,\s*"?(\d+)/gi)];const last=ids.at(-1)?.[1];if(/^(4326|32[67](17|18|19))$/.test(last||''))return last;const u=t.match(/(?:UTM[^0-9]*)(1[789])\s*([NS])/i);if(u&&/WGS[_ ]?84|WGS[_ ]?1984|WGS 1984/i.test(t))return (u[2].toUpperCase()==='S'?'327':'326')+u[1];if(!/PROJCS|PROJCRS/i.test(t)&&/WGS[_ ]?84|WGS[_ ]?1984|WGS 1984/i.test(t))return '4326';return 'unsupported';}
  async function readArea(file,extras=[]){const name=file.name.toLowerCase();let crs='',geometry;const side=extras.find(f=>f.name.toLowerCase()===name.replace(/\.shp$/,'.prj'));if(side)crs=detectCRS(await side.text());if(name.endsWith('.rar'))throw Error('RAR no compatible. Extrae los archivos y selecciona SHP y PRJ juntos, o comprímelos en ZIP.');if(name.endsWith('.json')||name.endsWith('.geojson'))return {geometry:JSON.parse(await file.text()),crs:'4326'};if(name.endsWith('.kml'))return {geometry:kml(await file.text()),crs:'4326'};if(name.endsWith('.shp'))return {geometry:shp(new Uint8Array(await file.arrayBuffer())),crs};const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer);let e=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){e=i;break;}if(e<0)throw Error('ZIP/KMZ inválido. No uses RAR renombrado.');let pos=v.getUint32(e+16,true),count=v.getUint16(e+10,true),entries=[];for(let i=0;i<count;i++){if(pos+46>bytes.length||v.getUint32(pos,true)!==0x02014b50)throw Error('ZIP inválido');const method=v.getUint16(pos+10,true),size=v.getUint32(pos+20,true),uncompressed=v.getUint32(pos+24,true),nl=v.getUint16(pos+28,true),xl=v.getUint16(pos+30,true),cl=v.getUint16(pos+32,true),local=v.getUint32(pos+42,true),n=new TextDecoder().decode(bytes.slice(pos+46,pos+46+nl)).toLowerCase();pos+=46+nl+xl+cl;if(!/\.(shp|kml|geojson|prj)$/.test(n))continue;if(uncompressed>50*1024*1024)throw Error('Archivo geográfico demasiado grande');if(local+30>bytes.length)throw Error('ZIP inválido');const start=local+30+v.getUint16(local+26,true)+v.getUint16(local+28,true);entries.push({n,method,size,start,uncompressed});}async function extract(f){let data=bytes.slice(f.start,f.start+f.size);if(f.method===8)data=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());else if(f.method!==0)throw Error('Compresión ZIP no compatible');if(data.length!==f.uncompressed)throw Error('Archivo ZIP incompleto');return data;}const shapes=entries.filter(f=>/\.(shp|kml|geojson)$/.test(f.n));if(shapes.length!==1)throw Error('El ZIP debe contener exactamente una capa de polígonos. Encontradas: '+shapes.length);const f=shapes[0],data=await extract(f);if(f.n.endsWith('.shp')){const prj=entries.find(p=>p.n===f.n.replace(/\.shp$/,'.prj'));return {geometry:shp(data),crs:prj?detectCRS(new TextDecoder().decode(await extract(prj))):''};}return {geometry:f.n.endsWith('.kml')?kml(new TextDecoder().decode(data)):JSON.parse(new TextDecoder().decode(data)),crs:'4326'};}
  function setup() {
    for (const [value, text] of modalities) {
      const label = el('label');
      const input = el('input');
      input.type = 'checkbox';
      input.checked = true;
      input.value = value;
      input.onchange = filter;
      label.append(input, ' ' + text);
      $('filters').append(label);
    }
    for (const [index, [id, text]] of levels.entries()) {
      const label = el('label', text);
      const select = el('select');
      select.id = id;
      label.append(select);
      $('geography').append(label);
      select.onchange = () => {
        for (const [descendant] of levels.slice(index + 1)) $(descendant).value = '';
        options();
        filter();
      };
    }
    for (const [i, [title]] of symbols.entries()) {
      const entry = el('div');
      entry.innerHTML = symbol(i);
      entry.append(title);
      $('mapLegend').append(entry);
    }
    mapLegend.append(el('p','Cada símbolo indica la ubicación del catálogo.'));
    const panel=el('details');panel.append(el('summary','Área de estudio (SIG)'));const file=el('input');file.type='file';file.accept='.geojson,.json,.kml,.kmz,.shp,.zip,.prj,.shx,.dbf,.cpg,.rar';file.multiple=true;panel.className='sig-compact';const crs=el('select');for(const [v,t] of [['auto','Detectar desde archivo'],['4326','Geográfico · EPSG:4326'],['32717','UTM 17S (32717)'],['32718','UTM 18S (32718)'],['32719','UTM 19S (32719)'],['32617','UTM 17N (32617)'],['32618','UTM 18N (32618)'],['32619','UTM 19N (32619)']])crs.add(new Option(t,v));const crsl=el('label','Coordenadas de origen');crsl.append(crs);const buffer=el('input');buffer.type='number';buffer.min=0;buffer.max=100;buffer.step=1;buffer.value=10;const status=el('p','Selecciona ZIP con SHP y PRJ, o ambos archivos juntos. RAR: extraer primero.');const bl=el('label','Buffer en km (0 = solo interior)');bl.append(buffer);panel.append(file,crsl,bl,btn('Aplicar área y buffer',async()=>{try{if(!file.files[0])throw Error('Selecciona un archivo');const n=Number(buffer.value);if(!Number.isFinite(n)||n<0||n>100)throw Error('Buffer entre 0 y 100 km');const files=[...file.files],main=files.find(f=>/\.(shp|zip|rar|kml|kmz|geojson|json)$/i.test(f.name));if(!main)throw Error('Falta la capa de polígonos');const parsed=await readArea(main,files);let code=crs.value==='auto'?parsed.crs:crs.value;if(!code)throw Error('No se encontró .prj. Selecciona el EPSG de origen manualmente.');if(code==='unsupported')throw Error('CRS no compatible. Exporta a WGS84 desde ArcGIS.');if(parsed.crs&&parsed.crs!=='unsupported'&&code!==parsed.crs)throw Error('El CRS seleccionado no coincide con el archivo. Usa detección automática.');const g=projectArea(parsed.geometry,code);area=polygons(g);bufferKm=n;if(areaLayer)areaLayer.remove();if(map)areaLayer=L.geoJSON(g,{style:{color:'#277d78',fillOpacity:.12,weight:2}}).addTo(map);if(areaLayer&&areaLayer.getBounds().isValid())map.fitBounds(areaLayer.getBounds(),{padding:[25,25]});filter();status.textContent=found.length+' estaciones coinciden con área y filtros. Buffer geográfico aproximado.';}catch(e){status.textContent=e.message;}}),btn('Agregar estaciones encontradas',()=>{if(!area)return;for(const st of found)selected.set(st.cod,st);basket();draw();}),btn('Quitar área',()=>{area=null;if(areaLayer)areaLayer.remove();areaLayer=null;file.value='';filter();status.textContent='Filtro geográfico retirado.';}),status);$('geography').after(panel);
    options();
    $('search').oninput = filter;
    $('dates').onclick = () => go('adquiere');
    basket();
  }

  function options() {
    let rows = CATALOG;
    for (const [i, [id]] of levels.entries()) {
      const select = $(id);
      const value = select.value;
      select.replaceChildren(new Option('Todos', ''));
      for (const name of [...new Set(rows.map(s => s[id]).filter(Boolean))].sort((a,b) => a.localeCompare(b, 'es'))) {
        select.add(new Option(name, name));
      }
      if ([...select.options].some(option => option.value === value)) select.value = value;
      select.disabled = i > 0 && !$(levels[i - 1][0]).value;
      if (select.value) rows = rows.filter(s => s[id] === select.value);
    }
  }

  function open() {
    if (map) {
      map.invalidateSize({pan:false});
      filter();
      return;
    }
    if (!window.L) {
      filter();
      notice('Leaflet no está disponible. Comprueba la conexión y vuelve a abrir PUYU.');
      return;
    }
    map = L.map('map', {maxZoom: 17}).setView([-9.2, -75], 5);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      map.options.zoomAnimation = false;
      map.options.fadeAnimation = false;
    }
    L.geoJSON(BOUNDARIES, {interactive: false, style: {
      color:'#8b7765', weight:1, fillColor:'#e4d5b6', fillOpacity:1
    }}).addTo(map);
    map.createPane('relief');
    map.getPane('relief').style.zIndex = '450';
    const tiles = L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}', {
      pane: 'relief', opacity: 0.74, attribution: 'Esri, Vantor, Airbus DS, USGS, NGA, NASA, CGIAR, N Robinson, NCEAS, NLS, OS, NMA, Geodatastyrelsen, Rijkswaterstaat, GSA, Geoland, FEMA, Intermap y comunidad GIS · Natural Earth', maxNativeZoom: 16
    }).on('tileerror', () => notice('Relieve no disponible en parte del mapa. Límites locales de Natural Earth.'));
    tiles.addTo(map);
    layer = L.layerGroup().addTo(map);
    map.on('zoomstart', ()=>{zooming=true;});
    map.on('zoomend', ()=>{
      zooming=false;
      if(pendingFit){pendingFit=false;requestAnimationFrame(fitMatches);}
      else draw();
    });
    map.on('popupopen moveend resize', positionLegend);
    map.on('popupclose', ()=>{delete $('mapLegend').dataset.corner;});
    filter();
  }


  function positionLegend() {
    const popup = $('map').querySelector('.leaflet-popup');
    const legend = $('mapLegend');
    delete legend.dataset.corner;
    if (!popup) return;
    const box = popup.getBoundingClientRect();
    for (const corner of ['top-right','bottom-right','bottom-left','top-left']) {
      legend.dataset.corner = corner;
      const l = legend.getBoundingClientRect();
      if (box.right+8 < l.left || box.left-8 > l.right || box.bottom+8 < l.top || box.top-8 > l.bottom) return;
    }
  }

  function notice(message) {

    $('mapStatus').hidden = false;
    $('mapStatus').textContent = message;
  }

  function normalize(input) {
    return String(input ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
  }

  function filter() {
    const query = normalize($('search').value);
    const enabled = new Set([...$('filters').querySelectorAll('input:checked')].map(input => input.value));
    found = CATALOG.filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lon) && Math.abs(s.lat)<=90 && Math.abs(s.lon)<=180 && enabled.has(s.estado)
      && (!area||area.some(p=>within([s.lon,s.lat],p,bufferKm))) && levels.every(([key]) => !$(key).value || s[key] === $(key).value)
      && [s.nom, s.cod, s.cod_ui, s.cod_old].some(value => normalize(value).includes(query)));
    $('count').textContent = found.length + (found.length === 1 ? ' estación' : ' estaciones');
    if (map && zooming) pendingFit=true;
    else fitMatches();
  }

  function fitMatches() {
    if (!map) return;
    if (found.length===CATALOG.length) map.fitBounds([[-18.4,-81.5],[0.1,-68.6]],{padding:[16,16],animate:false});
    else if (found.length) map.fitBounds(found.map(s => [s.lat, s.lon]), {padding:[65,65],maxZoom:12,animate:false});
    draw();
  }

  function draw() {
    if (!layer) return;
    layer.clearLayers();
    const size = Math.min(28, Math.max(9, 2 * map.getZoom()));
    for (const s of found) {
      const position = L.latLng(s.lat,s.lon);
      const index = (s.ico === 'H' ? 2 : 0) + Number(s.estado === 'AUTOMATICA');
      const chosen = selected.has(s.cod);
      const title = s.nom + ' · ' + s.cod;
      const marker = L.marker(position,{
        title, zIndexOffset:chosen?1000:0,
        icon:L.divIcon({html:symbol(index),className:'station-pin'+(chosen?' chosen':''),iconSize:[size,size]})
      }).bindPopup(()=>detail(s,position)).addTo(layer);
      const icon = marker.getElement();
      icon.dataset.station = s.cod;
      icon.setAttribute('aria-label',title+(chosen?' · seleccionada':''));
    }
  }

  function detail(s,position) {
    const panel = el('div');
    panel.append(el('strong', s.nom + ' · ' + s.cod),
      el('p', [s.dep, s.prov, s.dist].filter(Boolean).join(' / ')),
      el('p', s.lat + ', ' + s.lon + (Number.isFinite(s.alt) ? ' · ' + s.alt + ' m' : '')),
      el('p', 'Anuncio del catálogo: ' + (s.data_since || 'sin fecha') + '. Observaciones sin verificar.'),
      el('p', 'Consulta registrada: ' + (s.availability_checked_at || s.catalog_checked_at || 'sin fecha')),
      btn(selected.has(s.cod) ? 'Quitar estación' : 'Agregar estación', () => {
        if (selected.has(s.cod)) selected.delete(s.cod);
        else selected.set(s.cod, s);
        basket();
        draw();
        L.popup({autoPan:false}).setLatLng(position).setContent(detail(s,position)).openOn(map);
      }));
    const nearby = found.filter(other => other.cod !== s.cod &&
      map.project([other.lat,other.lon]).distanceTo(map.project(position)) < 24);
    if (nearby.length) {
      const list = el('details');
      list.append(el('summary','Otras estaciones en este punto o bajo el símbolo'));
      for (const other of nearby) list.append(btn(other.nom+' · '+other.cod,()=>{
        const point=L.latLng(other.lat,other.lon);
        L.popup().setLatLng(point).setContent(detail(other,point)).openOn(map);
      }));
      panel.append(list);
    }
    return panel;
  }

  function basket() {
    const panel = $('basket');
    panel.replaceChildren();
    for (const s of selected.values()) {
      const item = el('div');
      const remove = btn('Quitar', () => {
        selected.delete(s.cod);
        basket();
        draw();
        $('dates').focus();
      });
      remove.setAttribute('aria-label', 'Quitar ' + s.nom);
      item.append(el('strong', s.nom + ' · ' + s.cod), el('p', [s.dep,s.prov,s.dist].filter(Boolean).join(' / ')), remove);
      panel.append(item);
    }
    if (!selected.size) panel.append(el('p', 'Selecciona estaciones en el mapa.'));
    $('dates').disabled = selected.size === 0;
  }

  return {setup, open, polygons, within, shp, detectCRS, readArea, projectArea};
})();





if(typeof module!=="undefined")module.exports=Explorer;
