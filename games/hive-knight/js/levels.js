// The three areas as data. Positions are relative to each room's centre; north is negative z.
// Room: dir = which way you travel to reach it, size = half width and half depth, round = circle.
// steps run in order: fights (lists of waves) and puzzles. The bee's cage opens when they are all done.
export const BEES = {
  pip: ['Pip', 'Stings a nearby foe every few seconds.'],
  clover: ['Clover', 'Adds one honey heart.'],
  dozer: ['Dozer', 'Your hammer slam reaches wider.'],
  taffy: ['Taffy', 'Your whip reaches farther.'],
  zip: ['Zip', 'You can dodge again sooner.'],
  nell: ['Nell', 'Heals one heart when you clear a room.'],
  ember: ['Ember', 'Your hammer slam hits harder.'],
  dew: ['Dew', 'Foes drop honey more often.'],
  bumble: ['Bumble', 'Adds one honey heart.'],
  twang: ['Twang', 'Foes stay stuck in honey for longer.'],
  scout: ['Biscuit', 'Joins Pip and stings foes too.'],
  shelly: ['Shelly', 'Blocks the first hit in every room.'],
  blitz: ['Blitz', 'You run faster.'],
  royal: ['Marigold', 'Adds one honey heart.'],
  chisel: ['Chisel', 'Your hammer cracks armor faster.'],
  magnet: ['Magnus', 'Honey drops fly to you.'],
  fury: ['Thimble', 'You hit stuck foes harder.'],
  sunny: ['Sunny', 'Catches you once per room when you fall.'],
};

export const AREAS = [
  {
    key: 'beds', name: 'The Flower Beds', tune: 'beds', boss: 'beetle', bossName: 'Sir Snipsworth',
    intro: 'The Wasp Queen took every bee in the hive. The first cage is just past the garden gate.',
    outro: 'Sir Snipsworth drops his shears and scuttles off. The greenhouse door stands open.',
    rooms: [
      { size: [7.5, 7.5], round: true, bee: 'pip', cage: [0, -14.4], islets: [[0, -13.4, 3.1]], hooks: [[0, -9.1, 0, -5.9, 0, -11.9]], start: [-5, 2.2],
        steps: [{ t: 'fight', waves: [[['aphid', 1.5, 0.5]]] }, { t: 'swing', say: 'Whip the glowing bud to swing across' }], crocks: [[-3, -4.5], [4.6, 4]] },
      { dir: 'E', size: [9.5, 6.5], bee: 'clover', cage: [-5.5, -4], crocks: [[7.6, 4.6], [-8, 4.8], [-7, 5.2]],
        steps: [{ t: 'fight', waves: [[['aphid', 3, -2], ['aphid', 5, 2]], [['beetle', 4, 0], ['aphid', -3, 3]]] }, { t: 'switches', say: 'Hammer the pegs, whip the bell', items: [['stake', -2.5, 3], ['stake', 7, 2.5], ['bulb', 6.8, -8.6]] }] },
      { dir: 'N', size: [8.5, 8.5], round: true, bee: 'dozer', cage: [-5, -4], jar: [-13.6, 1], islets: [[-13.2, 1, 2.3]], hooks: [[-9.8, 1, -7, 1, -12, 1]], crocks: [[5.2, 5], [5.8, -4.4]],
        steps: [{ t: 'fight', waves: [[['scout', -2, -4], ['scout', 3, -4]], [['beetle', 0, -4], ['scout', 4, -3], ['aphid', -4, -2]], [['beetle', -3, -4], ['aphid', 3, -4], ['aphid', 0, -5]]] }, { t: 'pots', say: 'Whip pulls the pot, hammer pushes it. Cover the honey plate', pots: [[-3, 2.6]], plates: [[3.4, -2.6]] }] },
      { dir: 'E', link: 'swing', size: [10.5, 6.5], bee: 'taffy', cage: [6.5, -3.8], crocks: [[-9, 4.8], [9, 5], [8.2, 5.4]], pillars: [[-3.5, 0], [4, 1.5]],
        steps: [{ t: 'fight', waves: [[['aphid', 0, -3], ['aphid', 3, 3], ['aphid', 5, -1]], [['beetle', 6, 0], ['beetle', 1, -3], ['scout', 0, 4]]] }, { t: 'switches', order: true, say: 'Strike them in the order of the numbers', items: [['stake', -6.5, 3.2], ['bulb', -4.5, -8.6], ['stake', 1, 4], ['bulb', 12.8, 2.5]], show: [2, 1, 4, 3] }] },
      { dir: 'N', size: [9, 9], round: true, bee: 'zip', cage: [-5.4, -4.4], jar: [-14, -1.5], islets: [[-13.6, -1.5, 2.3]], hooks: [[-10.4, -1.5, -7.4, -1.5, -12.4, -1.5]], pillars: [[-3.4, 0.5], [3.4, 0.5], [0, -4]], crocks: [[-6.4, 4.4], [6.2, 5]],
        steps: [{ t: 'fight', waves: [[['aphid', -5, -2], ['aphid', 5, -2], ['scout', 0, -6]], [['beetle', 0, -6], ['scout', -5, -3], ['scout', 5, -3]], [['beetle', -5, -3], ['beetle', 5, -3], ['aphid', 0, -6]]] }, { t: 'switches', time: 9, say: 'Quick, all of them before the pegs pop back up', items: [['stake', -6, 1.6], ['bulb', 7.6, 7.8], ['stake', 6, 1.6]] }] },
      { dir: 'E', size: [10.5, 7.5], bee: 'nell', cage: [-7.4, -5], jar: [4, 13.2], islets: [[4, 12.8, 2.2]], hooks: [[4, 9.4, 4, 6, 4, 11.8]], crocks: [[9, 6], [-9.2, 5.6], [8.8, -5.8]], pillars: [[0, 0]],
        steps: [{ t: 'fight', waves: [[['aphid', 4, -3], ['aphid', 4, 3], ['beetle', 7, 0]], [['scout', -3, -4], ['scout', 3, -4], ['scout', 6, 3]], [['beetle', 5, -3], ['beetle', 5, 3], ['aphid', -4, 4], ['scout', 0, -5]]] }, { t: 'pots', say: 'Two pots, two plates', pots: [[-4, 3.6], [6.5, 3]], plates: [[4, -3.8], [-4, -2]] }] },
      { dir: 'N', size: [5, 4.6], shrine: true, crocks: [[-3.8, 1.6], [3.8, 1.6]] },
      { dir: 'N', size: [12, 12], round: true, boss: true },
    ],
  },
  {
    key: 'glass', name: 'The Greenhouse', tune: 'glass', boss: 'flytrap', bossName: 'Madame Snapdragoon',
    intro: 'It is warm and wet in here, and something with teeth has been fed very well.',
    outro: 'Madame Snapdragoon folds up her petals. Beyond the broken pane hums the nest.',
    rooms: [
      { size: [8.5, 6.5], bee: 'ember', cage: [6, -4], start: [-6, 1], crocks: [[-7, -4.8], [7.2, 4.8]],
        steps: [{ t: 'fight', waves: [[['pillbug', 3, -1]], [['pillbug', 4, 2], ['scout', 1, -4], ['scout', 5, -3]]] }, { t: 'mirror', say: 'Turn the mirrors: hammer one way, whip the other', lamp: [-7, 4.4, 1, 0], bud: [2, -4.6], mirrors: [[2, 4.4, 0]] }] },
      { dir: 'E', size: [9.5, 7], bee: 'dew', cage: [-6.6, -4.6], jar: [3, 13], islets: [[3, 12.6, 2.2]], hooks: [[3, 9, 3, 5.6, 3, 11.6]], crocks: [[8, 5.4], [-8, 5.4]], pillars: [[-1, -2.2]],
        steps: [{ t: 'fight', waves: [[['spitcap', 5, -3], ['aphid', 3, 2]], [['spitcap', 6, 3], ['spitcap', 6, -3], ['pillbug', 2, 0]]] }, { t: 'switches', time: 9, say: 'All of them before the pegs pop back up', items: [['bulb', -4, 9.4], ['stake', 0, 4.8], ['stake', 7.6, 0], ['bulb', 11.8, 4]] }] },
      { dir: 'N', size: [9, 9], round: true, bee: 'bumble', cage: [6, -4.4], crocks: [[6, 4.8], [-4.6, 6.2]],
        steps: [{ t: 'fight', waves: [[['shieldbug', 0, -4]], [['shieldbug', -4, -3], ['shieldbug', 4, -3], ['scout', 0, -6]]] }, { t: 'mirror', say: 'Bend the light twice', lamp: [-6.4, 3.6, 1, 0], bud: [-3.4, -4.4], mirrors: [[3, 3.6, 0], [3, -4.4, 2]] }] },
      { dir: 'W', link: 'swing', size: [10.5, 6.5], bee: 'twang', cage: [-7.6, -4], jar: [-5, 12.2], islets: [[-5, 11.8, 2.2]], hooks: [[-5, 8.4, -4.6, 5.2, -5, 10.8]], crocks: [[9, 5], [-9, 5]], pillars: [[3, 0], [-3.6, 0]],
        steps: [{ t: 'fight', waves: [[['pillbug', -5, -2], ['pillbug', -5, 3], ['spitcap', -8, 0]], [['shieldbug', -4, 0], ['spitcap', 0, -4], ['scout', -6, 3], ['scout', -2, 4]]] }, { t: 'pots', say: 'Two pots, two plates', pots: [[6, -3.6], [-6.4, 3.6]], plates: [[0, 3.6], [0, -3.8]] }] },
      { dir: 'N', size: [9.5, 8], bee: 'scout', cage: [6.8, -5.4], crocks: [[-8, 6.2], [8, 6.2], [7.2, 6.6]], pillars: [[-4.5, 2.6], [4.5, 2.6]],
        steps: [{ t: 'fight', waves: [[['beetle', 0, -5], ['spitcap', -6, -4], ['aphid', 3, -3], ['aphid', -3, -3]], [['shieldbug', 0, -5], ['pillbug', 5, 0], ['pillbug', -5, 0]]] }, { t: 'switches', order: true, say: 'Strike them in the order of the numbers', items: [['bulb', -11.6, 0], ['stake', -2, 4.4], ['bulb', 11.6, 4], ['stake', 2, -2.6]], show: [3, 1, 4, 2] }] },
      { dir: 'E', size: [11, 7.5], bee: 'shelly', cage: [8.4, -4.4], jar: [16.7, 2], islets: [[16.3, 2, 2.2]], hooks: [[12.9, 2, 9.7, 2, 15.1, 2]], crocks: [[9.4, 6], [-6.4, 6.3]], pillars: [[-3, -1], [3, 1.4]],
        steps: [{ t: 'fight', waves: [[['spitcap', 8, -3], ['spitcap', 8, 3], ['aphid', 0, 0], ['aphid', 2, 4], ['aphid', 2, -4]], [['shieldbug', 6, 0], ['shieldbug', 4, -4], ['scout', 0, 4]], [['pillbug', 6, 3], ['pillbug', 6, -3], ['beetle', 8, 0], ['scout', 0, -5]]] }, { t: 'mirror', say: 'Three mirrors, one bud', lamp: [-9.4, 4.8, 1, 0], bud: [5, -6.2], mirrors: [[0.4, 4.8, 0], [0.4, -2.4, 3], [5, -2.4, 0]] }] },
      { dir: 'N', size: [5, 4.6], shrine: true, crocks: [[-3.8, 1.6], [3.8, 1.6]] },
      { dir: 'N', size: [12, 11.5], round: true, boss: true },
    ],
  },
  {
    key: 'nest', name: 'The Wasp Nest', tune: 'nest', boss: 'queen', bossName: 'Queen Vespera',
    intro: 'Paper walls, stolen honey, and one very large throne. Bring the last of them home.',
    outro: 'The crown rolls away. Every cage in the nest swings open at once.',
    rooms: [
      { size: [8.5, 7], bee: 'blitz', cage: [6, -4.6], start: [-6, 1], crocks: [[-7, 5.2], [7, 5.2]],
        steps: [{ t: 'fight', waves: [[['guard', 3, 0]], [['drone', 4, -3], ['drone', 4, 3], ['aphid', 0, -4]]] }, { t: 'ember', say: 'Whip an ember, carry it to the wax, then swing the hammer', embers: [[-6.6, -4.6]], wax: [[2, 2.6]] }] },
      { dir: 'N', size: [9, 9], round: true, bee: 'royal', cage: [-5.6, -4.2], crocks: [[6, 5], [-6, 5]], pillars: [[3.6, -1], [-3.6, 1.4]],
        steps: [{ t: 'fight', waves: [[['drone', 0, -5], ['pillbug', 4, -4], ['pillbug', -4, -4]], [['guard', -4, -4], ['guard', 4, -4], ['scout', 0, -6]]] }, { t: 'switches', time: 8, say: 'All of them before the pegs pop back up', items: [['stake', -5.6, -0.6], ['bulb', 11, 3], ['stake', 2, 5.4], ['bulb', -11, 3]] }] },
      { dir: 'E', link: 'swing', size: [10.5, 7], bee: 'chisel', cage: [7.6, -4.6], jar: [0, 13], islets: [[0, 12.6, 2.2]], hooks: [[0, 9, 0, 5.6, 0, 11.6]], crocks: [[-9, 5.6], [9, 5.6]],
        steps: [{ t: 'fight', waves: [[['spitcap', 7, -4], ['spitcap', 7, 4], ['guard', 4, 0]], [['beetle', 5, -3], ['beetle', 5, 3], ['drone', 2, 0], ['aphid', -3, 4]]] }, { t: 'ember', say: 'Two lumps of wax. Getting hit drops the ember', embers: [[-8.6, -4.8]], wax: [[4, 4], [2.4, -3.6]] }] },
      { dir: 'N', size: [9.5, 8], bee: 'magnet', cage: [-7, -5.4], jar: [15.2, 0], islets: [[14.8, 0, 2.2]], hooks: [[11.4, 0, 8.2, 0, 13.6, 0]], crocks: [[8, 6.2], [-8, 6.2]], pillars: [[0, 0]],
        steps: [{ t: 'fight', waves: [[['shieldbug', -3, -4], ['shieldbug', 3, -4], ['drone', 0, -6]], [['guard', 0, -5], ['spitcap', -7, 0], ['spitcap', 7, 0], ['scout', 3, -4]]] }, { t: 'pots', say: 'Three pots, three plates', pots: [[-5, 3.6], [5, 3.6], [4, -4.6]], plates: [[-3.4, -3], [0, 4.4], [6, -0.6]] }] },
      { dir: 'W', size: [10.5, 7], bee: 'fury', cage: [-7.6, -4.6], crocks: [[9, 5.6], [-9, 5.6]], pillars: [[4, -2], [-4, 2]],
        steps: [{ t: 'fight', waves: [[['aphid', -3, -4], ['aphid', -3, 4], ['aphid', -6, 0], ['drone', -5, -3], ['drone', -5, 3]], [['guard', -5, 0], ['beetle', -7, -3], ['pillbug', -7, 3]]] }, { t: 'switches', order: true, say: 'Strike them in the order of the numbers', items: [['stake', 6.6, 3.6], ['bulb', 4, -9.4], ['stake', -1, -4], ['bulb', -4, 9.4]], show: [4, 2, 1, 3] }] },
      { dir: 'N', size: [11, 8], bee: 'sunny', cage: [8, -5.4], jar: [-15.4, 0], islets: [[-15.2, 0, 2.3]], hooks: [[-12.2, 0, -9.6, 0, -14.2, 0]], crocks: [[9.4, 6.4], [-9.4, 6.4]], pillars: [[-5, 0], [5, 0]],
        steps: [{ t: 'fight', waves: [[['guard', -3, -5], ['guard', 3, -5], ['spitcap', 0, -6]], [['drone', -5, -4], ['drone', 5, -4], ['shieldbug', 0, -5], ['pillbug', 0, 3]], [['guard', 0, -5], ['beetle', 6, -3], ['beetle', -6, -3], ['drone', 0, -2]]] }, { t: 'ember', say: 'Three lumps of wax between you and the last cage', embers: [[-9, -5.8]], wax: [[-2, 3.6], [3, -3], [7.6, 3.4]] }] },
      { dir: 'N', size: [5, 4.6], shrine: true, crocks: [[-3.8, 1.6], [3.8, 1.6]] },
      { dir: 'N', size: [11.5, 11], round: true, boss: true, islets: [[0, -27.5, 11]], hooks: [[0, -13.8, 0, -10, 0, -18.6]] },
    ],
  },
];

// Work out where every room sits from its size and direction, then list the walkable shapes and the links between rooms.
export function layout(area) {
  const D = { E: [1, 0], W: [-1, 0], N: [0, -1] }, GAP = { bridge: 5.4, swing: 7 }; let x = 0, z = 0; const rooms = [], links = [];
  area.rooms.forEach((r, i) => {
    if (i) {
      const p = area.rooms[i - 1], [dx, dz] = D[r.dir], kind = r.link || 'bridge', gap = GAP[kind], ph = dx ? p.size[0] : p.size[1], h = dx ? r.size[0] : r.size[1], ox = x, oz = z;
      x += dx * (ph + gap + h); z += dz * (ph + gap + h);
      const a = [ox + dx * ph, oz + dz * ph], b = [a[0] + dx * gap, a[1] + dz * gap], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], w = 2.6;
      links.push({ kind, a, b, m, dir: [dx, dz], len: gap, w, shape: kind === 'bridge' ? ['r', m[0], m[1], dx ? gap / 2 + 1.5 : w / 2, dz ? gap / 2 + 1.5 : w / 2] : null });
    }
    const main = r.round ? ['c', x, z, r.size[0]] : ['r', x, z, r.size[0], r.size[1]];
    rooms.push({ i, x, z, def: r, main, islets: (r.islets || []).map(s => ['c', x + s[0], z + s[1], s[2]]) });
  });
  return { rooms, links };
}
