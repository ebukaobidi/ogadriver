import React, { useMemo, useRef, useEffect } from 'react';
import { View, StyleSheet, Platform, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';

/**
 * OpenStreetMap interactive map component powered by Leaflet + OpenStreetMap/CartoDB tiles
 * with an instant zero-latency vector street grid & radar layer so the map is NEVER blank.
 */
export default function OpenStreetMap({
  center = { latitude: 6.5244, longitude: 3.3792 },
  zoom = 15,
  userLocation = null,
  pickup = null,
  dropoff = null,
  pickupCoord = null,
  dropoffCoord = null,
  stops = [],
  driverCoord = null,
  driverName = 'Active Driver',
  nearbyDrivers = [],
  nearbyJobs = [],
  onJobSelect = null,
  onLocationSelect = null,
  interactive = true,
  isDark = false,
  style,
  className = '',
}) {
  const webViewRef = useRef(null);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const onWebMessage = (event) => {
        try {
          const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          if (data && data.type === 'LOCATION_SELECTED' && onLocationSelect) {
            onLocationSelect({
              latitude: Number(data.latitude),
              longitude: Number(data.longitude),
            });
          } else if (data && data.type === 'JOB_SELECTED' && onJobSelect) {
            onJobSelect(data.job);
          }
        } catch (e) {}
      };
      window.addEventListener('message', onWebMessage);
      return () => window.removeEventListener('message', onWebMessage);
    }
  }, [onLocationSelect, onJobSelect]);

  const leafletHtml = useMemo(() => {
    const uCoord = userLocation && userLocation.latitude != null ? {
      latitude: Number(userLocation.latitude),
      longitude: Number(userLocation.longitude),
    } : null;

    const pCoord = pickupCoord && pickupCoord.latitude != null ? {
      latitude: Number(pickupCoord.latitude),
      longitude: Number(pickupCoord.longitude),
    } : null;

    const dCoord = dropoffCoord && dropoffCoord.latitude != null ? {
      latitude: Number(dropoffCoord.latitude),
      longitude: Number(dropoffCoord.longitude),
    } : null;

    const drCoord = driverCoord && driverCoord.latitude != null ? {
      latitude: Number(driverCoord.latitude),
      longitude: Number(driverCoord.longitude),
    } : null;

    const initialLat = uCoord?.latitude || drCoord?.latitude || pCoord?.latitude || (center?.latitude ? Number(center.latitude) : 6.5244);
    const initialLng = uCoord?.longitude || drCoord?.longitude || pCoord?.longitude || (center?.longitude ? Number(center.longitude) : 3.3792);

    const stopsData = (stops || [])
      .filter((s) => s.lat != null && s.lon != null)
      .map((s, idx) => ({
        lat: Number(s.lat),
        lng: Number(s.lon),
        title: s.address || `Stop ${idx + 1}`,
        idx: idx + 1,
      }));

    // Strictly keep valid ride markers with coordinates
    const cleanJobs = (nearbyJobs || []).filter((j) => j && j.latitude && j.longitude);

    const bgColor = isDark ? '#0b1322' : '#eef2f6';
    const roadMajor = isDark ? '#1e293b' : '#ffffff';
    const roadMinor = isDark ? '#162032' : '#f8fafc';
    const waterColor = isDark ? '#082f49' : '#bae6fd';
    const parkColor = isDark ? '#064e3b' : '#dcfce7';
    const labelColor = isDark ? '#64748b' : '#475569';

    const tileUrl = isDark
      ? 'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'
      : 'https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png';

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; user-select: none; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: ${bgColor};
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    /* Instant Base Street Grid & Radar Canvas (visible immediately even before CDN tiles load) */
    #instant-map-bg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: 1;
      background: ${bgColor};
      overflow: hidden;
    }
    #map {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: 2;
      background: transparent;
    }
    .leaflet-container {
      background: transparent !important;
    }
    .leaflet-control-attribution { display: none !important; }
    .custom-pin {
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .pin-bubble {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 12px rgba(0,0,0,0.35);
      border: 2.5px solid #ffffff;
      color: #ffffff;
      font-weight: bold;
      font-size: 13px;
    }
    .pin-pickup { background: #008751; }
    .pin-dropoff { background: #ea4335; }
    .pin-stop { background: #0284c7; }
    .pin-car {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background: #090d16;
      border: 2.5px solid #00e588;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 16px rgba(0, 229, 136, 0.6);
      animation: pulse-car 2.2s infinite;
    }
    @keyframes pulse-car {
      0% { box-shadow: 0 0 0 0 rgba(0, 229, 136, 0.75); }
      70% { box-shadow: 0 0 0 18px rgba(0, 229, 136, 0); }
      100% { box-shadow: 0 0 0 0 rgba(0, 229, 136, 0); }
    }
    .pin-user-location {
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: rgba(16, 185, 129, 0.25);
      border: 2.5px solid #10b981;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 0 14px rgba(16, 185, 129, 0.6);
      animation: pulse-user 2s infinite;
    }
    .user-inner-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #10b981;
      border: 2px solid #ffffff;
    }
    @keyframes pulse-user {
      0% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.75); }
      70% { box-shadow: 0 0 0 18px rgba(16, 185, 129, 0); }
      100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
    }
    .pin-job-badge {
      display: flex;
      align-items: center;
      background: #064e3b;
      border-radius: 20px;
      padding: 4px 9px;
      border: 2px solid #00e588;
      box-shadow: 0 4px 14px rgba(0,0,0,0.4);
      white-space: nowrap;
      cursor: pointer;
    }
    .pin-job-text {
      color: #ffffff;
      font-size: 11px;
      font-weight: 800;
      margin-left: 4px;
    }
    /* Fallback center marker on instant canvas before Leaflet initializes */
    #fallback-markers {
      position: absolute;
      inset: 0;
      z-index: 3;
      pointer-events: none;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .fallback-ride-chip {
      pointer-events: auto;
      position: absolute;
      display: flex;
      align-items: center;
      background: #064e3b;
      border: 2px solid #00e588;
      color: #ffffff;
      padding: 5px 10px;
      border-radius: 18px;
      font-size: 11px;
      font-weight: 800;
      box-shadow: 0 4px 12px rgba(0,0,0,0.4);
      cursor: pointer;
    }
  </style>
</head>
<body>
  <!-- Instant Zero-Latency Street Map Vector Layer -->
  <div id="instant-map-bg">
    <svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <rect width="400" height="800" fill="${bgColor}" />
      <!-- Parks & Green Zones -->
      <path d="M0,120 Q110,140 160,80 L160,0 L0,0 Z" fill="${parkColor}" opacity="0.45" />
      <path d="M280,520 Q340,490 400,540 L400,680 Q310,650 280,520 Z" fill="${parkColor}" opacity="0.4" />
      <!-- Lagoon / Waterway -->
      <path d="M-20,640 Q140,590 240,670 T420,710 L420,820 L-20,820 Z" fill="${waterColor}" opacity="0.55" />
      <!-- Minor City Street Grid -->
      <g stroke="${roadMinor}" stroke-width="4" opacity="0.9">
        <line x1="0" y1="90" x2="400" y2="90" />
        <line x1="0" y1="170" x2="400" y2="170" />
        <line x1="0" y1="250" x2="400" y2="250" />
        <line x1="0" y1="330" x2="400" y2="330" />
        <line x1="0" y1="410" x2="400" y2="410" />
        <line x1="0" y1="490" x2="400" y2="490" />
        <line x1="0" y1="570" x2="400" y2="570" />
        <line x1="65" y1="0" x2="65" y2="800" />
        <line x1="135" y1="0" x2="135" y2="800" />
        <line x1="210" y1="0" x2="210" y2="800" />
        <line x1="285" y1="0" x2="285" y2="800" />
        <line x1="350" y1="0" x2="350" y2="800" />
      </g>
      <!-- Major Arterial Highways & Avenues -->
      <g stroke="${roadMajor}" stroke-width="10" stroke-linecap="round">
        <path d="M-10,210 Q180,230 410,180" fill="none" />
        <path d="M-10,440 Q200,390 410,460" fill="none" />
        <path d="M95,-10 Q125,380 175,810" fill="none" />
        <path d="M310,-10 Q270,400 295,810" fill="none" />
        <path d="M-10,590 L410,310" fill="none" stroke-width="7" />
      </g>
      <!-- Radar Rings Around Center -->
      <circle cx="200" cy="400" r="55" fill="none" stroke="#10b981" stroke-width="1" stroke-dasharray="4 4" opacity="0.45" />
      <circle cx="200" cy="400" r="115" fill="none" stroke="#10b981" stroke-width="1" stroke-dasharray="6 6" opacity="0.3" />
      <circle cx="200" cy="400" r="175" fill="none" stroke="#10b981" stroke-width="1" opacity="0.15" />
      <!-- Subtle Sector Labels -->
      <text x="24" y="200" fill="${labelColor}" font-size="10" font-weight="700" opacity="0.65" letter-spacing="1">EXPRESSWAY</text>
      <text x="230" y="385" fill="${labelColor}" font-size="10" font-weight="700" opacity="0.65" letter-spacing="1">CENTRAL AVENUE</text>
      <text x="40" y="465" fill="${labelColor}" font-size="10" font-weight="700" opacity="0.65" letter-spacing="1">METRO RING RD</text>
    </svg>
  </div>

  <!-- Instant Fallback Markers (auto-hidden once Leaflet mounts) -->
  <div id="fallback-markers">
    <div class="pin-car">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="#00e588">
        <path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/>
      </svg>
    </div>
  </div>

  <!-- Interactive Leaflet Map Container -->
  <div id="map"></div>

  <script>
    var nearbyJobsList = ${JSON.stringify(cleanJobs)};
    var stopsList = ${JSON.stringify(stopsData)};
    var nearbyDriversList = ${JSON.stringify(nearbyDrivers || [])};

    function sendToRN(payloadObj) {
      var payload = JSON.stringify(payloadObj);
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(payload);
      } else if (window.parent && window.parent.postMessage) {
        window.parent.postMessage(payload, '*');
      }
    }

    // Render instant clickable ride pins on fallback layer immediately
    (function renderInstantFallbackPins() {
      var container = document.getElementById('fallback-markers');
      if (!container || !nearbyJobsList || !nearbyJobsList.length) return;
      var offsets = [
        { top: '32%', left: '24%' },
        { top: '28%', left: '62%' },
        { top: '58%', left: '28%' },
        { top: '54%', left: '64%' },
        { top: '42%', left: '18%' }
      ];
      nearbyJobsList.slice(0, 5).forEach(function(job, idx) {
        var chip = document.createElement('div');
        chip.className = 'fallback-ride-chip';
        var pos = offsets[idx % offsets.length];
        chip.style.top = pos.top;
        chip.style.left = pos.left;
        chip.innerHTML = '<span>🚖</span><span style="margin-left:4px;">' + (job.fare || job.price || 'Ride') + '</span>';
        chip.onclick = function() {
          sendToRN({ type: 'JOB_SELECTED', job: job });
        };
        container.appendChild(chip);
      });
    })();

    function bootLeaflet() {
      if (typeof L === 'undefined') return false;
      try {
        var fb = document.getElementById('fallback-markers');
        if (fb) fb.style.display = 'none';

        var map = L.map('map', {
          zoomControl: false,
          attributionControl: false,
          dragging: ${interactive ? 'true' : 'false'},
          touchZoom: ${interactive ? 'true' : 'false'},
          scrollWheelZoom: ${interactive ? 'true' : 'false'},
          doubleClickZoom: ${interactive ? 'true' : 'false'}
        }).setView([${initialLat}, ${initialLng}], ${zoom});

        var tileLayer = L.tileLayer('${tileUrl}', {
          maxZoom: 19,
          attribution: ''
        });

        tileLayer.on('tileerror', function(error) {
          if (error && error.tile && error.tile.src && error.tile.src.indexOf('tile.openstreetmap.org') === -1) {
            var parts = error.tile.src.split('/');
            if (parts.length >= 3) {
              var z = parts[parts.length - 3];
              var x = parts[parts.length - 2];
              var y = parts[parts.length - 1].replace('@2x', '');
              error.tile.src = 'https://tile.openstreetmap.org/' + z + '/' + x + '/' + y;
            }
          }
        });
        tileLayer.addTo(map);

        setTimeout(function() { if (map) map.invalidateSize(); }, 100);
        setTimeout(function() { if (map) map.invalidateSize(); }, 500);

        var boundsPoints = [];

        ${
          uCoord
            ? `
          var userIcon = L.divIcon({
            className: 'custom-pin',
            html: '<div class="pin-user-location"><div class="user-inner-dot"></div></div>',
            iconSize: [26, 26],
            iconAnchor: [13, 13]
          });
          L.marker([${uCoord.latitude}, ${uCoord.longitude}], { icon: userIcon, zIndexOffset: 1000 })
            .addTo(map)
            .bindPopup('<b>Your Current Location</b>');
          boundsPoints.push([${uCoord.latitude}, ${uCoord.longitude}]);
        `
            : ''
        }

        ${
          pCoord
            ? `
          var pickupIcon = L.divIcon({
            className: 'custom-pin',
            html: '<div class="pin-bubble pin-pickup"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3"><circle cx="12" cy="12" r="4"/></svg></div>',
            iconSize: [32, 32],
            iconAnchor: [16, 16]
          });
          L.marker([${pCoord.latitude}, ${pCoord.longitude}], { icon: pickupIcon, zIndexOffset: 900 })
            .addTo(map)
            .bindPopup('<b>Pickup Point</b><br/>${escapeHtml(pickup || 'Pickup Location')}');
          boundsPoints.push([${pCoord.latitude}, ${pCoord.longitude}]);
        `
            : ''
        }

        ${
          dCoord
            ? `
          var dropoffIcon = L.divIcon({
            className: 'custom-pin',
            html: '<div class="pin-bubble pin-dropoff"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg></div>',
            iconSize: [32, 32],
            iconAnchor: [16, 16]
          });
          L.marker([${dCoord.latitude}, ${dCoord.longitude}], { icon: dropoffIcon, zIndexOffset: 900 })
            .addTo(map)
            .bindPopup('<b>Destination</b><br/>${escapeHtml(dropoff || 'Destination')}');
          boundsPoints.push([${dCoord.latitude}, ${dCoord.longitude}]);
        `
            : ''
        }

        stopsList.forEach(function(s) {
          var stopIcon = L.divIcon({
            className: 'custom-pin',
            html: '<div class="pin-bubble pin-stop">' + s.idx + '</div>',
            iconSize: [32, 32],
            iconAnchor: [16, 16]
          });
          L.marker([s.lat, s.lng], { icon: stopIcon })
            .addTo(map)
            .bindPopup('<b>Stop ' + s.idx + '</b><br/>' + s.title);
          boundsPoints.push([s.lat, s.lng]);
        });

        ${
          drCoord
            ? `
          var driverCarSvg = '<div class="pin-car"><svg width="22" height="22" viewBox="0 0 24 24" fill="#00e588"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/></svg></div>';
          var driverIcon = L.divIcon({
            className: 'custom-pin',
            html: driverCarSvg,
            iconSize: [40, 40],
            iconAnchor: [20, 20]
          });
          L.marker([${drCoord.latitude}, ${drCoord.longitude}], { icon: driverIcon, zIndexOffset: 950 })
            .addTo(map)
            .bindPopup('<b>${escapeHtml(driverName)}</b>');
          boundsPoints.push([${drCoord.latitude}, ${drCoord.longitude}]);
        `
            : ''
        }

        nearbyJobsList.forEach(function(job) {
          if (job && job.latitude && job.longitude) {
            var priceLabel = job.fare || job.price || 'Ride';
            var jobBadgeHtml = '<div class="pin-job-badge">' +
              '<span>🚖</span>' +
              '<span class="pin-job-text">' + priceLabel + '</span>' +
              '</div>';

            var jobIcon = L.divIcon({
              className: 'custom-pin',
              html: jobBadgeHtml,
              iconSize: [84, 28],
              iconAnchor: [42, 14]
            });

            var marker = L.marker([job.latitude, job.longitude], { icon: jobIcon, zIndexOffset: 920 }).addTo(map);
            marker.on('click', function() {
              sendToRN({ type: 'JOB_SELECTED', job: job });
            });
          }
        });

        nearbyDriversList.forEach(function(dr) {
          if (dr && dr.latitude && dr.longitude) {
            var carSvgHtml = '<div class="pin-car"><svg width="20" height="20" viewBox="0 0 24 24" fill="#00e588"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/></svg></div>';
            var nbIcon = L.divIcon({
              className: 'custom-pin',
              html: carSvgHtml,
              iconSize: [36, 36],
              iconAnchor: [18, 18]
            });
            L.marker([dr.latitude, dr.longitude], { icon: nbIcon, zIndexOffset: 900 })
              .addTo(map)
              .bindPopup('<b>' + (dr.name || 'Verified Driver') + '</b>');
          }
        });

        ${
          pCoord && dCoord
            ? `
          var routeCoords = [
            [${pCoord.latitude}, ${pCoord.longitude}],
            ...stopsList.map(function(s) { return [s.lat, s.lng]; }),
            [${dCoord.latitude}, ${dCoord.longitude}]
          ];
          var routePolyline = L.polyline(routeCoords, {
            color: '#008751',
            weight: 5,
            opacity: 0.92,
            lineCap: 'round',
            lineJoin: 'round'
          }).addTo(map);

          try {
            var osrmUrl = 'https://router.project-osrm.org/route/v1/driving/' +
              ${pCoord.longitude} + ',' + ${pCoord.latitude} + ';' +
              ${dCoord.longitude} + ',' + ${dCoord.latitude} +
              '?overview=full&geometries=geojson';
            fetch(osrmUrl)
              .then(function(res) { return res.json(); })
              .then(function(json) {
                if (json && json.routes && json.routes.length > 0 && json.routes[0].geometry) {
                  var coords = json.routes[0].geometry.coordinates.map(function(c) {
                    return [c[1], c[0]];
                  });
                  if (coords && coords.length > 0) {
                    routePolyline.setLatLngs(coords);
                  }
                }
              })
              .catch(function() {});
          } catch (e) {}
        `
            : ''
        }

        if (boundsPoints.length >= 2) {
          map.fitBounds(boundsPoints, { padding: [50, 50], maxZoom: 16 });
        }

        map.on('click', function(e) {
          sendToRN({
            type: 'LOCATION_SELECTED',
            latitude: e.latlng.lat,
            longitude: e.latlng.lng
          });
        });

        return true;
      } catch (err) {
        return false;
      }
    }

    // Load Leaflet script from multi-CDN chain
    (function loadLeafletChain() {
      var urls = [
        'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
        'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js',
        'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js'
      ];
      var index = 0;
      function tryNext() {
        if (typeof L !== 'undefined') {
          bootLeaflet();
          return;
        }
        if (index >= urls.length) return;
        var s = document.createElement('script');
        s.src = urls[index++];
        s.async = true;
        s.onload = function() {
          bootLeaflet();
        };
        s.onerror = function() {
          tryNext();
        };
        document.head.appendChild(s);
      }
      tryNext();
    })();
  </script>
</body>
</html>`;
  }, [
    center?.latitude,
    center?.longitude,
    zoom,
    userLocation?.latitude,
    userLocation?.longitude,
    pickup,
    dropoff,
    pickupCoord?.latitude,
    pickupCoord?.longitude,
    dropoffCoord?.latitude,
    dropoffCoord?.longitude,
    driverCoord?.latitude,
    driverCoord?.longitude,
    driverName,
    nearbyDrivers,
    nearbyJobs,
    stops,
    interactive,
    isDark,
  ]);

  const handleMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'LOCATION_SELECTED' && onLocationSelect) {
        onLocationSelect({
          latitude: Number(data.latitude),
          longitude: Number(data.longitude),
        });
      } else if (data.type === 'JOB_SELECTED' && onJobSelect) {
        onJobSelect(data.job);
      }
    } catch (e) {}
  };

  if (Platform.OS === 'web') {
    return (
      <View style={[styles.container, { backgroundColor: isDark ? '#090d16' : '#f8fafc' }, style]} className={className}>
        <iframe
          srcDoc={leafletHtml}
          style={{ width: '100%', height: '100%', border: 'none' }}
          title="OpenStreetMap"
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#090d16' : '#f8fafc' }, style]} className={className}>
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: leafletHtml, baseUrl: 'https://ogadriver.ng' }}
        style={[styles.webView, { width: '100%', height: '100%', backgroundColor: isDark ? '#090d16' : '#f8fafc' }]}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        allowFileAccess={true}
        allowUniversalAccessFromFileURLs={true}
        mixedContentMode="always"
        // "software" rendering avoids the well-known Android WebView bug where
        // hardware-layer compositing shows Leaflet tiles as a blank canvas.
        androidLayerType="software"
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        onMessage={handleMessage}
        startInLoadingState={false}
      />
    </View>
  );
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  webView: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
});
