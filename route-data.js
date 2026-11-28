"use strict";

const stops = {
  // Pilot pin on 3rd Cross Road in BTM Layout. Bengaluru has several streets with this name.
  start: "12.914221,77.613083",
  mall: "Phoenix Marketcity, Whitefield Main Road, Mahadevapura, Bengaluru",
  btmBus: "BTM Layout 16th Main Bus Stop, Bengaluru",
  btmMetro: "BTM Layout Metro Station, Bengaluru",
  krBus: "12.99998,77.67654",
  krBusReturn: "KR Pura Railway Station bus stop towards Marathahalli, Bengaluru",
  ringRoad: "Mahadevapura Ring Road Bus Stop, Bengaluru",
  silkBoard: "Central Silk Board Bus Stop, Outer Ring Road, Bengaluru",
  krPuram: "Krishnarajapura Metro Station, Bengaluru",
  singayyanapalya: "Singayyanapalya Metro Station, Bengaluru",
  rvRoad: "Rashtreeya Vidyalaya Road Metro Station, Bengaluru",
  majestic: "Nadaprabhu Kempegowda Metro Station, Majestic, Bengaluru"
};

// Pins represent mapped stops and station locations, not specific gates or pickup bays.
const mapPoints = {
  start: { name: "BTM 3rd Cross", ll: [12.914221, 77.613083] },
  mall: { name: "Phoenix Marketcity", ll: [12.9969543, 77.6965542] },
  btmBus: { name: "BTM Layout 16th Main", ll: [12.916382, 77.609635] },
  btmMetro: { name: "BTM Layout Metro", ll: [12.916551, 77.608807] },
  krBus: { name: "KR Pura Railway Station bus stop", ll: [12.99998, 77.67654] },
  krBusReturn: { name: "KR Pura Railway Station bus stop towards Marathahalli", ll: null },
  ringRoad: { name: "Mahadevapura Ring Road", ll: [12.988887, 77.688775] },
  silkBoard: { name: "Central Silk Board bus stop", ll: [12.91756, 77.62379] },
  krPuram: { name: "Krishnarajapura (KR Puram) Metro", ll: [12.9999, 77.6779] },
  singayyanapalya: { name: "Singayyanapalya Metro", ll: [12.996545, 77.692718] },
  rvRoad: { name: "Rashtreeya Vidyalaya Road", ll: [12.9214, 77.5802] },
  majestic: { name: "Majestic Metro", ll: [12.975692, 77.572836] }
};

const sources = {
  bus500A: ["500-A stop list", "https://buslook.in/bengaluru/city-bus/routes/500a/"],
  shortFare: ["KR Puram fare guide", "https://metroroute.net/bengaluru/kr-puram-to-singayyanapalya"],
  baiyappanahalliFare: ["Baiyappanahalli fare guide", "https://metroroute.net/bengaluru/baiyappanahalli-to-singayyanapalya"],
  mallExit: ["Singayyanapalya exit guide", "https://bengalurumetro.in/stations/singayyanapalya-metro-station.html"],
  mapsTicket: ["Google Maps metro booking help", "https://support.google.com/maps/answer/15179212?co=GENIE.Platform%3DAndroid&hl=en"],
  busRoute: ["500-L stops and map", "https://moovitapp.com/index/en/public_transit-line-500_l-Bengaluru-3620-3781867-330605403-1"],
  feeder: ["VMF-1C stops and map", "https://moovitapp.com/index/en/public_transit-line-v_mf1c-Bengaluru-3620-3781868-330608228-1"],
  liveBus: ["Namma BMTC app", "https://play.google.com/store/apps/details?id=com.bmtc.bmtcavls.two"],
  metro: ["BMRCL metro map", "https://www.bmrc.co.in/schematic-route-map/"],
  metroTimes: ["BMRCL train timings", "https://english.bmrc.co.in/metro-timings/"],
  cab: ["Uber fare information", "https://www.uber.com/in/en/r/cities/taxi/bangalore-south-karnataka-in/"]
};

const sampleWaitAdjustment = {
  weekday: { morning: 3, midday: 0, evening: 2 },
  weekend: { morning: 0, midday: 0, evening: 1 }
};

const middayReport = {
  outbound: { total: [60, 75], fare: [45, 55] },
  returning: { total: [90, 120], fare: [45, 55] }
};

const metroWhatsApp = "https://wa.me/918105556677?text=Hi";
const krPuramCrossing = "If you arrive at the railway-side bus stop, follow signs to the pedestrian footbridge to reach the metro entrance.";
const krPuramPickup = "If you are on the Tin Factory-bound side, use the pedestrian footbridge or a marked crossing where available. Confirm a legal pickup point on the Mahadevapura / Whitefield-bound side with your driver. A pickup on the Tin Factory-bound side can add a U-turn and delay.";

const shortPurpleLeg = {
  mode: "purple", from: "krPuram", to: "singayyanapalya",
  label: "Purple Line towards Whitefield (Kadugodi)",
  detail: "Board at KR Puram Metro and get off one stop later at Singayyanapalya."
};
const walkToMall = {
  mode: "walk", from: "singayyanapalya", to: "mall",
  label: "Walk to Phoenix Marketcity",
  detail: "Exit Singayyanapalya Metro towards Whitefield Main Road. Open the walking link and follow Maps to Phoenix Marketcity, then follow the signs to the public entrance."
};

const middayRoute = {
  id: "midday-metro",
  name: "BMTC bus + metro + walk",
  service: "500-A → KR Puram Metro → Singayyanapalya → walk",
  benefit: "Two bus choices from BTM 16th Main and a one-stop metro ride to the mall area. The rider described the midday trip as reasonably comfortable.",
  constraint: "The bus still crosses the Outer Ring Road corridor. Allow for bus waits, the walk between stops and a potentially slower evening return.",
  legs: [
    { mode: "walk", from: "start", to: "btmBus", label: "Walk to BTM Layout 16th Main", detail: "Use the boarding stop on the side towards Central Silk Board." },
    { mode: "bus", from: "btmBus", to: "krBus", label: "BMTC 500-A or 500-L", detail: "Take 500-A towards Hebbala Bridge or 500-L towards Tin Factory. Get off at KR Pura Railway Station bus stop." },
    { mode: "walk", from: "krBus", to: "krPuram", label: "Walk to KR Puram Metro", detail: krPuramCrossing },
    shortPurpleLeg,
    walkToMall
  ],
  returnLegs: [
    { mode: "walk", from: "mall", to: "singayyanapalya", label: "Walk back to Singayyanapalya Metro", detail: "Start from the mall entrance you used on arrival." },
    { mode: "purple", from: "singayyanapalya", to: "krPuram", label: "Purple Line towards Challaghatta", detail: "Board a westbound train and get off after one stop at KR Puram." },
    { mode: "walk", from: "krPuram", to: "krBusReturn", label: "Walk to the BTM-bound bus stop", detail: "Use the bus stop for services towards Marathahalli and Silk Board." },
    { mode: "bus", from: "krBusReturn", to: "btmBus", label: "500-A or 500-L towards Banashankari", detail: "Confirm that the bus serves BTM Layout 16th Main and get off there." },
    { mode: "walk", from: "btmBus", to: "start", label: "Walk back to BTM 3rd Cross", detail: "Adjust the destination pin for your exact door." }
  ],
  sources: ["bus500A", "busRoute", "liveBus", "shortFare", "metro", "mallExit"]
};

const routes = [
  middayRoute,
  {
    id: "bus",
    name: "BMTC bus",
    service: "500-L towards Tin Factory",
    benefit: "One bus from BTM 16th Main with no vehicle changes.",
    constraint: "Traffic and the bus arrival time affect this option. The walk from Mahadevapura Ring Road can be longer than the walk from the metro.",
    sample: {
      fare: [35, 55], walk: 21, wait: [8, 17],
      ride: {
        weekday: { morning: 66, midday: 49, evening: 62 },
        weekend: { morning: 43, midday: 47, evening: 52 }
      }
    },
    legs: [
      { mode: "walk", from: "start", to: "btmBus", label: "Walk to BTM Layout 16th Main", detail: "Use the stop on the side towards Silk Board." },
      { mode: "bus", from: "btmBus", to: "ringRoad", label: "BMTC 500-L towards Tin Factory", detail: "Board at BTM Layout 16th Main and get off at Mahadevapura Ring Road." },
      { mode: "walk", from: "ringRoad", to: "mall", label: "Walk to Phoenix Marketcity", detail: "Follow walking directions from the Ring Road stop to your entrance on Whitefield Main Road." }
    ],
    sources: ["busRoute", "liveBus"]
  },
  {
    id: "bus-metro",
    name: "Silk Board feeder + metro",
    service: "V-MF1C + Purple Line",
    benefit: "The feeder stops at KR Puram Metro, where you can switch to a one-stop Purple Line ride.",
    constraint: "The trip starts at Silk Board and depends on the feeder's departure and traffic along the Outer Ring Road.",
    sample: {
      fare: [65, 95], walk: 22, wait: [10, 22],
      ride: {
        weekday: { morning: 67, midday: 51, evening: 64 },
        weekend: { morning: 45, midday: 48, evening: 55 }
      }
    },
    legs: [
      { mode: "walk", from: "start", to: "silkBoard", label: "Walk to Central Silk Board", detail: "Find the eastbound feeder bus stop towards HSR Layout." },
      { mode: "bus", from: "silkBoard", to: "krPuram", label: "BMTC V-MF1C towards KR Puram Metro", detail: "Take the Vajra metro feeder via Agara and Marathahalli Bridge. Get off at KR Puram Metro Station." },
      shortPurpleLeg,
      walkToMall
    ],
    sources: ["feeder", "liveBus", "metro", "shortFare", "mallExit"]
  },
  {
    id: "metro-cab",
    name: "Metro + short cab",
    service: "Yellow → Green → Purple · cab from KR Puram",
    benefit: "The metro covers most of the distance, and a cab can drop you at your chosen mall entrance.",
    constraint: "Two train changes plus the cab pickup add waiting and station walking. The cab fare varies.",
    sample: {
      fare: [135, 220], walk: 12, wait: [11, 23],
      ride: {
        weekday: { morning: 53, midday: 49, evening: 54 },
        weekend: { morning: 47, midday: 48, evening: 50 }
      }
    },
    legs: [
      { mode: "walk", from: "start", to: "btmMetro", label: "Walk to BTM Layout Metro", detail: "Enter the Yellow Line station on Marenahalli Road." },
      { mode: "yellow", from: "btmMetro", to: "rvRoad", label: "Yellow Line towards RV Road", detail: "Board at BTM Layout and get off at Rashtreeya Vidyalaya Road." },
      { mode: "green", from: "rvRoad", to: "majestic", label: "Green Line towards Madavara", detail: "Change trains at RV Road and get off at Nadaprabhu Kempegowda Station (Majestic)." },
      { mode: "purple", from: "majestic", to: "krPuram", label: "Purple Line towards Whitefield (Kadugodi)", detail: "Change trains at Majestic and get off at Krishnarajapura (KR Puram)." },
      { mode: "cab", from: "krPuram", to: "mall", label: "Take a cab from KR Puram Metro", detail: krPuramPickup }
    ],
    sources: ["metro", "metroTimes", "cab"]
  },
  {
    id: "cab",
    name: "Cab end to end",
    service: "BTM 3rd Cross pickup · Phoenix Marketcity drop-off",
    benefit: "A single vehicle with the least walking in the demo.",
    constraint: "The whole trip is exposed to road traffic. Fare and pickup wait depend on the provider and demand.",
    sample: {
      fare: [260, 480], walk: 3, wait: [5, 12],
      ride: {
        weekday: { morning: 65, midday: 45, evening: 62 },
        weekend: { morning: 39, midday: 42, evening: 51 }
      }
    },
    legs: [
      { mode: "cab", from: "start", to: "mall", label: "Take a cab directly to the mall", detail: "Set your pickup on BTM 3rd Cross and choose your entrance or the mall's drop-off zone on Whitefield Main Road." }
    ],
    sources: ["cab"]
  }
];

const metroCabLegs = routes.find(route => route.id === "metro-cab").legs;
routes.push({
  id: "metro-walk",
  name: "Metro from BTM + walk",
  service: "BTM Layout → RV Road → Majestic → Singayyanapalya → walk",
  benefit: "Start by metro in BTM and finish on foot from Singayyanapalya.",
  constraint: "Change trains twice and allow time to walk at both ends.",
  legs: [
    ...metroCabLegs.slice(0, 3),
    {...metroCabLegs[3], to:"singayyanapalya", detail:"Change at Majestic. Take the Purple Line towards Whitefield (Kadugodi) and get off at Singayyanapalya for the mall."},
    walkToMall
  ],
  sources: ["metro", "metroTimes", "mallExit"]
});

const legStyles = {
  walk: { label: "Walk", color: "#63766f", travelMode: "walking" },
  bus: { label: "Bus", color: "#b56a33", travelMode: "transit" },
  yellow: { rail: true, label: "Yellow Line", color: "#a47500", travelMode: "transit" },
  green: { rail: true, label: "Green Line", color: "#206a50", travelMode: "transit" },
  purple: { rail: true, label: "Purple Line", color: "#7045a2", travelMode: "transit" },
  cab: { label: "Cab", color: "#3852a1", travelMode: "driving" }
};

