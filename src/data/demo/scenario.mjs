// One coherent, fictional mountain-valley scenario. No external assets or services.
export function createScenario(now = Date.now()) {
  const neighbourhoods = ['Upper Ridge', 'River Crossing', 'Pine Camp', 'East Valley', 'Base Village'].map((name, i) => ({ id: `demo-n${i}`, name, demo: true }));
  const names = ['Ridge post', 'Footbridge', 'Pine school', 'Valley clinic', 'Base square', 'Water station', 'North junction', 'Community hall'];
  const points = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [2, 0], [0, 2], [2, 2]];
  const landmarks = names.map((name, i) => ({ id: `demo-l${i}`, name, neighbourhoodId: `demo-n${i % 5}`, coordinates: { latitude: 30.74 - points[i][1] * .004, longitude: 79.49 + points[i][0] * .005, altitude: 2100 + i * 12, accuracy: 18, timestamp: now - i * 90000, simulated: true }, demo: true }));
  const peers = ['Ridge team', 'Medic Mira', 'River team', 'Pine volunteer', 'Valley team', 'Water crew', 'North scout', 'Hall steward', 'Supply team', 'Trail scout'].map((alias, i) => ({ id: `demo-d${i}`, alias, neighbourhoodId: `demo-n${i % 5}`, direct: i < 4, available: i !== 3 && i !== 8, rssi: i < 4 ? -48 - i * 13 : null, location: landmarks[i % 8].coordinates, demo: true }));
  const base = (id, kind, title, i, status = 'OPEN') => ({ id, kind, title, description: 'Fictional coordination record for the valley response exercise.', ownerId: peers[i % 10].id, neighbourhoodId: neighbourhoods[i % 5].id, createdAt: now - (i + 2) * 180000, updatedAt: now - i * 60000, version: 1, demo: true, urgency: ['normal', 'high', 'critical'][i % 3], status, delivery: ['ACKNOWLEDGED', 'TRANSMITTED', 'UNCONFIRMED', 'QUEUED'][i % 4], place: { name: landmarks[i % 8].name, landmarkId: landmarks[i % 8].id, coordinates: landmarks[i % 8].coordinates }, history: [{ at: now - (i + 2) * 180000, actorId: peers[i % 10].id, text: 'Created in fictional response exercise' }], responses: [], acknowledgements: i % 4 === 0 ? [peers[(i + 1) % 10].id] : [] });
  const items = ['First aid kits', 'Drinking water', 'Bandages', 'Rice packs', 'Insulin cool packs', 'Water filters', 'Splints', 'Ready meals', 'Antiseptic', 'Infant formula', 'Thermal blankets', 'Electrolytes'];
  const records = items.map((title, i) => {
    const status = ['OPEN', 'OPEN', 'ACCEPTED', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED', 'EXPIRED'][i % 7];
    const record = { ...base(`demo-r${i}`, 'request', title, i, status), category: i % 2 ? 'food' : 'medical', mode: i === 6 || i === 7 ? 'offer' : 'request', quantity: i % 4 + 1, unit: i % 2 ? 'packs' : 'kits', expiresAt: status === 'EXPIRED' ? now - 60000 : now + 86400000 };
    if (['ACCEPTED', 'IN_PROGRESS', 'RESOLVED'].includes(status)) {
      const helper = peers[(i + 1) % 10];
      record.responses = [{ id: `demo-response${i}`, deviceId: helper.id, alias: helper.alias, at: now - i * 60000, status: status === 'RESOLVED' ? 'delivered' : 'accepted' }];
      record.history.push({ at: now - i * 60000, actorId: helper.id, text: status === 'RESOLVED' ? 'Delivery confirmed by request owner' : status.replaceAll('_', ' ') });
    }
    return record;
  });
  for (let i = 0; i < 3; i++) {
    const alert = { ...base(`demo-sos${i}`, 'sos', ['Assistance at footbridge', 'Injured walker at ridge', 'Evacuation completed'][i], i + 1, i === 2 ? 'RESOLVED' : 'OPEN'), urgency: 'critical', beaconMuted: true };
    const helper = peers[(i + 3) % 10];
    alert.responses = [{ id: `demo-sos-response${i}`, deviceId: helper.id, alias: helper.alias, at: now - 60000, status: i === 2 ? 'delivered' : i === 0 ? 'accepted' : 'offered' }];
    records.push(alert);
  }
  const links = [[0,1],[0,2],[1,3],[2,3],[3,4],[1,5],[2,6],[4,7]];
  links.forEach(([from, to], i) => records.push({ ...base(`demo-path${i}`, 'path', `${names[from]} → ${names[to]}`, i, ['CLEAR','BLOCKED','UNEXPLORED','HAZARDOUS','CLEAR','UNEXPLORED','ABORTED','CLEAR'][i]), fromId: landmarks[from].id, toId: landmarks[to].id, track: [] }));
  for (let i = 0; i < 3; i++) records.push({ ...base(`demo-shelter${i}`, 'shelter', ['Pine school shelter', 'Community hall shelter', 'Base relief tent'][i], i + 2), capacity: [40,60,20][i], occupancy: [32,60,8][i], supplies: ['Blankets, water', 'Meals, first aid', 'Water, charging'][i] });
  for (let i = 0; i < 4; i++) records.push({ ...base(`demo-hazard${i}`, 'hazard', ['Rockfall', 'Flooded crossing', 'Unstable slope', 'Fallen trees'][i], i + 1), description: 'Community observation; verify conditions before travel.' });
  const events = Array.from({ length: 18 }, (_, i) => ({ id: `demo-event${i}`, at: now - i * 45000, text: ['Mock peer observed', 'Mock record received', 'Mock receipt acknowledged'][i % 3], nodeIds: [peers[i % 10].id, peers[(i + 1) % 10].id], demo: true }));
  const outbox = records.filter(r => r.delivery === 'QUEUED').map(r => ({ id: `demo-message-${r.id}`, senderId: r.ownerId, type: 'record', createdAt: now, priority: r.urgency, payload: r }));
  return { neighbourhoods, landmarks, peers, records, events, outbox };
}
