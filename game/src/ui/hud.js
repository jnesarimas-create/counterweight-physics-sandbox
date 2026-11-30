// COUNTERWEIGHT — DOM heads-up display. Big, high-contrast, readable when the
// screenshot is shrunk to a contact-sheet thumbnail: trial name and goal up
// top, the part toolbar along the bottom, budget and rating in the corner.
import { PARTS, TRIALS, TRIAL_ORDER, GRAVITIES } from '../config.js';

// Mini drawn icons for the part dock: one tiny inline SVG per part, so the parts are recognisable at a glance.
function partIcon(key) {
  const icons = {
    beam: '<svg viewBox="0 0 24 12" width="24" height="12"><rect x="1" y="3" width="22" height="6" fill="#b07a3e" stroke="#6a3e16"/><line x1="8" y1="3" x2="8" y2="9" stroke="#6a3e16"/><line x1="16" y1="3" x2="16" y2="9" stroke="#6a3e16"/></svg>',
    girder: '<svg viewBox="0 0 24 12" width="24" height="12"><rect x="1" y="2" width="22" height="2.5" fill="#7d8894" stroke="#3a444e"/><rect x="1" y="7.5" width="22" height="2.5" fill="#7d8894" stroke="#3a444e"/><rect x="10" y="2" width="4" height="8" fill="#5d6874"/></svg>',
    block: '<svg viewBox="0 0 24 12" width="24" height="12"><rect x="5" y="1" width="14" height="10" fill="#8d8578" stroke="#5a5348"/><circle cx="9" cy="4" r="1" fill="#5a5348"/><circle cx="15" cy="8" r="1" fill="#5a5348"/></svg>',
    wheel: '<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="10" fill="#c9973f" stroke="#8a6a26" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="#8a6a26"/><line x1="12" y1="2" x2="12" y2="22" stroke="#8a6a26"/><line x1="2" y1="12" x2="22" y2="12" stroke="#8a6a26"/></svg>',
    piston: '<svg viewBox="0 0 24 12" width="24" height="12"><rect x="1" y="3" width="10" height="6" fill="#4a90a4" stroke="#2c5a68"/><rect x="11" y="5" width="12" height="2" fill="#7d8894" stroke="#3a444e"/></svg>',
    cable: '<svg viewBox="0 0 24 12" width="24" height="12"><path d="M1 8 Q6 2 12 7 T23 5" fill="none" stroke="#8a6a42" stroke-width="2"/></svg>',
    thruster: '<svg viewBox="0 0 24 12" width="24" height="12"><path d="M3 10 L12 1 L21 10 Z" fill="#c96a1e" stroke="#8a4a12"/><path d="M8 11 L12 13 L16 11" fill="#ffd76a"/></svg>',
    keg: '<svg viewBox="0 0 24 12" width="24" height="12"><ellipse cx="12" cy="6" rx="7" ry="5" fill="#5a3a28" stroke="#2c2c30"/><line x1="6" y1="2" x2="6" y2="10" stroke="#2c2c30" stroke-width="2"/><line x1="18" y1="2" x2="18" y2="10" stroke="#2c2c30" stroke-width="2"/></svg>',
  };
  return icons[key] || '';
}

export class Hud {
  constructor(game, root) {
    this.game = game;
    this.root = root;
    this.build();
  }
  build() {
    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = text;
      return n;
    };
    this.top = el('div', 'hud-top');
    this.trialName = el('div', 'hud-trial', 'COUNTERWEIGHT');
    this.goal = el('div', 'hud-goal', '');
    this.status = el('div', 'hud-status', 'BUILD');
    this.top.append(this.trialName, this.goal, this.status);
    this.root.append(this.top);

    this.side = el('div', 'hud-side');
    this.budget = el('div', 'hud-budget', '');
    this.rating = el('div', 'hud-rating', '');
    this.side.append(this.budget, this.rating);
    this.root.append(this.side);

    // Bottom dock: two rows — parts with drawn icons and costs, then the controls.
    this.bar = el('div', 'hud-bar');
    const rowParts = el('div', 'hud-bar-row');
    this.partButtons = {};
    for (const [key, def] of Object.entries(PARTS)) {
      const b = el('button', 'hud-part', '');
      b.dataset.part = key;
      b.title = def.name;
      b.innerHTML = `${partIcon(key)}<span>${def.short} ${def.cost}</span>`;
      b.addEventListener('click', () => this.game.selectPart(key));
      this.partButtons[key] = b;
      rowParts.append(b);
    }
    this.bar.append(rowParts);
    const rowCtl = el('div', 'hud-bar-row');
    this.jointBtn = el('button', 'hud-btn', 'Joint: Pin');
    this.jointBtn.addEventListener('click', () => this.game.toggleJointMode());
    this.forcesBtn = el('button', 'hud-btn', 'Forces: ON');
    this.forcesBtn.addEventListener('click', () => {
      this.game.showForces = !this.game.showForces;
      this.game.renderer.showForces = this.game.showForces;
      this.forcesBtn.textContent = `Forces: ${this.game.showForces ? 'ON' : 'OFF'}`;
    });
    this.slowBtn = el('button', 'hud-btn', '1×');
    this.slowBtn.addEventListener('click', () => {
      this.game.timeScale = this.game.timeScale === 1 ? 0.25 : 1;
      this.slowBtn.textContent = this.game.timeScale === 1 ? '1×' : '0.25× Slow-Mo';
    });
    this.undoBtn = el('button', 'hud-btn', 'Undo');
    this.undoBtn.addEventListener('click', () => this.game.editor.undo());
    this.redoBtn = el('button', 'hud-btn', 'Redo');
    this.redoBtn.addEventListener('click', () => this.game.editor.redo());
    this.runBtn = el('button', 'hud-btn hud-run', '▶ Run');
    this.runBtn.addEventListener('click', () => this.game.toggleRun());
    this.resetBtn = el('button', 'hud-btn', 'Reset');
    this.resetBtn.addEventListener('click', () => this.game.resetToBlueprint());
    this.gravBtn = el('button', 'hud-btn', 'Gravity: Earth');
    this.gravBtn.addEventListener('click', () => this.game.cycleGravity());
    this.soundBtn = el('button', 'hud-btn', 'Sound: On');
    this.soundBtn.addEventListener('click', () => {
      const on = this.game.synth.toggle();
      this.soundBtn.textContent = `Sound: ${on ? 'On' : 'Off'}`;
    });
    this.helpBtn = el('button', 'hud-btn', '?');
    this.helpBtn.addEventListener('click', () => this.toggleHelp());
    rowCtl.append(this.jointBtn, this.forcesBtn, this.slowBtn, this.undoBtn, this.redoBtn, this.runBtn, this.resetBtn, this.gravBtn, this.soundBtn, this.helpBtn);
    this.bar.append(rowCtl);
    this.root.append(this.bar);

    this.banner = el('div', 'hud-banner hud-hidden');
    this.root.append(this.banner);

    this.help = el('div', 'hud-help hud-hidden');
    this.help.innerHTML = [
      '<b>COUNTERWEIGHT — how to play</b>',
      'Click a part, then click the yard to place it. Drag from one part to another to pin them together.',
      'R rotates the ghost · Q toggles Pin/Weld · Right-click removes a part · Ctrl+Z / Ctrl+Y undo & redo.',
      'Space runs, pauses, and fires thrusters · 1–8 pick a part · G cycles gravity · M mutes.',
      'Trials: build inside the marked zone, then Run. Watch the joints heat up — crimson means it is about to snap.',
    ].join('<br>');
    this.root.append(this.help);

    this.trialPicker = el('div', 'hud-trials');
    this.trialButtons = {};
    for (const id of [...TRIAL_ORDER, 'sandbox']) {
      const t = id === 'sandbox' ? { name: 'Open Sandbox' } : TRIALS[id];
      const b = el('button', 'hud-trial-btn', t.name);
      b.dataset.trial = id;
      b.addEventListener('click', () => this.game.loadTrial(id));
      this.trialButtons[id] = b;
      this.trialPicker.append(b);
    }
    this.root.append(this.trialPicker);
  }
  // The trial's live load string for the telemetry pill in run mode.
  liveLoad(g) {
    const id = g.trialId;
    const find = (role) => g.world.bodies.find((b) => b.userData.role === role);
    if (id === 'canyon') return `Load ${(g.scene.haulerMass / 1000).toFixed(1)} t · `;
    if (id === 'trebuchet') {
      const b = find('boulder');
      if (b) return `Boulder ${Math.max(0, b.x + 30).toFixed(0)} m · `;
    }
    return '';
  }
  toggleHelp() { this.help.classList.toggle('hud-hidden'); }
  refresh() {
    const g = this.game;
    const trial = g.scene;
    const n = TRIAL_ORDER.indexOf(g.trialId) + 1;
    this.trialName.textContent = n ? `COUNTERWEIGHT · ${n}/5 — ${trial.name}` : `COUNTERWEIGHT — ${trial.name}`;
    this.goal.textContent = trial.goal;
    this.status.textContent = g.mode === 'run' ? (g.paused ? 'PAUSED' : 'RUNNING') : 'BUILD';
    this.status.classList.toggle('hud-live', g.mode === 'run' && !g.paused);
    // Hide the trial picker while a run is in progress: it frees the left edge for the build view.
    this.trialPicker.classList.toggle('hud-hidden', g.mode === 'run');
    // Run Mode keeps the part buttons crisp (CSS .hud-running lifts the
    // disabled opacity from 0.4 to 0.85) instead of dimming the whole dock.
    this.bar.classList.toggle('hud-running', g.mode === 'run');
    // Parts/Joints count the whole live structure (player parts + dynamic scene props):
    // the drop preset is a single keg, so "Parts 1 · Joints 0" would read as an empty game even though the tower is an 8-block structure.
    const structParts = g.world.bodies.filter((b) => b.part !== 'terrain' && !b.isStatic).length;
    const structJoints = g.world.joints.length;
    this.budget.textContent = `Budget ${g.editor.spent}/${g.editor.budget()} · Parts ${structParts} · Joints ${structJoints}`;
    // Live telemetry in run mode: the trial load, peak stress, integrity, and "Score 0" until it completes.
    if (g.mode === 'run') {
      let peak = 0;
      for (const v of g.heatmap.stress.values()) peak = Math.max(peak, v);
      const integrity = Math.round((1 - g.brokenJoints / Math.max(1, g.totalJoints)) * 100);
      this.rating.textContent = `${this.liveLoad(g)}Peak Stress ${Math.round(peak * 100)}% · Integrity ${integrity}%`;
    } else if (g.mode === 'build' && g.heatmap && g.heatmap.breaks.length > 0) {
      const n = g.heatmap.breaks.length;
      this.rating.textContent = `Last run: ${n} joint${n === 1 ? '' : 's'} snapped — reinforce red nodes`;
    } else {
      const res = g.lastGoal || { score: 0, label: '' };
      this.rating.textContent = res.label ? `${res.label}  Score ${res.score}` : '';
    }
    for (const [key, b] of Object.entries(this.partButtons)) {
      // No active-part highlight while RUNNING: it pulls the eye off the action.
      b.classList.toggle('hud-active', g.mode !== 'run' && g.editor.selectedPart === key);
      b.disabled = g.editor.spent + PARTS[key].cost > g.editor.budget();
    }
    this.jointBtn.textContent = `Joint: ${g.editor.jointMode === 'pin' ? 'Pin' : 'Weld'}`;
    this.forcesBtn.textContent = `Forces: ${g.showForces ? 'ON' : 'OFF'}`;
    this.slowBtn.textContent = g.timeScale === 1 ? '1×' : '0.25× Slow-Mo';
    this.runBtn.textContent = g.mode === 'run' ? '■ Stop' : '▶ Run';
    this.gravBtn.textContent = `Gravity: ${GRAVITIES[g.gravityKey].name}`;
    for (const [id, b] of Object.entries(this.trialButtons)) {
      b.classList.toggle('hud-active', g.trialId === id);
    }
    if (g.banner) {
      this.banner.textContent = g.banner;
      this.banner.classList.remove('hud-hidden');
      this.banner.classList.toggle('hud-win', g.bannerWin);
    } else this.banner.classList.add('hud-hidden');
  }
}
