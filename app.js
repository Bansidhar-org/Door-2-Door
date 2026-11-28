"use strict";

const el = id => document.getElementById(id);
const controls = ["time", "budget", "priority", "walk"].map(el);
const days = [...document.querySelectorAll("[data-day]")];
const ticketButtons = [...document.querySelectorAll("[data-ticket]")];
const arrow = '<span class="arrow-icon" aria-hidden="true"></span>';
const comfortLevels = [
  {label: "Basic", weight: 1, routeId: middayRoute.id},
  {label: "Balanced", weight: 3},
  {label: "High", weight: 5, routeId: "cab"}
];
let comfortLevel = 0;
const priorityNames = {
  balanced: "the balance of fare, walking and transfers",
  time: "shortest midpoint travel time",
  cost: "lowest upper-end fare",
  comfort: "least walking plus a four-minute penalty per transfer"
};

let day = "weekday";
let selected = "";
let activeRoute;
let comparison;
let ticketDirection = "outbound";

function directions(origin, destination, travelMode) {
  const params = new URLSearchParams({ api: "1", origin, destination });
  if (travelMode) params.set("travelmode", travelMode);
  return "https://www.google.com/maps/dir/?" + params.toString();
}

function legDirections(leg) {
  return directions(stops[leg.from], stops[leg.to], legStyles[leg.mode].travelMode);
}

function routeDirections(route) {
  const transitLegs = route.legs.filter(leg => legStyles[leg.mode].travelMode === "transit");
  if (!transitLegs.length) {
    return { href: directions(stops.start, stops.mall, "driving"), label: "Driving directions" };
  }
  const label = route.id === "bus" ? "Bus directions"
    : route.id === "metro-cab" ? "Metro directions"
    : "Transit directions";
  return {
    href: directions(stops[transitLegs[0].from], stops[transitLegs.at(-1).to], "transit"),
    label
  };
}

function metroPair(route) {
  const rail = route.legs.filter(leg => legStyles[leg.mode].rail);
  return rail.length ? [rail[0].from, rail.at(-1).to] : null;
}

function metroDirections(pair) {
  return directions(stops[pair[0]], stops[pair[1]], "transit");
}

function hasShortMetroFare(pair) {
  return pair.includes("krPuram") && pair.includes("singayyanapalya");
}

function fareText(fare) {
  return fare ? "₹" + fare.join("–") : "Fare unmeasured";
}

function durationText(total) {
  return total ? total.join("–") + " min" : "Time unmeasured";
}

function stopName(key) {
  return mapPoints[key].name.replace(/ Metro$/, "");
}

function routeMetrics(route, travelDay, departure) {
  if (route === middayRoute) {
    return departure === "midday"
      ? { ...middayReport.outbound, walk: null, wait: null, ride: null, provenance: "Rider example" }
      : { fare: null, total: null, walk: null, wait: null, ride: null, provenance: "Midday example only" };
  }
  if (!route.sample) return {fare:null, walk:null, wait:null, ride:null, total:null, provenance:"Route only · fare and time unmeasured"};
  const { fare, walk } = route.sample;
  const ride = route.sample.ride[travelDay][departure];
  const wait = route.sample.wait.map(minutes => minutes + sampleWaitAdjustment[travelDay][departure]);
  const total = wait.map(minutes => walk + ride + minutes);
  return { fare, walk, ride, wait, total, provenance: "Demo values" };
}

function rankRoutes(config) {
  const { day, departure, cap, maxWalk, priority } = config;
  return routes.map(route => {
    const metrics = routeMetrics(route, day, departure);
    const { fare, total, walk } = metrics;
    const transfers = route.legs.filter(leg => leg.mode !== "walk").length - 1;
    const issues = [];
    if (!fare) issues.push(route.id === middayRoute.id ? "Midday example only" : "Fare unmeasured");
    else if (fare[0] > cap) issues.push("Over fare cap");
    else if (fare[1] > cap) issues.push("Fare may exceed cap");

    if (maxWalk < 99) {
      if (walk === null) issues.push("Walking unmeasured");
      else if (walk > maxWalk) issues.push("Over walking limit");
    }

    const comfortCost = walk === null ? null : walk + 2 * transfers;
    const comfortWeight = comfortLevels[config.comfortLevel ?? 1].weight;
    const scores = {
      balanced: comfortCost === null || !fare ? null : comfortWeight * comfortCost + fare[1] / 25,
      time: total ? (total[0] + total[1]) / 2 : null,
      cost: fare ? fare[1] : null,
      comfort: walk === null ? null : walk + 4 * transfers
    };
    const score = scores[priority];
    const fits = issues.length === 0;
    const eligible = fits && score !== null;
    const issue = issues[0] || (eligible ? "" : "Walking unmeasured");
    return { ...route, ...metrics, transfers, fits, eligible, issues, issue, score };
  }).sort((a, b) => Number(b.eligible) - Number(a.eligible)
    || (a.score ?? Infinity) - (b.score ?? Infinity)
    || (a.total?.[1] ?? Infinity) - (b.total?.[1] ?? Infinity));
}

function fitText(route, config) {
  const fareBasis = route.id === "cab" ? " for the car in this comparison."
    : route.id === "metro-cab" ? " for one metro passenger plus a cab in this comparison."
    : " per person in this comparison.";
  const fare = route.fare ? fareText(route.fare) + fareBasis : "Trip fare is unmeasured for this window.";
  const walk = route.walk === null
    ? "Walking time is unmeasured."
    : route.walk + " min of walking in the demo.";
  const limits = route.issues.length
    ? route.issues.join(". ") + "."
    : "The fare range fits your ₹" + config.cap + " cap."
      + (config.maxWalk < 99 ? " The walking time fits your limit." : "");
  return fare + " " + walk + " " + limits;
}

function renderedSteps(legs) {
  return legs.map(leg => {
    const style = legStyles[leg.mode];
    return `<li class="route-step">
      <span class="leg-mode" style="--leg-color:${style.color}">${style.label}</span>
      <div><strong>${leg.label}</strong><p>${leg.detail}</p></div>
      <a class="leg-map" href="${legDirections(leg)}" target="_blank" rel="noopener" aria-label="Open directions for ${leg.label} in Google Maps">Map ${arrow}</a>
    </li>`;
  }).join("");
}

function uberLink(from, to) {
  const location = key => ({
    latitude: mapPoints[key].ll[0],
    longitude: mapPoints[key].ll[1],
    addressLine1: mapPoints[key].name,
    addressLine2: "Bengaluru, Karnataka"
  });
  const params = new URLSearchParams({
    pickup: JSON.stringify(location(from)),
    "drop[0]": JSON.stringify(location(to))
  });
  return "https://m.uber.com/looking?" + params;
}

function cabProviders(from, to) {
  return [
    ["Uber", "Pickup and drop-off pins sent", "Open booking", uberLink(from, to)],
    ["Ola", "Enter trip details in Ola", "Open booking", "https://book.olacabs.com/"],
    ["Rapido", "Choose Cab in the rider app", "Open Rapido", "https://www.rapido.bike/"],
    ["Namma Yatri", "Choose Cab in the rider app", "Open Namma Yatri", "https://www.nammayatri.in/"]
  ];
}

function renderCrossing(id, title, message) {
  const note = el(id);
  note.hidden = !message;
  note.innerHTML = message ? '<strong><span aria-hidden="true">⚠</span> ' + title + '</strong><p>' + message + '</p>' : "";
}

function renderItinerary(route, leader, config, comfortPick) {
  const map = routeDirections(route);
  el("map-launch").href = map.href;
  el("map-launch").innerHTML = map.label + " " + arrow;
  el("map-launch").setAttribute("aria-label", map.label + " in Google Maps for " + route.name);
  el("itinerary-summary").textContent = route.name + " · " + route.service;
  el("route-steps").innerHTML = renderedSteps(route.legs);
  const pickupAtKrPuram = route.legs.some(leg => leg.from === "krPuram" && leg.mode === "cab");
  const boardAtKrPuram = route.legs.some(leg => leg.from === "krPuram" && leg.mode === "purple");
  renderCrossing("route-crossing", pickupAtKrPuram ? "KR Puram cab pickup" : "KR Puram metro access",
    pickupAtKrPuram ? krPuramPickup : boardAtKrPuram ? krPuramCrossing : "");
  el("itinerary-note").textContent = "Set your travel time and check the service in Maps. Mixed trips have a map link for each leg.";
  el("route-sources").innerHTML = route.sources.map(key => {
    const [label, href] = sources[key];
    return `<li><a href="${href}" target="_blank" rel="noopener">${label}</a></li>`;
  }).join("");

  el("explanation-benefit").textContent = route.benefit;
  el("explanation-constraint").textContent = route.constraint;
  el("explanation-fit").textContent = fitText(route, config);
  el("explanation-result").textContent = route === comfortPick
    ? route.id === middayRoute.id
      ? "Basic comfort uses a bus, one metro stop and a walk to the mall."
      : "High comfort picks one vehicle with the least walking in this comparison."
    : route.id === leader?.id
    ? "Ranks first in this comparison for " + priorityNames[config.priority] + "."
    : leader
      ? leader.name + " ranks first for your selected priority."
      : "The comparison has no ranked option for your current preferences.";
}

function renderTicket() {
  const rail = metroPair(activeRoute);
  const pair = rail || metroPair(middayRoute);
  if (ticketDirection === "return") pair.reverse();
  ticketButtons.forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.ticket === ticketDirection));
  });
  el("ticket-context").textContent = rail ? activeRoute.name : "Stations for the afternoon example";
  const stationPair = stopName(pair[0]) + " → " + stopName(pair[1]);
  el("ticket-pair").textContent = stationPair;
  el("whatsapp-pair").textContent = stationPair;
  el("metro-whatsapp").href = metroWhatsApp;
  renderCrossing("ticket-crossing", "KR Puram metro access", pair[0] === "krPuram" ? krPuramCrossing : "");
  el("ticket-fare").innerHTML = hasShortMetroFare(pair)
    ? '₹10 per person in the <a href="' + sources.shortFare[1] + '" target="_blank" rel="noopener">published fare guide</a>. Check the fare at checkout.'
    : "The ticketing app shows the fare for the full metro journey.";
  el("metro-ticket").href = metroDirections(pair);
  el("metro-ticket").setAttribute("aria-label", "Open metro trip from " + stopName(pair[0]) + " to " + stopName(pair[1]));
}

function renderCabProviders() {
  const pairs = { full: ["start", "mall"], short: ["krPuram", "mall"], return: ["mall", "start"] };
  const [from, to] = pairs[el("cab-trip").value];
  renderCrossing("cab-crossing", "KR Puram cab pickup", from === "krPuram" ? krPuramPickup : "");
  el("cab-providers").innerHTML = cabProviders(from, to).map(([name, detail, action, url]) => `
    <div class="provider">
      <div><strong>${name}</strong><small>${detail}</small></div>
      <a class="secondary-action" href="${url}" target="_blank" rel="noopener" aria-label="${action} for ${name}">${action} ${arrow}</a>
    </div>`).join("");
}

function renderOptions(options, leader) {
  el("option-count").textContent = options.filter(route => route.fits).length + " WITHIN LIMITS";
  el("options").innerHTML = options.map(route => {
    const map = routeDirections(route);
    const flag = route.issue
      ? `<span class="flag">${route.issue}</span>`
      : route.id === leader?.id ? '<span class="best">Top match</span>' : "";
    const fare = route.fare ? fareText(route.fare) + " · " : "";
    const changes = route.transfers + (route.transfers === 1 ? " transfer" : " transfers");
    return `<div class="route-card">
      <button class="option" data-route="${route.id}" aria-controls="route-details" aria-pressed="${route.id === activeRoute.id}">
        <span class="row"><span class="mode">${route.name}</span><span class="mins">${route.total ? durationText(route.total) : "—"}</span></span>
        <span class="service">${route.service}</span>
        <span class="row sub"><span>${fare}${changes}</span>${flag}</span>
        <span class="provenance">${route.provenance}</span>
      </button>
      <a class="route-map-link" href="${map.href}" target="_blank" rel="noopener" aria-label="${map.label} in Google Maps for ${route.name}" title="${map.label}">${arrow}</a>
    </div>`;
  }).join("");
}

function renderBreakdown(route) {
  const metrics = [
    [route.walk === null ? "Unmeasured" : route.walk + " min", "Walking"],
    [route.wait ? durationText(route.wait) : "Unmeasured", "Total waiting"],
    [route.ride === null ? "Unmeasured" : route.ride + " min", "Riding"],
    [route.fare ? fareText(route.fare) : "Unmeasured", "Total fare"]
  ];
  const summary = route.total
    ? route.provenance + " · " + durationText(route.total) + " door to door"
    : route.provenance;
  el("breakdown").innerHTML = `<div class="row breakdown-heading">
    <strong>${summary}</strong><a href="#route-details">Route steps ↓</a>
  </div><div class="metric-layout">
    ${metrics.map(([value, label]) => `<div><strong>${value}</strong>${label}</div>`).join("")}
  </div><p class="map-note">Dotted lines connect stops. Use the step links for navigation.</p>`;
}

function preferredComfortRoute(options, config) {
  if (config.priority !== "balanced") return null;
  const routeId = comfortLevels[config.comfortLevel]?.routeId;
  return options.find(route => route.id === routeId) || null;
}

function renderQuickGuide(leader, comfortPick) {
  el("quick-title").textContent = comfortPick ? comfortLevels[comfortLevel].label + " comfort pick" : "Best fit";
  el("quick-comfort").textContent = comfortLevels[comfortLevel].label;
  el("comfort-down").disabled = comfortLevel === 0;
  el("comfort-up").disabled = comfortLevel === comfortLevels.length - 1;

  el("quick-route").textContent = leader ? leader.name : "No route fits these limits";
  const walk = leader?.walk == null ? "walk unmeasured" : leader.walk + " min walking";
  const transfers = leader?.transfers === 1 ? "1 transfer" : (leader?.transfers ?? 0) + " transfers";
  el("quick-metrics").textContent = leader
    ? [walk, transfers, leader.provenance].join(" · ") + ". Safety unrated."
    : "Raise the fare cap or allow more walking.";
  if (comfortPick?.id === middayRoute.id) {
    el("quick-metrics").textContent = comfortPick.service + ". " + el("quick-metrics").textContent;
  }
  const limits = comfortPick?.issues.filter(issue => issue !== comfortPick.provenance) || [];
  if (limits.length) el("quick-metrics").textContent += " " + limits.join(". ") + ".";
  el("quick-steps").hidden = !leader;
  if (leader) el("quick-steps").dataset.pick = leader.id;
}

function update() {
  const [timeInput, budgetInput, priorityInput, walkInput] = controls;
  const config = {
    day, departure: timeInput.value, cap: Number(budgetInput.value),
    maxWalk: Number(walkInput.value), priority: priorityInput.value, comfortLevel
  };

  el("budget-value").textContent = "₹" + config.cap;
  const options = rankRoutes(config);
  const leader = options.find(route => route.eligible);
  const comfortPick = preferredComfortRoute(options, config);
  const recommended = comfortPick || leader;
  const previousId = activeRoute?.id;
  activeRoute = options.find(route => route.id === selected) || recommended || options[0];
  comparison = { config, route: activeRoute };

  renderQuickGuide(recommended, comfortPick);
  const displayedOptions = comfortPick
    ? [comfortPick, ...options.filter(route => route !== comfortPick)]
    : options;
  renderOptions(displayedOptions, recommended);
  renderBreakdown(activeRoute);
  renderItinerary(activeRoute, leader, config, comfortPick);
  el("route-note").textContent = comfortPick
    ? comfortLevels[comfortLevel].label + " comfort picks " + comfortPick.name + ". " + (comfortPick.issues.length ? comfortPick.issues.join(". ") + "." : "")
    : leader
    ? leader.name + " leads this comparison for " + priorityNames[config.priority] + "."
    : "No ranked option fits your current preferences.";
  el("assistant-context").textContent = "Currently viewing " + activeRoute.name + ". Ask about any of the pilot routes.";
  if (previousId !== activeRoute.id) {
    ticketDirection = "outbound";
    el("cab-trip").value = activeRoute.id === "metro-cab" ? "short" : "full";
  }
  renderTicket();
  renderCabProviders();
  renderTripMap(activeRoute);
}

function updateDay() {
  days.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.day === day)));
  update();
}

function renderAfternoon() {
  const { outbound, returning } = middayReport;
  const roundTrip = outbound.fare.map((fare, i) => fare + returning.fare[i]);
  el("report-grid").innerHTML = [
    ["Midday · to the mall", durationText(outbound.total), fareText(outbound.fare) + " per person"],
    ["Evening · back to BTM", durationText(returning.total), fareText(returning.fare) + " per person"],
    ["Both ways", fareText(roundTrip), "per person at the example fares"]
  ].map(([label, value, detail]) => `<div class="report-stat"><small>${label}</small><strong>${value}</strong><span>${detail}</span></div>`).join("");
  el("return-steps").innerHTML = renderedSteps(middayRoute.returnLegs);
  el("afternoon-return-ticket").href = metroDirections(["singayyanapalya", "krPuram"]);
}

days.forEach(button => button.addEventListener("click", () => {
  day = button.dataset.day;
  selected = "";
  updateDay();
}));
controls.forEach(control => control.addEventListener("input", () => {
  selected = "";
  update();
}));
for (const [suffix, direction] of [["down", -1], ["up", 1]]) {
  el("comfort-" + suffix).addEventListener("click", () => {
    comfortLevel = Math.max(0, Math.min(comfortLevels.length - 1, comfortLevel + direction));
    el("priority").value = "balanced";
    selected = "";
    update();
  });
}
el("quick-steps").addEventListener("click", () => {
  selected = el("quick-steps").dataset.pick;
  update();
});
ticketButtons.forEach(button => button.addEventListener("click", () => {
  ticketDirection = button.dataset.ticket;
  renderTicket();
}));
el("cab-trip").addEventListener("change", renderCabProviders);
el("use-afternoon").addEventListener("click", () => {
  el("time").value = "midday";
  selected = middayRoute.id;
  update();
  if (isMobileView()) {
    openMobileView("#route-options");
  } else {
    el("planner").scrollIntoView();
  }
});
el("options").addEventListener("click", event => {
  const option = event.target.closest("[data-route]");
  if (!option) return;
  selected = option.dataset.route;
  update();
  el("options").querySelector('[data-route="' + selected + '"]').focus({ preventScroll: true });
});

const mobileWidth = window.matchMedia("(max-width: 820px)");
const menuButton = el("mobile-menu-button");
const siteNavigation = el("site-navigation");
const mobileSections = document.querySelectorAll("[data-mobile-view]");
const viewLinks = siteNavigation.querySelectorAll("[data-view-link]");
const afternoonExample = el("afternoon");
const itinerary = el("route-details");

function isMobileView() {
  return mobileWidth.matches || document.body.classList.contains("phone-preview");
}

function setMenu(open) {
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
}

function syncMobileView(focusDestination = false) {
  const target = el(location.hash.slice(1));
  const view = target?.dataset.mobileView || "planner";
  const mobile = isMobileView();
  document.body.classList.toggle("mobile-navigation", mobile);
  if (mobile && afternoonExample.nextElementSibling === itinerary) {
    itinerary.after(afternoonExample);
  } else if (!mobile && itinerary.nextElementSibling === afternoonExample) {
    itinerary.before(afternoonExample);
  }
  setMenu(false);
  mobileSections.forEach(section => {
    section.classList.toggle("mobile-current", mobile && section.dataset.mobileView === view);
  });
  viewLinks.forEach(link => {
    if (mobile && link.hash === "#" + view) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });
  if (mobile && focusDestination) {
    const heading = (target?.dataset.mobileView ? target : el(view)).querySelector("h1, h2");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    el("site-shell").scrollTo({ top: 0, behavior: "instant" });
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  if (!mobile || view === "route-options") resizeTripMap(activeRoute);
}

function openMobileView(hash) {
  if (location.hash !== hash) history.pushState(null, "", hash);
  syncMobileView(true);
}

menuButton.addEventListener("click", () => {
  setMenu(menuButton.getAttribute("aria-expanded") !== "true");
});

document.addEventListener("click", event => {
  if (!isMobileView()) return;
  const link = event.target.closest('a[href^="#"]');
  if (link && !event.defaultPrevented && event.button === 0 && !event.metaKey &&
      !event.ctrlKey && !event.shiftKey && !event.altKey && el(link.hash.slice(1))?.dataset.mobileView) {
    event.preventDefault();
    openMobileView(link.hash);
  } else if (!menuButton.contains(event.target) && !siteNavigation.contains(event.target)) {
    setMenu(false);
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && menuButton.getAttribute("aria-expanded") === "true") {
    setMenu(false);
    menuButton.focus();
  }
});

window.addEventListener("hashchange", () => syncMobileView(isMobileView()));
mobileWidth.addEventListener("change", () => syncMobileView());

function setPhonePreview(enabled) {
  document.body.classList.toggle("phone-preview", enabled);
  el("phone-toolbar").hidden = !enabled;
  el("site-shell").scrollTop = 0;
  window.scrollTo(0, 0);
  syncMobileView();
  (enabled ? el("close-phone") : el("open-phone")).focus({ preventScroll: true });
}

el("open-phone").addEventListener("click", () => setPhonePreview(true));
el("close-phone").addEventListener("click", () => setPhonePreview(false));

renderAfternoon();
syncMobileView();
updateDay();
function selectGuideRoute(id, comfort) {
  if (comfort !== undefined) comfortLevel = comfort;
  selected = id;
  update();
}
const answerTripQuestion = createTripGuide(() => comparison, selectGuideRoute);
initAssistant(answerTripQuestion);
