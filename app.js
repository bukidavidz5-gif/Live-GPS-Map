// Alap koordináta (ha a böngésző nem kap GPS-t, innen indul)
let currentPos = { lat: 46.3594, lng: 17.7968, speedKmh: 0 };
let isGhostMode = false;
let radarRadius = 5000;
let selfMarker = null;
let radarCircle = null;
const otherMarkers = new Map();

// Térkép inicializálása (OpenStreetMap)
const map = L.map("map", { zoomControl: true }).setView([currentPos.lat, currentPos.lng], 14);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: "&copy; OpenStreetMap"
}).addTo(map);

const selfIcon = L.divIcon({
  className: "",
  html: '<div class="self-dot"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9]
});

const otherIcon = L.divIcon({
  className: "",
  html: '<div class="other-dot"></div>',
  iconSize: [14, 14],
  iconAnchor: [7, 7]
});

// Közeli felhasználók (kezdetben a saját pozíciód körül generálva)
const simulatedUsers = [
  { id: "u1", name: "Péter", mode: "Autó", speed: 48, dLat: 0.0045, dLng: 0.0052, vLat: 0.00018, vLng: -0.00012 },
  { id: "u2", name: "Anna", mode: "Séta", speed: 5, dLat: -0.0032, dLng: 0.0028, vLat: 0.00004, vLng: 0.00005 },
  { id: "u3", name: "Bence", mode: "Kerékpár", speed: 19, dLat: 0.0021, dLng: -0.0046, vLat: -0.00011, vLng: 0.00014 },
  { id: "u4", name: "Kata", mode: "Áll", speed: 0, dLat: -0.0055, dLng: -0.0031, vLat: 0, vLng: 0 }
];

function distanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function updateSelfOnMap() {
  if (isGhostMode) {
    if (selfMarker) {
      map.removeLayer(selfMarker);
      selfMarker = null;
    }
    if (radarCircle) {
      map.removeLayer(radarCircle);
      radarCircle = null;
    }
    document.getElementById("speedValue").textContent = "—";
    return;
  }

  const latLng = [currentPos.lat, currentPos.lng];
  if (!selfMarker) {
    selfMarker = L.marker(latLng, { icon: selfIcon })
      .addTo(map)
      .bindPopup("<strong>Te</strong><br>Aktív pozíció");
  } else {
    selfMarker.setLatLng(latLng);
  }

  if (!radarCircle) {
    radarCircle = L.circle(latLng, {
      radius: radarRadius,
      color: "#3b82f6",
      fillColor: "#3b82f6",
      fillOpacity: 0.08,
      weight: 1.5
    }).addTo(map);
  } else {
    radarCircle.setLatLng(latLng).setRadius(radarRadius);
  }

  document.getElementById("speedValue").textContent = Math.round(currentPos.speedKmh || 0);
}

function updateNearbyUsers() {
  const strip = document.getElementById("nearbyStrip");
  strip.innerHTML = "";
  let inRangeCount = 0;

  simulatedUsers.forEach((u) => {
    u.dLat += u.vLat;
    u.dLng += u.vLng;

    // Visszafordulás, ha túl messzire menne
    if (Math.abs(u.dLat) > 0.015) u.vLat *= -1;
    if (Math.abs(u.dLng) > 0.015) u.vLng *= -1;

    const lat = currentPos.lat + u.dLat;
    const lng = currentPos.lng + u.dLng;
    const dist = Math.round(distanceMeters(currentPos.lat, currentPos.lng, lat, lng));

    if (dist <= radarRadius) {
      inRangeCount++;
      let marker = otherMarkers.get(u.id);
      const popupHtml = `<strong>${u.name}</strong> (${u.mode})<br>${u.speed} km/h · ${dist} m`;

      if (!marker) {
        marker = L.marker([lat, lng], { icon: otherIcon }).addTo(map).bindPopup(popupHtml);
        otherMarkers.set(u.id, marker);
      } else {
        marker.setLatLng([lat, lng]).setPopupContent(popupHtml);
      }

      const chip = document.createElement("div");
      chip.className = "user-chip";
      chip.textContent = `${u.name} (${u.mode}) · ${dist} m`;
      chip.onclick = () => {
        map.setView([lat, lng], 16);
        marker.openPopup();
      };
      strip.appendChild(chip);
    } else if (otherMarkers.has(u.id)) {
      map.removeLayer(otherMarkers.get(u.id));
      otherMarkers.delete(u.id);
    }
  });

  document.getElementById("nearbyCount").textContent = inRangeCount;
}

// Saját valós GPS követése
if ("geolocation" in navigator) {
  navigator.geolocation.watchPosition(
    (pos) => {
      currentPos.lat = pos.coords.latitude;
      currentPos.lng = pos.coords.longitude;
      currentPos.speedKmh = pos.coords.speed ? pos.coords.speed * 3.6 : 0;
      updateSelfOnMap();
      updateNearbyUsers();
    },
    () => {
      updateSelfOnMap();
      updateNearbyUsers();
    },
    { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
  );
} else {
  updateSelfOnMap();
  updateNearbyUsers();
}

// Gombok és események
document.getElementById("centerBtn").onclick = () => {
  map.setView([currentPos.lat, currentPos.lng], 15);
};

document.getElementById("radiusSelect").onchange = (e) => {
  radarRadius = Number(e.target.value);
  updateSelfOnMap();
  updateNearbyUsers();
};

const publicBtn = document.getElementById("publicModeBtn");
const ghostBtn = document.getElementById("ghostModeBtn");
const statusText = document.getElementById("gpsStatusText");

publicBtn.onclick = () => {
  isGhostMode = false;
  publicBtn.classList.add("active");
  ghostBtn.classList.remove("active");
  statusText.textContent = "● Pozíció megosztása AKTÍV";
  statusText.classList.remove("ghost");
  updateSelfOnMap();
};

ghostBtn.onclick = () => {
  isGhostMode = true;
  ghostBtn.classList.add("active");
  publicBtn.classList.remove("active");
  statusText.textContent = "👻 Szellem mód (Rejtett)";
  statusText.classList.add("ghost");
  updateSelfOnMap();
};

document.getElementById("chatForm").onsubmit = (e) => {
  e.preventDefault();
  const nick = document.getElementById("nickInput").value.trim() || "Te";
  const msgInput = document.getElementById("msgInput");
  const text = msgInput.value.trim();
  if (!text) return;

  const log = document.getElementById("chatLog");
  const item = document.createElement("div");
  item.className = "chat-msg";
  item.innerHTML = `<strong>${nick}:</strong> ${text}`;
  log.appendChild(item);
  log.scrollTop = log.scrollHeight;
  msgInput.value = "";
};

// Mozgás frissítése 2 másodpercenként
setInterval(updateNearbyUsers, 2000);
