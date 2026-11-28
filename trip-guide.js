"use strict";

function tripWords(input) {
  return input.toLowerCase().replace(/[’']/g, "").replace(/[.?!,‐‑–—-]/g, " ")
    .replace(/\bb\s*t\s*m\b/g, "btm").replace(/\br\s*v\s*(?:road|rd)\b/g, "rv road")
    .replace(/\bk\s*r\s*pura(?:m)?\b|\bkrishnarajapur(?:a|am)\b/g, "kr puram")
    .replace(/\bsing[a-z ]{0,13}pall?y?a\b|\bsingyanpallya\b/g, "singayyanapalya")
    .replace(/\b(?:subway|railway metro)\b/g, "metro").replace(/\s+/g, " ").trim();
}

function guideLinks(container, result, ask) {
  for (const [label, href] of result.links || []) {
    const link = document.createElement("a");
    link.className = "text-action";
    link.textContent = label;
    link.href = href;
    if (href.startsWith("https:")) {
      link.target = "_blank";
      link.rel = "noopener";
    }
    container.append(link);
  }
  for (const choice of result.choices || []) {
    const button = document.createElement("button");
    button.className = "secondary-action";
    button.type = "button";
    button.textContent = choice;
    button.onclick = () => ask(choice);
    container.append(button);
  }
}

// Keep the place and direction of travel across short follow-up questions.
function createTripGuide(getContext, chooseRoute) {
  let routeId, step = 0, returning = false, last;
  function ask(input) {
    let context = getContext();
    if (routeId !== context.route.id) {
      routeId = context.route.id;
      step = 0;
      returning = false;
      last = null;
    }
    const q = tripWords(input);
    if (!q) return { text: "What would you like to know about the trip?" };
    if (/^(?:please )?(?:repeat(?: that)?|say (?:that |it )?again|last step again)$/.test(q) && last) return last;

    const parts = q.split(/\s+(?:and|also|then)\s+(?=(?:which|where|what|how|when|can i|do i|is there)\b)/);
    if (parts.length > 1) {
      const replies = parts.map(ask);
      last = {
        text: replies.map(r => r.text).join("\n\n"),
        links: [...new Map(replies.flatMap(r => r.links || []).map(link => [link[1], link])).values()],
        choices: replies.flatMap(r => r.choices || [])
      };
      return last;
    }
    const rail = /\b(metro|train|rail|line|station|platform|yellow|green|purple)\b/.test(q);
    const bus = /\bbus(?:es)?\b|\b500\s*[al]\b|feeder/.test(q);
    const btm = /\bbtm\b/.test(q);
    const back = /\b(return(?:ing)?|homeward|westbound|back home|way home|going home|take me home|head home|back to btm|to btm|way back|going back|come back|get back|go home|returning home)\b/.test(q);
    const reset = /^(?:take me to phoenix(?: marketcity)?|start (?:trip|again)|basic comfort|plan my trip)$/.test(q);
    const high = /^(?:high comfort|direct cab|end to end cab)$/.test(q);
    const afterBus = /after.{0,22}(?:bus|500)|(?:bus|500).{0,18}(?:first|then|before)|\bkr puram\b/.test(q);
    if (btm && !rail && !bus && !back && /where.{0,20}board|boarding point|what.{0,14}catch/.test(q) && !/cab|taxi/.test(q)) {
      last = {text:"Are you starting by metro or by bus from BTM 3rd Cross?", choices:["Which metro from BTM?", "Which bus from BTM?"]};
      return last;
    }
    const fromBTM = !back && !afterBus && rail && !bus && (btm || /metro first|rail first|starting by metro|metro only|all metro|near (?:home|3rd cross)|from (?:home|3rd cross)|yellow line/.test(q));
    const fromRailTransfer = /rv road|majestic|madavara|green line/.test(q);
    const specific = routeNamedIn(q, routes);
    // A question about the return estimate need not change the active outbound itinerary.
    const priorReturn = last?.planning?.returning && last.planning.routeId === routeId;
    const returnFollowUp = priorReturn && /^(?:and |what about |and what about )?(?:the )?(?:max(?:imum)?|min(?:imum)?)(?: time| wait| fare)?$/.test(q);
    if (back || returnFollowUp) {
      const returnContext = specific ? {...context, route:specific} : context;
      const planned = planningAnswer(q, returnContext, true, last);
      if (planned) { last = planned; return last; }
    }
    const basicBus = bus && btm && !specific;
    let nextId;
    if (back) {
      returning = true;
      nextId = (specific?.id === "cab" || (!specific && routeId === "cab" && !rail && !bus)) ? "cab" : middayRoute.id;
    }
    else if (high || reset || fromBTM || fromRailTransfer || specific || afterBus || basicBus || /from btm/.test(q)) {
      const keepsCabDirection = returning && routeId === "cab" && specific?.id === "cab"
        && !high && !reset && !/from btm|to (?:the )?(?:phoenix|mall)|outbound/.test(q);
      returning = keepsCabDirection;
      if (high) nextId = "cab";
      else if (reset) nextId = middayRoute.id;
      else if (specific) nextId = specific.id;
      else if (fromBTM || fromRailTransfer) nextId = routeId === "metro-cab" ? routeId : "metro-walk";
      else if (afterBus || bus) nextId = middayRoute.id;
    }
    if (nextId && (nextId !== routeId || reset || high)) {
      step = 0;
      chooseRoute(nextId, high ? 2 : reset ? 0 : undefined);
      context = getContext();
      routeId = context.route.id;
    }
    const directCab = routeId === "cab";
    const legs = returning && directCab
      ? [{mode:"cab", from:"mall", to:"start", label:"Take a cab back to BTM 3rd Cross", detail:"Confirm the pickup at Phoenix Marketcity and the drop-off at BTM 3rd Cross."}]
      : returning ? middayRoute.returnLegs : context.route.legs;
    if (back || reset || high) step = 0;
    const indices = legs.map((_, i) => i);
    const railSteps = indices.filter(i => legStyles[legs[i].mode].rail);
    const busStep = legs.findIndex(leg => leg.mode === "bus");
    const legReply = (i, prefix = "", extra = "") => {
      step = i;
      const leg = legs[i];
      return {text: prefix + leg.label + ". " + leg.detail + extra,
        links: [[leg.label + " in Maps", legDirections(leg)]]};
    };

    function answer(part) {
      const pattern = tripWords(part);
      const next = /^(?:and )?(?:then|and then|next(?: step)?|continue|what(?:s| is)? next|what (?:do i do |comes )?(?:next|after (?:this|that))|after that)(?: please)?$/.test(pattern);
      const previous = /^(?:previous(?: step)?|go back one)$/.test(pattern);
      if (high) return cabPriceAnswer(context.route, false);
      if (next || previous || reset || /^(?:take me home|return trip|go back to btm|head home|current step|where am i in the trip)$/.test(pattern)) {
        const i = Math.min(legs.length - 1, Math.max(0, step + (next ? 1 : previous ? -1 : 0)));
        return legReply(i, "Step " + (i + 1) + " of " + legs.length + ". ");
      }
      const planning = planningAnswer(pattern, context, returning, last);
      if (planning) return planning;
      if (/from (?:the )?metro/.test(pattern) && /mall|phoenix/.test(pattern) && !returning) return routeAnswer(part, context);
      const station = /majestic|rv road|station|rail|metro|train|line|platform/.test(pattern);
      const platform = /platform/.test(pattern);
      const alight = /get (?:off|down)|alight|deboard|leave the train|drop me|where to exit/.test(pattern);
      const information = /round trip|budget|duration|how far|distance|ticket|book|whats\s*app|\bwp\b|fare|price|cost|rupee|how much|how long|time|minutes?|live|when|last train|first train|running|delay|frequency|compare|comfort|crowd|seats?|cheapest|fastest|best route|pros|cons|entire trip|whole trip|full trip|pick\s?up|cross|u turn/.test(pattern.replace(/3rd cross/g, "third street"));
      if (/last train|first train|what time.{0,18}train|frequency|next train|next bus|bus.{0,12}(?:arrive|due)|delay|running (?:now|today)/.test(pattern) && !/which|board|pick/.test(pattern)) {
        return {text:"Check the operator for the next departure and service changes at your boarding stop. This demo has no live departure feed.", links:[/bus/.test(pattern) ? sources.liveBus : sources.metroTimes]};
      }
      if (/missed (?:my |the )?stop|wrong (?:train|direction)|gone past/.test(pattern)) {
        return {text:"Which station or stop are you at now? The pilot covers BTM to Phoenix. For a detour, check directions from your current location to the mall or ask station staff.",links:[["Directions from my location", "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(stops[returning ? "start" : "mall"]) + "&travelmode=transit"]]};
      }
      if (/how many stops|number of stops|how many stations/.test(pattern)) {
        if (railSteps.length === 1 && !(/bus/.test(pattern) && !/after|metro|train/.test(pattern))) {
          const leg = legs[railSteps[0]];
          return legReply(railSteps[0], "One metro stop from " + stopName(leg.from) + " to " + stopName(leg.to) + ". ");
        }
        return {text:"Check the stop list for your selected service in Maps.", links:legs.filter(l => l.mode !== "walk").map(l => [l.label,legDirections(l)])};
      }
      if (/lift|elevator|wheelchair|step free|accessible|escalator|toilet|washroom|parking|lost property/.test(pattern)) {
        return {text:"The pilot has no verified facility details for that station. Confirm with station staff before travelling.", links:[sources.metro]};
      }
      if (/singayyanapalya|mall entrance|mall gate/.test(pattern) && /walk|exit|gate|entrance|reach the mall|to (?:the )?mall/.test(pattern) && !returning && !information) {
        if (legs.at(-1).from === walkToMall.from) step = legs.length - 1;
        return {text:walkToMall.detail, links:[["Walk from Singayyanapalya to Phoenix Marketcity",legDirections(walkToMall)]]};
      }
      if (/interchange|transfers?|change (?:trains?|lines?|metros?)|where.{0,15}(?:switch|change)|how many changes/.test(pattern) && !information) {
        const onward = railSteps.slice(1);
        if (onward.length) {
          const i = /majestic/.test(pattern) ? onward.at(-1) : onward[0];
          step = i;
          return {text: "Two train changes. " + onward.map(n => legs[n].label + ". " + legs[n].detail).join(" "),links:onward.map(n => [legs[n].label,legDirections(legs[n])])};
        }
        if (railSteps.length && busStep >= 0) {
          const i = returning ? busStep : railSteps[0];
          return legReply(i, "Change between bus and metro at KR Puram. ");
        }
        return {text:"This option uses one vehicle. There is no transfer on the planned route."};
      }
      if (!information && /(?:nearest|closest|how (?:do i|to) (?:get|walk) to|directions to|walk to)/.test(pattern) && /btm.*(?:metro|station)|(?:metro|station).*btm/.test(pattern) && fromBTM) {
        return legReply(0, "From BTM 3rd Cross, ", " Board the Yellow Line towards RV Road there.");
      }
      const asksForLeg = /what about|\b(which|where|board|pick|catch|take|direction|towards|alight|platform|from|at|ride|number|no|line|next|first|kauns[ai]|kons[ai])\b/.test(pattern) || alight || /^(bus|metro|train|station)$/.test(pattern);
      if (asksForLeg && !information && !/walk|entrance|exit|tin factory|baiyappanahalli|bayapanahali/.test(pattern) &&
        (station || /\bbus\b|\b500\s*[al]\b/.test(pattern) || alight || /which direction|where (?:do i |to )?board/.test(pattern))) {
        const busQuestion = /\bbus\b|\b500\s*[al]\b/.test(pattern) && (!station || !/after|then|which (?:metro|train)/.test(pattern));
        let i = busQuestion ? busStep : railSteps.find(n => n >= step) ?? railSteps.at(-1);
        if (!busQuestion) {
          const at = /majestic|purple line/.test(pattern) ? "majestic" : /rv road|green line/.test(pattern) ? "rvRoad" : fromBTM ? "btmMetro" : null;
          if (at) i = railSteps.find(n => legs[n].from === at) ?? i;
        }
        if (alight && !busQuestion && !station) i = step;
        if (i == null && !station && busStep >= 0) i = busStep;
        if (i != null && i >= 0) {
          const leg = legs[i];
          const prefix = alight ? "Get off at " + stopName(leg.to) + ". " :
            "Board at " + (leg.from === "btmMetro" ? "BTM Layout Metro Station" : stopName(leg.from)) + ". ";
          const result = legReply(i, prefix, platform ? " Check the display for the platform serving that direction." : "");
          if (!busQuestion && leg.from === "btmMetro") {
            result.links.unshift(["Walk from BTM 3rd Cross to BTM Layout Metro", legDirections(legs[0])]);
          }
          return result;
        }
      }
      if (!information && !asksForLeg && station && !/walk|entrance|exit|gate|mall|interchange|transfer/.test(pattern)) {
        return {text:"Which detail do you need for this station?", choices:["Where do I board?", "Which direction?", "Where do I get off?", "How do I book a ticket?"]};
      }
      return routeAnswer((returning && !back ? "return " : "") + part, context, returning);
    }
    last = answer(q);
    return last;
  }
  return ask;
}
