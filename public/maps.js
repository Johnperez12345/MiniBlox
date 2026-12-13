// Map definitions. Loaded by the browser (window.MAPS) and by server.js (require).
// add(cx, y0, cz, w, h, d, color, opts)  -> box centered on x/z, bottom at y0
//   opts.solid=false  decoration only
//   opts.cp=true      checkpoint (standing on it saves your respawn spot)
//   opts.goal=true    finish platform
(function (root) {
  const RAINBOW = [0xef5350, 0xff7043, 0xffca28, 0x66bb6a, 0x26c6da, 0x42a5f5, 0xab47bc, 0xec407a];

  /* ───── Spawn Park ───── */
  function buildPark(add, rnd) {
    add(0, 0, 0, 12, 0.3, 12, 0xe0e0e0);

    // Staircase up to a tower
    for (let i = 0; i < 10; i++) add(25, 0, -10 - i * 3, 8, 0.6 * (i + 1), 3, i % 2 ? 0xff7043 : 0xffa726);
    add(25, 0, -43, 8, 6, 9, 0x42a5f5);

    // Floating platforms to a gold goal
    for (let i = 0; i < 7; i++) add(25 + (i % 2 ? 3 : -3), 5.4 + i * 0.3, -50 - i * 5, 4, 0.6, 4, i % 2 ? 0xab47bc : 0x26c6da);
    add(25, 6, -88, 8, 2.4, 8, 0xffd23f, { goal: true });

    // Ring of pillars
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      add(Math.cos(a) * 22, 0, Math.sin(a) * 22, 2, 2 + (i % 4) * 1.5, 2, [0xe53935, 0xfdd835, 0x43a047, 0x1e88e5][i % 4]);
    }

    // Ramp of blocks
    for (let i = 0; i < 5; i++) add(-25 - i * 3, 0, 10, 3, 0.6 * (i + 1), 8, 0x8d6e63);

    // Trees (trunk solid, leaves decoration)
    for (let n = 0, placed = 0; placed < 28 && n < 300; n++) {
      const x = (rnd() - 0.5) * 180, z = (rnd() - 0.5) * 180;
      if (Math.hypot(x, z) < 30) continue;
      if (x > 8 && x < 42 && z > -100 && z < 0) continue;
      if (x < -18 && x > -45 && z > 2 && z < 18) continue;
      add(x, 0, z, 1.2, 4, 1.2, 0x795548);
      add(x, 4, z, 4.5, 4, 4.5, 0x2e7d32, { solid: false });
      placed++;
    }
  }

  /* ───── Sky Obby: three legs of floating platforms over the void ───── */
  function buildSkyObby(add, rnd) {
    add(0, 0, 0, 12, 1, 12, 0xeeeeee, { cp: true }); // start pad, top at y=1
    let x = 0, y = 1, z = 0, prevHalf = 6, idx = 0;
    const legs = [{ dx: 0, dz: -1, size: 4, rise: 0.5 }, { dx: 1, dz: 0, size: 2.6, rise: 0.6 }, { dx: 0, dz: 1, size: 3.4, rise: 0.6 }];

    legs.forEach((dir, li) => {
      const travelZ = dir.dz !== 0;
      const cl = travelZ ? x : z; // centerline of this leg
      for (let k = 0; k < 8; k++) {
        const half = dir.size / 2;
        const gap = 2.2 + rnd() * 1.6;
        const dist = prevHalf + gap + half;
        const lat = cl + (rnd() - 0.5) * 4;
        if (travelZ) { z += dir.dz * dist; x = lat; } else { x += dir.dx * dist; z = lat; }
        y += (rnd() < 0.55 ? 1 : 0) * dir.rise * rnd() * 1.6;
        add(x, y - 0.6, z, dir.size, 0.6, dir.size, RAINBOW[idx++ % RAINBOW.length]);
        prevHalf = half;
      }
      // Checkpoint pad (or the finish after the last leg)
      const last = li === legs.length - 1;
      const size = last ? 8 : 7;
      const dist = prevHalf + 3 + size / 2;
      x += dir.dx * dist; z += dir.dz * dist;
      add(x, y - 0.6, z, size, 0.6, size, last ? 0xffd23f : 0x43a047, last ? { cp: true, goal: true } : { cp: true });
      prevHalf = size / 2;
    });
  }

  /* ───── Block Town: rooftop parkour ───── */
  function buildTown(add) {
    const PALETTE = [0xef9a9a, 0x90caf9, 0xa5d6a7, 0xffe082, 0xce93d8, 0x80cbc4, 0xffab91, 0xb0bec5];
    const pitch = 19, w = 14;
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const gx = i * pitch, gz = j * pitch;
        if (i === 0 && j === 0) { // plaza with a fountain
          add(0, 0, 0, 12, 0.6, 12, 0xcfd8dc);
          add(0, 0.6, 0, 4, 1.2, 4, 0x4fc3f7);
          continue;
        }
        const n = (i + 1) * 3 + (j + 1);
        const top = 6 + (n % 2); // neighbors always differ by exactly 1
        add(gx, 0, gz, w, top - 0.4, w, PALETTE[n % PALETTE.length]);
        add(gx, top - 0.4, gz, w + 0.6, 0.4, w + 0.6, 0x37474f);
      }
    }
    // Two staircases from the street up to rooftops
    for (let s = 0; s < 10; s++) {
      const off = 8.8 + (9 - s) * 3;
      add(-19, 0, 19 + off, 6, 0.6 * (s + 1), 3, s % 2 ? 0xff7043 : 0xffa726);
      add(19, 0, -19 - off, 6, 0.6 * (s + 1), 3, s % 2 ? 0x42a5f5 : 0x26c6da);
    }
    // Crates in the plaza
    add(8, 0, 6, 2, 2, 2, 0x8d6e63);
    add(10.5, 0, 6, 2, 1, 2, 0x8d6e63);
    add(-8, 0, -7, 2, 3, 2, 0x8d6e63);
  }

  const MAPS = [
    {
      id: 'park', name: 'Spawn Park',
      desc: 'Open park with a tower and floating platforms. Hang out and chat.',
      color: '#5cb85c', sky: 0x8ecbff, ground: { a: '#5cb85c', b: '#54ad54' },
      limit: 96, voidY: -40, spawn: { x: 0, y: 0.4, z: 0 }, build: buildPark,
    },
    {
      id: 'obby', name: 'Sky Obby',
      desc: 'Jump across floating platforms over the void. Checkpoints save your spot.',
      color: '#ff9a62', sky: 0xffb48a, ground: null,
      limit: 96, voidY: -25, spawn: { x: 0, y: 1.2, z: 0 }, build: buildSkyObby,
    },
    {
      id: 'town', name: 'Block Town',
      desc: 'Climb the stairs and run across the rooftops.',
      color: '#78909c', sky: 0xb7d7ee, ground: { a: '#6e7378', b: '#686d72' },
      limit: 96, voidY: -40, spawn: { x: -10, y: 0.4, z: 48 }, build: buildTown,
    },
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = MAPS;
  else root.MAPS = MAPS;
})(typeof window !== 'undefined' ? window : globalThis);
