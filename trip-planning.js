"use strict";

function clockLabel(minutes) {
  const day = Math.floor(minutes / 1440);
  const withinDay = minutes - day * 1440;
  const hours = Math.floor(withinDay / 60);
  const clock = (hours % 12 || 12) + ":" + String(withinDay % 60).padStart(2, "0");
  return clock + (hours < 12 ? " am" : " pm") + (day < 0 ? " the previous day" : day > 0 ? " the next day" : "");
}

function planningAnswer(q, context, returning, last) {
  const previous = last?.planning;
  const followUp = /^(?:and |what about |and what about )?(?:the )?(?:min(?:imum)?|max(?:imum)?|best case|worst case|shortest|longest)(?: one| time| fare| wait| then| please)?$/.test(q);
  const departure = /morning/.test(q) ? "morning" : /afternoon|midday|noon/.test(q) ? "midday"
    : /evening|night/.test(q) ? "evening" : followUp && previous ? previous.departure : context.config.departure;
  const day = /weekend|saturday|sunday/.test(q) ? "weekend" : /weekday/.test(q) ? "weekday"
    : followUp && previous ? previous.day : context.config.day;
  const route = context.route;
  const metrics = returning ? (route.id === middayRoute.id ? middayReport.returning : {})
    : routeMetrics(routes.find(r => r.id === route.id), day, departure);
  const window = returning ? "return" : day + " " + departure;
  const label = route.name + " (" + window + ")";
  const reply = (text, metric, links = []) => ({text, links, planning:{metric, day, departure, returning, routeId:route.id}});
  const lower = /\b(minimum|min|shortest|quickest|fastest|least|lowest|best case|at best|soonest)\b/.test(q);
  const upper = /\b(maximum|max|longest|slowest|most|highest|worst case|at worst)\b/.test(q);
  const cash = /fare|price|cost|rupee|charge|₹/.test(q);
  const measure = /wait/.test(q) ? "wait" : /walk/.test(q) ? "walk" : cash ? "fare" : followUp && previous && !/time/.test(q) ? previous.metric : "total";
  const link = ["Compare trip options", "#planner"];
  const targetedComparison = /(?:which|what|any).{0,25}(?:route|option|way)|(?:fastest|cheapest|quickest|slowest) (?:trip|route|option|way)|least walking|fewest (?:changes|transfers)/.test(q);
  if (!returning && targetedComparison && /fastest|quickest|cheapest|least walk|fewest (?:changes|transfers)|slowest|(?:minimum|maximum|least|most|shortest|longest) (?:travel )?time/.test(q)) {
    const options = rankRoutes({...context.config, day, departure});
    const cheap = /cheapest/.test(q), walking = /least walk/.test(q), changes = /fewest/.test(q), slow = /slowest|(?:maximum|most|longest) (?:travel )?time/.test(q);
    const endpoint = /(?:minimum|least|shortest) (?:travel )?time/.test(q) ? 0 : /(?:maximum|most|longest) (?:travel )?time/.test(q) ? 1 : null;
    const score = r => cheap ? r.fare?.[1] : walking ? r.walk : changes ? r.transfers : endpoint !== null ? r.total?.[endpoint] : r.total && (r.total[0]+r.total[1])/2;
    const measured = options.filter(r => r.fits && score(r) != null);
    if (!measured.length) return reply("No measured option fits your current limits for this comparison.", "total", [link]);
    const best = (slow ? Math.max : Math.min)(...measured.map(score));
    const picks = measured.filter(r => score(r) === best);
    const reason = cheap ? "lowest upper fare estimate" : walking ? "least measured walking" : changes ? "fewest vehicle changes" : endpoint === 0 ? "lowest estimated minimum time" : endpoint === 1 ? "highest estimated maximum time" : slow ? "longest estimated midpoint" : "shortest estimated midpoint";
    return reply(picks.map(r => r.name + " — " + (cheap ? fareText(r.fare) : walking ? r.walk + " minutes on foot" : changes ? r.transfers + " vehicle changes" : durationText(r.total))).join("; ")
      + ". This is the " + reason + " among measured options within your limits for " + day + " " + departure + ".", "total", [link]);
  }

  const words = {one:1, two:2, three:3, four:4, five:5, six:6};
  const budget = q.match(/(?:\b(?:budget(?: of| is)?|under|within|less than|only have|is)\s*(?:₹|rs\.?\s*|rupees?\s*)?(\d+)\s*(?:rupees?|rs\b)|(?:budget(?: of| is)?|under|within|less than|only have|is)\s*(?:₹|rs\.?\s*)(\d+))/);
  if (budget && !/\b(?:cheapest|which route|which option)\b/.test(q)) {
    const amount = Number(budget[1] || budget[2]);
    if (!metrics.fare) return reply(label + " has no measured fare for that budget check.", "fare");
    const [lo, hi] = metrics.fare;
    const basis = route.id === "cab" ? " for the car" : route.id === "metro-cab" ? " for one metro passenger plus the cab" : " per person";
    const fits = amount < lo ? "That is below the low estimate." : amount < hi ? "It may fit, but the fare could go over your budget." : "The upper estimate fits your budget.";
    return reply(fits + " " + label + " is estimated at " + fareText(metrics.fare) + basis + ".", "fare");
  }
  const party = q.match(/\b(\d+|one|two|three|four|five|six) (?:people|passengers|riders|adults|of us|persons|friends)\b/);
  if (party && (cash || /how much|split|each|per person|share/.test(q))) {
    const count = words[party[1]] || Number(party[1]);
    if (!Number.isSafeInteger(count) || count < 1) return reply("How many passengers are travelling?", "fare");
    if (!metrics.fare) return reply(label + " has no fare estimate for that journey.", "fare");
    if (route.id === "metro-cab") return reply("Each person needs a metro ticket. Split only the cab leg. The demo groups those costs together, so it cannot give an accurate per-person split.", "fare");
    if (route.id === "cab") {
      const each = metrics.fare.map(f => (f / count).toLocaleString("en-IN",{maximumFractionDigits:2}));
      return reply("If all " + count + " riders fit in one cab, splitting the demo fare equally comes to about " + fareText(each) + " each. Confirm the car capacity and quote in the app.", "fare", cabPriceAnswer(route, false).links);
    }
    return reply(label + " is approximately " + fareText(metrics.fare.map(f => f * count)) + " total for " + count + " riders at the example adult fare of " + fareText(metrics.fare) + " each.", "fare");
  }

  const deadline = /\b(?:arriv\w*|reach|get there|be (?:there|at)|make it).{0,40}\bby\b|\b(?:arrive|reach) before\b/.test(q);
  const leaving = /\b(?:leav\w*|start\w*|depart\w*) at\b/.test(q);
  if (deadline || leaving) {
    const clock = q.match(/\b(?:by|before|at)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b(?!\s*(?:the|mall|station|mins?|minutes?|hours?))/);
    if (!clock || (!clock[3] && !clock[2] && Number(clock[1]) <= 12)) return reply("What clock time should I use? For example, say “arrive by 3 pm” or “leave at 14:30”.", "total");
    const h = Number(clock[1]), m = Number(clock[2] || 0);
    if (m > 59 || h > 23 || (clock[3] && (h < 1 || h > 12))) return reply("Please give a valid local time, such as 3:30 pm.", "total");
    if (!metrics.total) return reply(label + " has no measured journey time for that calculation.", "total");
    const minute = (clock[3] ? h % 12 + (clock[3] === "pm" ? 12 : 0) : h) * 60 + m;
    const [lo, hi] = metrics.total;
    if (deadline) return reply("Using the " + hi + "-minute upper estimate for " + label + ", leave by about " + clockLabel(minute-hi) + " to arrive by " + clockLabel(minute) + ". Leave earlier if you need a buffer.", "total");
    return reply("Leaving at " + clockLabel(minute) + ", the estimated arrival for " + label + " is " + clockLabel(minute+lo) + " to " + clockLabel(minute+hi) + ".", "total");
  }

  const limit = q.match(/\b(?:within|under|in|only have|have only)\s+(?:(\d+|one|an?)\s*(hours?|hrs?|minutes?|mins?))\b/);
  if (limit && /make|reach|arrive|enough|finish|get there|only have|have only/.test(q)) {
    if (!metrics.total) return reply(label + " has no measured time for that comparison.", "total");
    const minutes = (/^\d+$/.test(limit[1]) ? Number(limit[1]) : 1) * (/^h/.test(limit[2]) ? 60 : 1);
    const [lo, hi] = metrics.total;
    const verdict = minutes < lo ? "That is shorter than the fastest estimate." : minutes < hi ? "It is possible at the faster end, but allow extra time." : "The estimated range fits that time budget.";
    return reply(verdict + " " + label + " is estimated at " + durationText(metrics.total) + " door to door.", "total");
  }

  if (/\b(average|midpoint|on average)\b/.test(q) && (!cash || /time/.test(q))) {
    if (!metrics.total) return reply(label + " has no measured travel time.", "total");
    const [lo, hi] = metrics.total;
    return reply("The midpoint of the " + durationText(metrics.total) + " estimate for " + label + " is " + (lo + hi) / 2 + " minutes. An observed average would require recorded trips.", "total");
  }
  const bareBound = followUp || /best case|worst case|at best|at worst/.test(q);
  const timing = /time|duration|take|how long|wait|walk|minutes?|journey|trip/.test(q);
  if ((lower || upper) && (bareBound || timing || cash) && !/first train|last train|platform|how many transfers/.test(q)) {
    const subject = {total:"door-to-door time", wait:"total waiting time", walk:"walking time", fare:"fare"}[measure];
    const value = metrics[measure];
    if (value == null) return reply("The pilot has no measured " + subject + " for " + label + ".", measure);
    if (!Array.isArray(value)) return reply(label + " has a single demo estimate of " + value + " minutes for " + subject + ". Separate bounds are unavailable.", measure);
    const format = v => measure === "fare" ? "₹" + v : v + " minutes";
    const result = lower && upper ? "minimum " + format(value[0]) + ", maximum " + format(value[1])
      : lower ? "minimum " + format(value[0]) : "maximum " + format(value[1]);
    return reply(label + " estimated " + subject + ": " + result + (measure === "fare" ? (route.id === "cab" ? " for the whole car" : route.id === "metro-cab" ? " for one metro passenger plus the cab" : " per person") : "") + "." + (upper && measure === "total" ? " Delays can take it beyond this estimate." : ""), measure);
  }
  if (/include|count|factor/.test(q) && /walk|wait|transfer/.test(q) && /time|estimate|total|journey|trip/.test(q)) {
    if (metrics.wait && metrics.walk != null && metrics.ride != null) return reply("Yes. The " + durationText(metrics.total) + " door-to-door estimate includes " + metrics.walk + " minutes walking, " + durationText(metrics.wait) + " waiting and " + metrics.ride + " minutes riding.", "total");
    return reply(label + (metrics.total ? " has an overall door-to-door estimate but no separate walking, waiting or riding measurements." : " has no measured time breakdown."), "total");
  }
  if (/\b(upi|cash|card|payment|change for the bus)\b/.test(q) && !/change trains|green line/.test(q)) {
    if (route.id === "cab" && !/bus|metro/.test(q)) return reply("Check the available payment methods on the provider’s checkout screen for this ride.", "fare", cabPriceAnswer(route, returning).links);
    if (/\bbus\b/.test(q)) return reply("Ask the conductor which payment methods are available on your bus. The demo cannot confirm UPI or card acceptance on a particular service.", "fare", [sources.liveBus]);
    if (/metro|ticket/.test(q) || route.legs.some(l => legStyles[l.mode].rail)) return reply("For the metro, open Namma Metro on WhatsApp and choose QR Tickets. The checkout shows payment options. For a bus leg, confirm payment with the conductor.", "fare", [["Open Namma Metro WhatsApp", metroWhatsApp]]);
  }
  if (/rush hour|peak hour|traffic|\brain(?:ing)?\b|crowded|\bjam\b/.test(q) && !/live|right now|current/.test(q) && !lower && !upper) {
    return reply(label + ". " + route.constraint + " Check current conditions before leaving.", "total", [["Check directions", returning ? directions(stops.mall, stops.start, route.id === "cab" ? "driving" : "transit") : routeDirections(route).href]]);
  }
  if (/\b(?:closest|nearest)\b/.test(q) && /metro|station/.test(q) && /mall|phoenix/.test(q) && !/from btm/.test(q)) {
    return reply("For Phoenix Marketcity, get off at Singayyanapalya Metro. " + walkToMall.detail, "total", [["Walk to the mall", legDirections(walkToMall)]]);
  }
  if (/missed (?:my |the )?(?:bus|train|metro)|bus (?:hasnt|has not|didnt) (?:come|arrive)|bus (?:is )?late/.test(q)) {
    const isBus = /bus/.test(q);
    const leg = (returning && route.id === middayRoute.id ? middayRoute.returnLegs : route.legs).find(l => isBus ? l.mode === "bus" : legStyles[l.mode].rail);
    if (leg) return reply("Check the next service for " + leg.label + " from " + stopName(leg.from) + ". The pilot has no live departure feed.", "total",
      [isBus ? sources.liveBus : sources.metroTimes, ["Directions for this leg", legDirections(leg)]]);
  }
  if (/luggage|stroller|heavy bags|suitcase|travelling with (?:kids|children)|traveling with (?:kids|children)/.test(q)) {
    return reply("The direct cab has a single pickup at " + (returning ? "Phoenix Marketcity" : "BTM 3rd Cross") + " and avoids vehicle changes. Confirm luggage space or seating with the provider before booking. For the metro option, check lift access at each interchange.", "total", [["Cab options", "#bookings"], sources.metro]);
  }
  if (/where.{0,24}(?:start|begin)|(?:show|map|find).{0,18}(?:first stop|starting point)/.test(q)) {
    const first = returning && route.id === "cab" ? {from:"mall",to:"start",mode:"cab",label:"Take a cab to BTM 3rd Cross",detail:"Confirm your pickup at the mall entrance."}
      : (returning ? middayRoute.returnLegs : route.legs)[0];
    return reply("Start at " + stopName(first.from) + ". " + first.label + ". " + first.detail, "total", [["Open the first step in Maps", legDirections(first)]]);
  }
  return null;
}
