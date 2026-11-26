// Pagina publica "Vai Comigo": mapa Leaflet que consulta /share/:token/data a cada 5 s.
export const SHARE_PAGE_HTML = `<!DOCTYPE html>
<html lang="pt">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>AngoTour - Acompanhar viagem</title>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>
  html, body { margin: 0; height: 100%; font-family: -apple-system, system-ui, Segoe UI, Roboto, sans-serif; background: #0B1410; color: #F2F7F4; }
  #map { position: absolute; top: 0; left: 0; right: 0; bottom: 150px; }
  #panel { position: absolute; left: 0; right: 0; bottom: 0; height: 150px; box-sizing: border-box; padding: 14px 18px; background: #14211B; border-top: 1px solid #22332B; border-radius: 18px 18px 0 0; }
  .brand { font-size: 12px; color: #8FA399; letter-spacing: .04em; }
  #status { font-size: 19px; font-weight: 700; margin-top: 2px; }
  #eta { font-size: 14px; color: #10B981; margin-top: 2px; min-height: 18px; }
  #who { font-size: 14px; color: #F2F7F4; margin-top: 8px; }
  #route { font-size: 12px; color: #8FA399; margin-top: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #msg { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; text-align: center; padding: 32px; background: #0B1410; font-size: 17px; line-height: 1.5; z-index: 1000; }
  .pin { width: 18px; height: 18px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,.5); }
</style>
</head>
<body>
<div id="map"></div>
<div id="panel">
  <div class="brand">ANGOTOUR - VAI COMIGO</div>
  <div id="status">A carregar...</div>
  <div id="eta"></div>
  <div id="who"></div>
  <div id="route"></div>
</div>
<div id="msg"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
var token = location.pathname.split('/').pop();
var map = L.map('map', { zoomControl: false }).setView([-8.8383, 13.2344], 13);
L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap &copy; CARTO' }).addTo(map);
var TXT = {
  searching_driver: 'A procurar motorista',
  driver_assigned: 'Motorista atribuido',
  driver_arriving: 'Motorista a chegar ao ponto de recolha',
  in_progress: 'Viagem em curso',
  completed: 'Viagem concluida',
  cancelled: 'Viagem cancelada'
};
var markers = {};
var fitted = false;
function dot(color) { return L.divIcon({ className: '', html: '<div class="pin" style="background:' + color + '"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }); }
function setMarker(key, lat, lng, color) {
  if (lat == null || lng == null || isNaN(lat) || isNaN(lng)) return;
  if (markers[key]) markers[key].setLatLng([lat, lng]);
  else markers[key] = L.marker([lat, lng], { icon: dot(color) }).addTo(map);
}
function showMsg(t) { var m = document.getElementById('msg'); m.textContent = t; m.style.display = 'flex'; }
function render(d) {
  document.getElementById('msg').style.display = 'none';
  document.getElementById('status').textContent = TXT[d.status] || d.status;
  document.getElementById('eta').textContent = (!d.ended && d.etaMinutes) ? 'Chegada estimada: ' + d.etaMinutes + ' min' : '';
  var who = '';
  if (d.driver) {
    who = d.driver.firstName;
    if (d.driver.rating) who += ' (' + d.driver.rating.toFixed(1) + ')';
    var car = [d.driver.vehicle, d.driver.color].filter(Boolean).join(', ');
    if (car) who += ' - ' + car;
    if (d.driver.plate) who += ' - ' + d.driver.plate;
  }
  document.getElementById('who').textContent = who;
  document.getElementById('route').textContent = (d.origin ? d.origin.label : '') + (d.destination ? '  >  ' + d.destination.label : '');
  if (d.origin) setMarker('o', d.origin.latitude, d.origin.longitude, '#10B981');
  if (d.destination) setMarker('d', d.destination.latitude, d.destination.longitude, '#EF4444');
  if (d.driver) setMarker('c', d.driver.lat, d.driver.lng, '#2563EB');
  else if (markers.c) { map.removeLayer(markers.c); delete markers.c; }
  if (!fitted) {
    var pts = [];
    for (var k in markers) pts.push(markers[k].getLatLng());
    if (pts.length > 1) { map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 16 }); fitted = true; }
    else if (pts.length === 1) { map.setView(pts[0], 15); fitted = true; }
  }
  if (d.ended) { clearInterval(timer); }
}
function tick() {
  fetch('/share/' + token + '/data', { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then(render)
    .catch(function () { clearInterval(timer); showMsg('Este link expirou ou nao e valido. Pede um novo link a quem o partilhou.'); });
}
var timer = setInterval(tick, 5000);
tick();
</script>
</body>
</html>`;
