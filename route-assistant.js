"use strict";

function routeNamedIn(question, options) {
  const byId = id => options.find(route => route.id === id);
  if (/silk board feeder|\bv\s*[- ]?mf[- ]?1c\b|\bfeeder\b/.test(question)) return byId("bus-metro");
  if (/\bbus\s*(?:\+|and|then|to|plus|followed by)\s*(?:the )?metro\b|\bbmtc bus metro\b/.test(question)) return byId(middayRoute.id);
  if (/metro.{0,12}(?:cab|taxi)|short (?:cab|taxi)|last mile (?:cab|taxi)|(?:cab|taxi) from kr puram|kr puram to (?:the )?(?:mall|phoenix).{0,20}(?:cab|taxi)|rail.{0,12}cab/.test(question)) return byId("metro-cab");
  if (/metro only|only (?:by )?metro|metro.{0,9}walk|all metro/.test(question)) return byId("metro-walk");
  if (/cab.?only|direct cab|cab end to end|\buber\b|\bola\b|\brapido\b|namma yatri|\b(?:cabs?|taxis?)\b|high comfort/.test(question)) return byId("cab");
  if (/bus.?only|only (?:the )?bus|direct bus/.test(question)) return byId("bus");
  if (/500\s*-?\s*[al]\b|afternoon (?:trip|example)|midday (?:trip|example)|ba[iy]+appanahalli/.test(question)) return byId(middayRoute.id);
  return null;
}

function cabPriceAnswer(route, returning, shortRide = false, includeTime = false) {
  const from = shortRide ? "krPuram" : returning ? "mall" : "start";
  const to = returning && !shortRide ? "start" : "mall";
  const trip = mapPoints[from].name + " to " + mapPoints[to].name;
  let text;
  if (shortRide) {
    text = "For the cab leg from " + trip + ", check the app for a quote. The demo has no separate fare for that short ride.";
  } else if (returning) {
    text = "For a direct cab from " + trip + ", check a return quote in the app. The demo’s " + fareText(route.fare) + " range covers the outbound ride only.";
  } else {
    text = "A direct cab from " + trip + " has a demo estimate of " + fareText(route.fare) + " one way for the whole car.";
  }
  if (includeTime && !returning && !shortRide && route.total) text += " The demo travel time is " + durationText(route.total) + ".";
  return {
    text: text + " Open a provider to check its current cab fare before booking.",
    links: cabProviders(from, to).map(([name, , , url]) => ["Open " + name, url])
  };
}

function routeAnswer(rawQuestion, context, returning = false) {
  const q = rawQuestion.toLowerCase().replace(/[‐‑–—]/g, "-").trim();
  const returnTrip = returning || /\b(return(?:ing)?|back home|going back|come back|round trip)\b/.test(q);
  const departure = /\b(morning|8 am)\b/.test(q) ? "morning"
    : /\b(midday|afternoon|noon)\b/.test(q) ? "midday"
    : /\b(evening|night)\b/.test(q) ? "evening" : context.config.departure;
  const priority = /cheap|low(?:est)? (?:cost|fare)|save money/.test(q) ? "cost"
    : /fast(?:est|er)?|quick(?:est|er)?|shortest/.test(q) ? "time"
    : /\bcomfort\b|least walk|fewest transfer/.test(q) ? "comfort" : context.config.priority;
  const config = { ...context.config, departure, priority };
  const options = rankRoutes(config);
  const leader = options.find(route => route.eligible);
  const namedRoute = routeNamedIn(q, options);
  const route = namedRoute || options.find(option => option.id === context.route.id);
  const wantsRail = /metro|train|platform|purple|yellow|green/.test(q);
  const wantsBus = /\bbus\b|500\s*-?\s*[al]\b|mf[- ]?1c/.test(q);
  const wantsFare = /\b(fares?|costs?|prices?|pricings?|charges?|rates?|quotes?|estimate|rupees?|expensive)\b|how much(?! time)|₹/.test(q);
  const wantsTime = /duration|how long|\b(time|arrival|minutes?|mins|when|wait(?:ing)?)\b/.test(q);
  const wantsTicket = /\b(ticket|tickets|book|booking|qr)\b/.test(q);
  const wantsWalk = /walk|exit|entrance|gate|last mile|from the metro/.test(q);
  const wantsComparison = /why|pros|constraints?|trade.?off|compare|which (?:option|route)|best|cheap|fastest|shortest|comfort|crowd|seat/.test(q);
  const answer = (text, links = []) => ({ text, links });

  const wholeTrip = "Entire trip from BTM 3rd Cross";
  const fromSingayyanapalya = "Walk from Singayyanapalya Metro to the mall";
  const namesMall = /phoenix|\bmall\b/.test(q);
  const namesSingayyanapalya = /sing[a-z ]{0,13}pal(?:ya|lya|lia)/.test(q);

  const shortCab = route.id === "metro-cab" && /(?:short|last mile) (?:cab|taxi)|(?:cab|taxi) from kr puram|kr puram to (?:the )?(?:mall|phoenix)/.test(q);
  if ((route.id === "cab" || shortCab) && (wantsFare || wantsTicket || /live|right now|per (?:car|person)|both ways|round trip|cheapest|surge/.test(q)) && !wantsBus) {
    return cabPriceAnswer(route, returnTrip, shortCab, wantsTime);
  }

  if (/whats\s*app|\bwp\b/.test(q)) {
    const relevantRail = metroPair(returnTrip ? middayRoute : route);
    const pair = /kr\s*pura|krishnarajapura/.test(q) && !returnTrip
      ? metroPair(middayRoute) : relevantRail || metroPair(middayRoute);
    if (returnTrip) pair.reverse();
    return answer("Open Namma Metro WhatsApp and send Hi. Choose QR Tickets, then Buy Ticket. Select "
      + stopName(pair[0]) + " as the start and " + stopName(pair[1])
      + " as the destination. Choose the number of passengers if prompted, review the fare and pay. Scan the QR ticket from the chat at the station gates.",
      [["Open Namma Metro WhatsApp", metroWhatsApp], ["Official ticketing info", "https://english.bmrc.co.in/tickets/"]]);
  }

  if (!returnTrip && namesMall && (namesSingayyanapalya || /which exit|mall entrance/.test(q)) && wantsWalk) {
    return answer(walkToMall.detail, [["Walk to Phoenix Marketcity in Google Maps", legDirections(walkToMall)]]);
  }
  if (!wantsTime && !wantsFare && /entire trip|full trip|whole trip/.test(q)) {
    return answer((returnTrip ? "Return to BTM 3rd Cross" : route.name) + "\n\n" + (returnTrip ? middayRoute.returnLegs : route.legs).map((leg, index) =>
      (index + 1) + ". " + leg.label + ". " + leg.detail).join("\n\n"),
      [["View route steps and maps", "#route-details"]]);
  }
  if (namesMall && !returnTrip && /how (?:to|do i|can i)|directions?/.test(q)
    && !/from btm|kr\s*pura|krishnarajapura|500\s*-|cab|by bus/.test(q)) {
    return { text: "Where are you starting?", links: [], choices: [wholeTrip, fromSingayyanapalya] };
  }
  if (/kr\s*pura|krishnarajapura/.test(q) && /pick.?up|cross|u.turn|which side|tin factory/.test(q)) {
    if (/cab|taxi|uber|pick.?up|u.turn/.test(q)) {
      return answer(krPuramPickup, [["Cab booking", "#bookings"]]);
    }
    return answer(krPuramCrossing + " Board the Purple Line towards Whitefield (Kadugodi) for Singayyanapalya.",
      [["KR Puram to Singayyanapalya in Maps", metroDirections(metroPair(middayRoute))]]);
  }

  if (/\b(live|right now|real.?time|current quote|available now)\b/.test(q)) {
    if (/cab|uber|ola|rapido|namma yatri|quote/.test(q) || (!wantsBus && !wantsRail && route.legs.some(leg => leg.mode === "cab"))) {
      return answer("Open the provider for its current cab fare and pickup time. The dashboard's cab numbers are demo values.",
        [["Cab provider links", "#bookings"]]);
    }
    return answer("Check live bus arrivals in Namma BMTC and current metro service in the operator's app. The dashboard shows route steps and example or demo travel times.",
      [sources.liveBus, sources.metroTimes]);
  }

  if (/ba[iy]+appanahalli|bayapanahali/.test(q)) {
    return answer("Baiyappanahalli is three Purple Line stops from Singayyanapalya. The fare guide lists ₹20 for that pair and ₹10 for KR Puram to Singayyanapalya. The afternoon example boards at KR Puram Metro.",
      [sources.baiyappanahalliFare, sources.shortFare]);
  }

  if (/tin factory/.test(q) && /station|metro|where|transfer/.test(q)) {
    return answer("The example uses the KR Pura Railway Station bus stop, then walks to KR Puram Metro. The Tin Factory area has Benniganahalli Metro, a separate stop on the Purple Line. On 500-L towards Tin Factory, get off at KR Pura Railway Station to use the one-stop metro leg in the example.",
      [sources.busRoute, sources.metro]);
  }

  if (returnTrip && (!namedRoute || namedRoute.id === middayRoute.id) && (wantsTime || wantsFare || /round trip/.test(q))) {
    const { outbound, returning } = middayReport;
    const roundTrip = outbound.fare.map((fare, i) => fare + returning.fare[i]);
    return answer("The rider's evening return example is " + durationText(returning.total) + " at about "
      + fareText(returning.fare) + " per person. At the example fares, both ways total "
      + fareText(roundTrip) + ". The return uses Singayyanapalya → KR Puram and a BTM-bound bus.",
    [["Evening return steps", "#afternoon"]]);
  }

  if (returnTrip && namedRoute && namedRoute.id !== middayRoute.id) {
    return answer("The pilot has a return itinerary and timing example for 500-A or 500-L + metro. For a cab return, choose Phoenix Marketcity to BTM 3rd Cross in the booking section.",
      [["Return example", "#afternoon"], ["Cab booking", "#bookings"]]);
  }

  const itinerary = returnTrip ? middayRoute.returnLegs : route.legs;
  const trainLegs = itinerary.filter(leg => legStyles[leg.mode].rail);
  const busLegs = itinerary.filter(leg => leg.mode === "bus");
  const pair = trainLegs.length ? [trainLegs[0].from, trainLegs.at(-1).to] : null;

  if (wantsTicket && wantsBus && !wantsRail && !/cab/.test(q)) {
    return answer("For the BMTC leg, confirm the bus number and destination with the conductor and ask for a ticket to your stop.", [sources.liveBus]);
  }

  if (wantsTicket || (wantsRail && wantsFare && !/whole|total|trip|journey/.test(q))) {
    if (/cab|uber|ola|rapido|taxi/.test(q)) {
      return answer("Choose the ride in the booking section, then open a provider to check its fare. The provider handles booking.",
        [["Cab providers", "#bookings"]]);
    }
    const ticketPair = pair || metroPair(middayRoute);
    const introduction = pair ? "Metro ticket" : "Afternoon example metro ticket";
    const fare = hasShortMetroFare(ticketPair) ? " The demo fare guide lists ₹10 per person for this pair. Confirm the current fare before paying." : " Check the current fare for this station pair when buying the ticket.";
    return answer(introduction + " from " + stopName(ticketPair[0]) + " to " + stopName(ticketPair[1]) + "." + fare
      + " On Android, select the metro result in Google Maps, tap Book, and confirm quantity and your phone number.",
      [["Open metro trip", metroDirections(ticketPair)], sources.mapsTicket]);
  }

  if (wantsComparison) {
    const comfortPick = preferredComfortRoute(options, config);
    const compared = namedRoute || comfortPick || leader || route;
    const status = compared === comfortPick
      ? compared.name + " is the " + comfortLevels[config.comfortLevel].label + " comfort pick."
      : compared.id === leader?.id
      ? compared.name + " ranks first for " + priorityNames[priority] + "."
      : compared.name + ".";
    return answer(status + " " + fitText(compared, config) + "\n\n"
      + compared.benefit + "\n\n" + compared.constraint
      + (/crowd|seat/.test(q) ? " The pilot has no live crowd or seating data." : ""),
      [["Compare route options", "#planner"]]);
  }

  if (wantsWalk && /how (?:far|long|much)|distanc|meters?|metres?|minutes?/.test(q)) {
    if (/last|mall|singayyanapalya/.test(q)) {
      return answer("Open walking directions from Singayyanapalya Metro to Phoenix Marketcity for the distance and time to your chosen entrance.",
        [["See the walk in Maps", legDirections(walkToMall)]]);
    }
    return answer(route.walk != null ? route.name + " includes about " + route.walk + " minutes of walking in the demo."
      : "The rider example has no measured walking time. Check each walking leg in Maps.",
      itinerary.filter(leg => leg.mode === "walk").map(leg => [leg.label, legDirections(leg)]));
  }
  if (wantsWalk) {
    const walkingLegs = itinerary.filter(leg => leg.mode === "walk");
    if (walkingLegs.length) {
      return answer(walkingLegs.map(leg => leg.label + ". " + leg.detail).join("\n\n"),
        walkingLegs.map(leg => [leg.label, legDirections(leg)]));
    }
    return answer("Take the cab to your chosen mall entrance. Check the drop-off pin in the ride app.",
      [["Cab providers", "#bookings"]]);
  }

  if (wantsBus && wantsFare && !wantsRail) {
    if (route.id === "bus") {
      return answer("The bus-only option uses a demo fare of " + fareText(route.fare)
        + ". Check the fare for your stops in Namma BMTC.", [sources.liveBus]);
    }
    return answer("The dashboard does not have a separate fare for the bus leg. "
      + "The afternoon example is " + fareText(middayReport.outbound.fare)
      + " for the combined one-way trip. Check your bus fare in Namma BMTC.", [sources.liveBus]);
  }

  if (wantsTime || wantsFare) {
    const time = route.total ? durationText(route.total) + " door to door." : "Time is unmeasured for this window.";
    const fare = route.fare ? " Fare in the comparison is " + fareText(route.fare) + "." : " Fare is unmeasured for this window.";
    const wait = /\bwait(?:ing)?\b/.test(q)
      ? route.wait ? " Waiting in the demo is " + durationText(route.wait) + "." : " Waiting has no separate measurement."
      : "";
    return answer(route.name + " · " + route.provenance + ". " + time + fare + wait,
      route.id === "cab" ? [["Live cab quotes in provider apps", "#bookings"]] : [["Compare trips", "#planner"]]);
  }

  if (wantsBus || wantsRail || /\b(board|step|transfer|directions?|alight)\b|get off|how (?:to|do i) (?:go|get|reach|travel)/.test(q)) {
    const requestedLegs = wantsBus && !wantsRail ? busLegs
      : wantsRail && !wantsBus ? trainLegs
      : itinerary.filter(leg => leg.mode !== "walk");
    if (!requestedLegs.length) {
      const fallback = wantsBus
        ? middayRoute.legs.find(leg => leg.mode === "bus")
        : middayRoute.legs.find(leg => leg.mode === "purple");
      return answer(route.name + " uses no " + (wantsBus ? "bus" : "metro") + " leg. For the afternoon option, "
        + fallback.detail, [[fallback.label, legDirections(fallback)]]);
    }
    const text = requestedLegs.map(leg => leg.label + "\n" + leg.detail).join("\n\n");
    return answer(text, requestedLegs.map(leg => [leg.label, legDirections(leg)]));
  }

  if (namedRoute?.id === "cab") return cabPriceAnswer(route, returnTrip);

  return {text: "I couldn’t match that question to a detail in this pilot. Which part of the BTM–Phoenix trip are you asking about?", links: [], choices: ["Which metro from BTM?", "Which bus from BTM?", "Walk from Singayyanapalya Metro to the mall", "How much is the return trip?"]};
}

function initAssistant(answerTrip) {
  const form = document.getElementById("chat-form");
  const input = document.getElementById("chat-question");
  const log = document.getElementById("transcript");

  function addMessage(kind, text, links = [], choices = []) {
    const message = document.createElement("article");
    message.className = "message " + kind;
    const name = document.createElement("strong");
    name.textContent = kind === "question" ? "You" : "Route assistant";
    const copy = document.createElement("p");
    copy.textContent = text;
    message.append(name, copy);

    if (links.length || choices.length) {
      const actions = document.createElement("div");
      actions.className = "message-links";
      guideLinks(actions, {links, choices}, ask);
      message.append(actions);
    }
    log.append(message);
    log.scrollTop = log.scrollHeight;
  }

  function ask(question) {
    addMessage("question", question);
    const result = answerTrip(question);
    addMessage("answer", result.text, result.links, result.choices);
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question) return;
    ask(question);
    input.value = "";
  });

  document.querySelectorAll("[data-question]").forEach(button => {
    button.addEventListener("click", () => ask(button.dataset.question));
  });
}
