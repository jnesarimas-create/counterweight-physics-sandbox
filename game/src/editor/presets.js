// COUNTERWEIGHT — open-sandbox starter contraptions. Each is a build list the
// player can drop in with one click; joints use world body indices, so every
// starter is a function of the player-body offset (terrain + props first).
export const STARTERS = {
  bridge: {
    name: 'Bridge Kit', blurb: 'A 12 m truss span, ready to carry a load.',
    build(offset) {
      const parts = [];
      const joints = [];
      for (let i = 0; i < 3; i++) {
        parts.push({ part: 'beam', x: -4 + i * 4, y: -0.2, angle: 0 });
        parts.push({ part: 'beam', x: -4 + i * 4, y: -3.4, angle: 0 });
      }
      for (let i = 0; i < 2; i++) parts.push({ part: 'girder', x: -2 + i * 4, y: -1.8, angle: Math.PI / 4 });
      const idx = (i) => offset + i;
      const pin = (a, b, ax, ay) => joints.push({ type: 'pin', a: idx(a), b: idx(b), ax, ay, opts: { breakForce: 3200 } });
      for (let i = 0; i < 2; i++) {
        pin(i * 2, i * 2 + 2, -2 + i * 4, -0.2);
        pin(i * 2 + 1, i * 2 + 3, -2 + i * 4, -3.4);
        pin(i * 2 + 2, 6 + i, -2 + i * 4, -0.2);
        pin(6 + i, i * 2 + 3, -2 + i * 4, -3.4);
      }
      return { parts, joints };
    },
  },
  catapult: {
    name: 'Catapult', blurb: 'A lever launcher: drop the counterweight, fling the stone.',
    build(offset) {
      const parts = [
        { part: 'beam', x: 0, y: -2, angle: 0.5 },
        { part: 'block', x: -1.8, y: -1.2, angle: 0 },
        { part: 'block', x: 1.6, y: -3.4, angle: 0 },
      ];
      const joints = [];
      const idx = (i) => offset + i;
      joints.push({ type: 'pin', a: idx(0), b: idx(1), ax: -1.4, ay: -1.6, opts: { breakForce: 6000 } });
      joints.push({ type: 'pin', a: idx(0), b: idx(2), ax: 1.4, ay: -3.0, opts: { breakForce: 6000 } });
      return { parts, joints };
    },
  },
  crane: {
    name: 'Tower Crane', blurb: 'A braced mast with a cable hook for lifting.',
    build(offset) {
      const parts = [
        { part: 'beam', x: 0, y: -2, angle: Math.PI / 2 },
        { part: 'beam', x: 0, y: -6, angle: Math.PI / 2 },
        { part: 'beam', x: 2, y: -8, angle: 0 },
        { part: 'block', x: 4, y: -6.4, angle: 0 },
      ];
      const joints = [];
      const idx = (i) => offset + i;
      joints.push({ type: 'pin', a: idx(0), b: idx(1), ax: 0, ay: -4, opts: { breakForce: 5000 } });
      joints.push({ type: 'pin', a: idx(1), b: idx(2), ax: 0, ay: -8, opts: { breakForce: 5000 } });
      joints.push({ type: 'cable', a: idx(2), b: idx(3), ax: 4, ay: -8, opts: { breakForce: 4000, restLength: 1.6, bx: 4, by: -6.4 } });
      return { parts, joints };
    },
  },
  rover: {
    name: 'Rover', blurb: 'A sprung four-wheeler that drives itself over rough ground.',
    build(offset) {
      const parts = [
        { part: 'block', x: 0, y: -1.4, angle: 0 },
        { part: 'wheel', x: -1.4, y: -0.6, angle: 0 },
        { part: 'wheel', x: 1.4, y: -0.6, angle: 0 },
      ];
      const joints = [];
      const idx = (i) => offset + i;
      for (const w of [1, 2]) {
        joints.push({ type: 'spring', a: idx(0), b: idx(w), ax: 0, ay: -1.4, opts: { stiffness: 9000, damping: 220, breakForce: 4000 } });
      }
      return { parts, joints };
    },
  },
};
