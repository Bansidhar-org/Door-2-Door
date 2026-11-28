const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const load = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const sandbox = vm.createContext({ URLSearchParams, document: {
  getElementById: () => ({}), querySelectorAll: () => []
}});
for (const file of ['route-data.js', 'trip-guide.js', 'route-assistant.js']) {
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
