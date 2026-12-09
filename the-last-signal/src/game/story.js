// Narrative content: documents, radio lines and objective definitions.
// Original fiction — Kestrel Ridge Relay Station 7 and its crew are invented for this game.

export const NOTES = {
  workorder: {
    title: 'Work Order KR7-1182',
    body: `NORTHERN TELECOM — FIELD DISPATCH

SITE: Kestrel Ridge Relay Station 7
FAULT: Uplink carrier (147.30 MHz) lost — 72 h
CREW ON SITE: 4 (Hale, Duval, Okafor, Ruiz) — no contact

TASK: Diagnose. Restore uplink. Call it in.

Dispatcher's note, handwritten:
"Probably the generator again. Hale's crew has gone quiet before.
Road's washed out past the 4 km marker, you'll walk the last stretch.
Don't hang around after dark."

It is 23:40.`,
  },
  duval3: {
    title: 'Field Log — I. Duval, Day 3',
    body: `The carrier at 147.30 is back, but it isn't ours. Ours is clean. This one breathes.

Hale says it's a reflection off the old cable tunnels under the ridge — the ones they sealed in '79.

I whistled into the open mic tonight. The reflection whistled back. A second late. Wrong pitch.

Reflections don't do that.`,
  },
  duval5: {
    title: 'Field Log — I. Duval, Day 5',
    body: `Hale boosted the relay and "answered" it. Ruiz refused to key the mic, so he did it himself.

Afterwards the forest went quiet. No insects. No wind in the tops. Just that clicking, out past the fence, moving when we moved.

Something walked under the floor of B2 all night. We've moved out to the survey camp.

I took the last can of generator fuel with us. Sorry, Tom.`,
  },
  okafor: {
    title: 'Scrawled on a Survey Map',
    body: `IT DOESN'T SEE MUCH. IT LISTENS.

— Walk slow. Crouch if it's close.
— Kill your light when it's near. It turns toward the beam.
— If it hears you, throw something. Glass carries.
— It hates being hit. Buys you a few seconds.
— The lockers in the station are thick steel. It walked right past me.

Main gate's jammed shut. I cut the east fence.
— T.O.`,
  },
  boothMemo: {
    title: 'Memo — Security',
    body: `To all staff:

Front door keypad has been re-coded at the chief's request.
New code = our carrier frequency, last four digits.
(Yes, Marek, we know it's not secure. It's a mountain.)

Gate magnets fail-safe CLOSED on power loss. Manual release lever is in this booth.

— R. Ruiz`,
  },
  genTag: {
    title: 'Maintenance Tag — GEN-2',
    body: `GEN-2 DIESEL — STATUS: DOWN

1. Fuel tank: EMPTY. Depot pump seized. Use a jerrycan.
2. Main fuse pulled for inspection — spare is in the yard container.
3. Pull-start. Takes a few goes when cold.

NOTE: GEN-2 is LOUD. Start it and everything within a mile will know about it.`,
  },
  tom: {
    title: 'Note on a Bunk',
    body: `Hale locked himself in his office for two days. When he came out he took the B2 card down with him. There's a spare in his desk.

His office key's here.

I'm going for the van. If you're reading this, don't go down there.

— Tom`,
  },
  hale: {
    title: "Chief's Journal — M. Hale",
    body: `It answered. Not an echo. An answer — the shape of a voice under the noise.

I sent the response sequence again and it came up the cable tunnels to listen. That's what it is, I think. Something that listens the way a dish listens. It takes the noise into itself.

The relay in B2 has to be cold-restarted after the surge. The procedure is pinned at the relay desk.

If someone has to call for help, then call. It will come.
Call anyway.`,
  },
  badge: {
    title: 'ID Badge — M. Hale, Station Chief',
    body: `A laminated badge, chewed at one corner and wet.

On the back, in biro, pressed hard enough to tear:

"it is the antenna"`,
  },
  procedure: {
    title: 'B2 Relay — Cold Restart Procedure',
    body: `KR-7 RELAY CABINET — COLD RESTART

1. Confirm mains power present.
2. Close breakers in this order ONLY:

        3  —  1  —  4  —  2

3. Throw the MASTER lever.

Wrong order trips the surge alarm. Alarm is very loud. Reset and retry.

After restart, the service exit gate (east) unlocks automatically.`,
  },
  ruiz: {
    title: 'Last Message — R. Ruiz',
    body: `I've been down here three days. It sleeps in the old cistern when it's quiet. When the relay hums it gets restless.

The service exit climbs to the ridge trail. Gate opens once the relay is up.

Mountain Rescue monitor our band. If the uplink and the mast are both right, the console will transmit. The LZ beacon is on the north ridge pad.

If you transmit — run. Don't wait for the reply.`,
  },
};

export const RADIO = {
  intro: [
    ['DISPATCH', 'Lineman Four, Dispatch. You on site yet?'],
    ['DISPATCH', 'Kestrel\'s been dark for three days. Get the uplink back and call it in.'],
    ['DISPATCH', '…and Four — Hale\'s crew still isn\'t answering. Watch yourself. Dispatch out.'],
  ],
  sighting: [['YOU', '…What was that?']],
  power: [['RADIO', '[static] …one-four-seven… three-zero… [static] …is anyone…']],
  console: [['UPLINK', 'CARRIER LOST. RELAY B2: FAULT. MAST ALIGNMENT: 38% — OUT OF TOLERANCE.']],
  transmit: [
    ['YOU', 'Mayday, mayday. Kestrel Ridge Station Seven. Crew missing. Requesting immediate evacuation.'],
    ['RESCUE', 'Kestrel Ridge, Rescue Two-Niner. We read you. Inbound, three minutes out.'],
    ['RESCUE', 'Set the beacon on the north ridge pad. Evacuation gate is open on your side. Move.'],
  ],
  beacon: [['RESCUE', 'Beacon\'s lit, we have you. Ninety seconds. Stay alive, Kestrel.']],
  landed: [['RESCUE', 'On the pad! Get in, get in!']],
};

// Ordered objectives. `check` names are evaluated by the progression system.
export const STAGES = [
  { id: 'gear', title: 'Get your flashlight from the truck', hint: 'The cab, driver side.' },
  { id: 'reach', title: 'Follow the road to Kestrel Ridge Station', hint: 'North. Follow the power line and the red mast light.' },
  { id: 'enter', title: 'Find a way into the compound', hint: 'The gate is jammed. Look along the fence.' },
  { id: 'power', title: 'Restore power to the station', hint: 'The generator needs fuel and a fuse.' },
  { id: 'door', title: 'Get inside the technical building', hint: 'The keypad is live now.' },
  { id: 'console', title: 'Check the uplink console', hint: 'Control room, north side of the building.' },
  { id: 'repairs', title: 'Repair the uplink', hint: 'Reset the B2 relay and realign the mast.' },
  { id: 'transmit', title: 'Transmit the distress call', hint: 'The uplink console in the control room.' },
  { id: 'evac', title: 'Reach the landing zone on the north ridge', hint: 'East gate of the compound, then up the ridge trail.' },
  { id: 'beacon', title: 'Light the landing beacon', hint: 'The hut at the edge of the pad.' },
  { id: 'survive', title: 'Hold out until the helicopter lands', hint: 'Keep moving. Keep quiet.' },
  { id: 'board', title: 'Board the helicopter', hint: 'Get to the pad.' },
  { id: 'done', title: 'Evacuated', hint: '' },
];
export const STAGE = Object.fromEntries(STAGES.map((s, i) => [s.id, i]));

export const ITEM_INFO = {
  battery: { name: 'Battery', desc: 'A D-cell for the flashlight. [R] to swap in.', stack: true },
  bandage: { name: 'Bandage', desc: 'Field dressing. Restores health. [H] to use.', stack: true },
  bottle: { name: 'Glass Bottle', desc: 'Throw [G] to make noise, or hit it to stagger it.', stack: true },
  jerrycan: { name: 'Jerrycan (Diesel)', desc: 'Fuel for the generator.', key: true },
  fuse: { name: 'Generator Fuse', desc: '400 A cartridge fuse.', key: true },
  officeKey: { name: "Office Key", desc: 'Tagged "M.H. — OFFICE".', key: true },
  keycard: { name: 'B2 Keycard', desc: 'Access card for sub-level B2.', key: true },
};
