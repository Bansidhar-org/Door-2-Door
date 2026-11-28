"use strict";

let tripMap;
let routeLayer;
let mappedRoute;

function renderTripMap(route) {
  if (route.id === mappedRoute) return;
  mappedRoute = route.id;

  const container = document.getElementById("route-map");
  const status = document.getElementById("map-status");
  container.setAttribute("aria-label", "Map of boarding stops and transfers for " + route.name);

  if (!window.L) {
    status.textContent = "Map tiles are unavailable. Open directions to view the trip.";
    return;
  }

  if (!tripMap) {
    tripMap = L.map(container, { scrollWheelZoom: false, zoomControl: true });
    const basemap = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      referrerPolicy: "strict-origin-when-cross-origin"
    });
    basemap.on("tileload", () => { status.hidden = true; });
    basemap.on("tileerror", () => {
      if (!status.hidden) status.textContent = "Map tiles are unavailable. Open directions to view the trip.";
    });
    basemap.addTo(tripMap);
    routeLayer = L.layerGroup().addTo(tripMap);
  }

  const stopIds = [route.legs[0].from, ...route.legs.map(leg => leg.to)];
  const locations = stopIds.map(id => mapPoints[id]);
  routeLayer.clearLayers();

  route.legs.forEach((leg, i) => {
    L.polyline([locations[i].ll, locations[i + 1].ll], {
      color: legStyles[leg.mode].color,
      weight: 3,
      opacity: 0.85,
      dashArray: "4 6",
      interactive: false
    }).addTo(routeLayer);
  });

  locations.forEach((point, i) => {
    const icon = L.divIcon({
      className: i === 0 || i === locations.length - 1 ? "waypoint endpoint-waypoint" : "waypoint",
      html: String(i + 1),
      iconSize: [25, 25],
      iconAnchor: [12, 12]
    });
    L.marker(point.ll, { title: point.name, alt: point.name, icon })
      .bindPopup(point.name)
      .addTo(routeLayer);
  });

  tripMap.fitBounds(locations.map(point => point.ll), {
    paddingTopLeft: [34, 36], paddingBottomRight: [34, 58], maxZoom: 15
  });
}

function resizeTripMap(route) {
  if (!tripMap) return;
  tripMap.invalidateSize({ pan: false });
  mappedRoute = undefined;
  renderTripMap(route);
}
