const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const load = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const sandbox = vm.createContext({ URLSearchParams, document: {
  getElementById: () => ({}), querySelectorAll: () => []
}});
for (const file of ['route-data.js', 'trip-planning.js', 'trip-guide.js', 'route-assistant.js']) {
  vm.runInContext(load(file), sandbox);
}
// Use production route ranking and Maps helpers without starting the page.
vm.runInContext(load('app.js').split('function renderCrossing')[0], sandbox);
const start = vm.runInContext(`(id = middayRoute.id) => {
  const config = {day:"weekday", departure:"midday", cap:500, maxWalk:99, priority:"balanced", comfortLevel:0};
  const options = rankRoutes(config);
  return createTripGuide(() => ({config, route:options.find(r => r.id === id)}), chosen => {id = chosen;});
}`, sandbox);

for (const origin of ['from BTM', 'in B.T.M.', 'at B T M Layout', 'from BTM 3rd Cross']) {
  for (const wording of ['which metro I have to pick', 'which train should I catch', 'what station should I board at', 'which metro line do I take']) {
    for (const question of [origin + ' ' + wording, wording + ' ' + origin]) {
      test(question, () => {
        const result = start()(question);
        assert.match(result.text, /Board at BTM Layout.*Yellow Line towards RV Road/i);
        assert.ok(result.links.some(([, url]) => url.includes('travelmode=walking')));
      });
    }
  }
}

const examples = [
  ['Which metro after the bus?', /Board at Krishnarajapura.*Purple Line towards Whitefield/i],
  ['Which metro at K R Pura?', /KR Puram.*Purple Line/i],
  ['Which bus from BTM?', /16th Main.*500-A or 500-L/i],
  ['Which feeder bus from Silk Board?', /Central Silk Board.*V-MF1C/i],
  ['Where do I board the metro going back to BTM?', /Singayyanapalya.*Challaghatta/i],
  ['Which bus on my way back?', /Marathahalli.*500-A or 500-L/i],
  ['Which way from Majestic?', /Purple Line.*Whitefield/i],
  ['How do I book metro tickets on WhatsApp?', /send Hi.*QR Tickets/i],
  ['How much time for the return trip?', /90–120 min/i],
  ['How much is the afternoon trip?', /₹45–55/],
  ['Walk from Singyanpallya metro to the mall', /Exit Singayyanapalya/i],
  ['Which side for cab pickup at KR Puram?', /Whitefield-bound side/i],
  ['Which platform at BTM Metro?', /Yellow Line.*display/i],
  ['When is the next train?', /no live departure feed/i],
  ['Does the station have a lift?', /no verified facility details/i],
  ['How many stops after the bus?', /One metro stop/i],
  ['What is the live cab fare?', /provider.*current cab fare/i],
  ['How do I reach the mall from the metro?', /Where are you starting/i]
];
for (const [q, expected] of examples) test(q, () => assert.match(start()(q).text, expected));
test('Rail follow-ups retain boarding, changes, destination and maps', () => {
  const ask = start();
  ask('Which metro from BTM?');
  assert.match(ask('then?').text, /Green Line towards Madavara/);
  assert.match(ask('what next?').text, /Purple Line.*Singayyanapalya/);
  const walk = ask('next step');
  assert.match(walk.text, /Walk to Phoenix/);
  assert.deepEqual(ask('repeat'), walk);
});
test('Compound boarding and transfer question', () => {
  const reply = start()('Which metro do I board from BTM and where do I change?');
  assert.match(reply.text, /Board at BTM Layout/);
  assert.match(reply.text, /Two train changes.*Majestic/);
});
test('Explicitly picking metro + cab keeps its KR Puram destination', () => {
  const ask = start('metro-cab');
  ask('which metro from BTM');
  assert.match(ask('what about Majestic metro?').text, /get off at Krishnarajapura/);
});
test('Return navigation retains its direction', () => {
  const ask = start();
  ask('take me home');
  assert.match(ask('next').text, /Challaghatta/);
  assert.match(ask('which bus?').text, /Banashankari/);
});

for (const phrase of [
  'I am asking about cab end to end', 'cab pricings', 'direct cab',
  'What does a taxi cost to Phoenix?', 'end-to-end cab prices', 'high comfort',
  'How much does Uber charge?', 'I meant door to door taxi'
]) {
  test(phrase, () => {
    const reply = start()(phrase);
    assert.match(reply.text, /BTM 3rd Cross to Phoenix Marketcity.*demo estimate of ₹260–480 one way for the whole car/);
    const link = new URL(reply.links[0][1]);
    assert.equal(JSON.parse(link.searchParams.get('pickup')).addressLine1, 'BTM 3rd Cross');
    assert.equal(JSON.parse(link.searchParams.get('drop[0]')).addressLine1, 'Phoenix Marketcity');
  });
}
test('Cab pricing follow-ups keep the whole ride and reverse the return quote pins', () => {
  const ask = start();
  ask('I am asking about cab end to end');
  assert.match(ask('what are the charges?').text, /₹260–480.*whole car/);
  const reverse = ask('and on the way back how much?');
  assert.match(reverse.text, /Phoenix Marketcity to BTM 3rd Cross/);
  assert.match(reverse.text, /outbound ride only/);
  assert.equal(JSON.parse(new URL(reverse.links[0][1]).searchParams.get('pickup')).addressLine1, 'Phoenix Marketcity');
  assert.match(ask('current price?').text, /return quote/);
});
test('Short cab quote uses KR Puram and excludes the full ride estimate', () => {
  const reply = start()('What is the price of a short cab from KR Puram?');
  assert.match(reply.text, /no separate fare/);
  assert.doesNotMatch(reply.text, /260|480/);
  assert.match(JSON.parse(new URL(reply.links[0][1]).searchParams.get('pickup')).addressLine1, /KR Puram/);
});
test('Provider-specific fare follow-up stays on the return ride', () => {
  const ask = start();
  ask('return cab price');
  assert.match(ask('what about Ola pricing?').text, /Phoenix Marketcity to BTM/);
  assert.match(ask('Ola price from BTM to Phoenix?').text, /BTM 3rd Cross to Phoenix/);
});

for (const [id, question, expected, excluded] of [
  ['metro-cab', 'what is the minimum time needed', /minimum 72 minutes/, /84 minutes|₹/],
  ['metro-cab', 'what is the maximum time needed', /maximum 84 minutes/, /72 minutes|₹/],
  ['metro-cab', 'how long at worst?', /maximum 84 minutes/, /72 minutes/],
  ['metro-cab', 'what is the minimum and maximum time?', /minimum 72 minutes, maximum 84 minutes/],
  ['metro-cab', 'maximum waiting time', /maximum 23 minutes/],
  ['metro-cab', 'does that time include walking and waiting?', /12 minutes walking.*11–23 min waiting.*49 minutes riding/],
  ['metro-cab', 'when should I leave to arrive by 3 pm?', /leave by about 1:36 pm/],
  ['metro-cab', 'when will I reach if I leave at 14:30?', /3:42 pm to 3:54 pm/],
  ['metro-cab', 'can I make it in one hour?', /shorter than the fastest estimate/],
  ['metro-cab', 'can I reach within 80 minutes?', /possible at the faster end/],
  ['metro-cab', 'can I reach within 90 minutes?', /fits that time budget/],
  ['metro-cab', 'when should I leave to arrive by 12:15 am?', /10:51 pm the previous day/],
  ['metro-cab', 'need to arrive by 3', /What clock time/],
  ['metro-cab', 'need to arrive by 13:88', /valid local time/],
  ['metro-walk', 'maximum time?', /no measured door-to-door time/],
  ['midday-metro', 'minimum time needed', /minimum 60 minutes/],
  ['midday-metro', 'maximum time on the way back?', /maximum 120 minutes/],
  ['cab', 'maximum time for my return cab?', /no measured door-to-door time/, /120 minutes/],
  ['cab', 'can three people split the cab fare?', /₹86.67–160 each/],
  ['midday-metro', 'how much for two adults?', /₹90–110 total/],
  ['metro-cab', 'can two people split the fare?', /Split only the cab leg/],
  ['bus', 'can I pay for the bus with UPI?', /Ask the conductor/],
  ['cab', 'does the cab take cash?', /provider’s checkout/],
  ['metro-walk', 'which metro station is closest to Phoenix mall?', /get off at Singayyanapalya/],
  ['metro-walk', 'where do I start?', /Walk to BTM Layout Metro/],
  ['bus', 'which option has the least walking?', /Cab end to end.*3 minutes on foot/],
  ['cab', 'which route is cheapest?', /BMTC bus.*₹/],
  ['bus', 'what if I have a suitcase?', /Confirm luggage space/],
  ['bus', 'what about rush hour traffic?', /Traffic and the bus arrival time/]
]) test(id + ': ' + question, () => {
  const result = start(id)(question);
  assert.match(result.text, expected);
  if (excluded) assert.doesNotMatch(result.text, excluded);
});

test('Follow-up bound uses the requested window and same measure', () => {
  const ask = start('metro-cab');
  assert.match(ask('minimum wait on a weekday morning?').text, /minimum 14 minutes/);
  assert.match(ask('and the maximum?').text, /maximum 26 minutes/);
});

test('Unmeasured return on metro and short cab stays unmeasured', () => {
  const ask = start('metro-cab');
  assert.ok(ask('maximum time on the way back?').text.includes("no measured door-to-door time for Metro + short cab (return)"));
  assert.match(ask('and minimum?').text, /no measured/);
});

for (const [question, expected] of [
  ['Is ₹50 enough?', /may fit.*₹45–55 per person/],
  ['I only have 30 rupees', /below the low estimate/],
  ['my budget is ₹70', /fits your budget/],
  ['I missed my bus', /500-A or 500-L.*BTM Layout 16th Main/]
]) test(question, () => assert.match(start()(question).text, expected));

test('Explicit bus plus metro overrides the previously selected cab', () => assert.match(start('cab')('maximum time for bus plus metro?').text, /maximum 75 minutes/));
test('Typical time is labelled as a midpoint', () => assert.match(start('metro-cab')('average time?').text, /midpoint.*78 minutes/));
