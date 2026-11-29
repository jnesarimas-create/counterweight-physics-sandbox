// COUNTERWEIGHT — DOM heads-up display. Big, high-contrast, readable when the
// screenshot is shrunk to a contact-sheet thumbnail: trial name and goal up
// top, the part toolbar along the bottom, budget and rating in the corner.
import { PARTS, TRIALS, TRIAL_ORDER, GRAVITIES } from '../config.js';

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

    this.bar = el('div', 'hud-bar');
    this.partButtons = {};
    for (const [key, def] of Object.entries(PARTS)) {
      const b = el('button', 'hud-part', `${def.name} · ${def.cost}`);
      b.dataset.part = key;
      b.title = def.name;
      b.addEventListener('click', () => this.game.selectPart(key));
      this.partButtons[key] = b;
      this.bar.append(b);
    }
    const sep = el('div', 'hud-sep');
    this.bar.append(sep);
    this.jointBtn = el('button', 'hud-btn', 'Joint: Pin');
    this.jointBtn.addEventListener('click', () => this.game.toggleJointMode());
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
    this.bar.append(this.jointBtn, this.undoBtn, this.redoBtn, this.runBtn, this.resetBtn, this.gravBtn, this.soundBtn, this.helpBtn);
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
    for (const id of [...TRIAL_ORDER, 'sandbox']) {
      const t = id === 'sandbox' ? { name: 'Open Sandbox' } : TRIALS[id];
      const b = el('button', 'hud-trial-btn', t.name);
      b.addEventListener('click', () => this.game.loadTrial(id));
      this.trialPicker.append(b);
    }
    this.root.append(this.trialPicker);
  }
  toggleHelp() { this.help.classList.toggle('hud-hidden'); }
  refresh() {
    const g = this.game;
    const trial = g.scene;
    this.trialName.textContent = `COUNTERWEIGHT — ${trial.name}`;
    this.goal.textContent = trial.goal;
    this.status.textContent = g.mode === 'run' ? (g.paused ? 'PAUSED' : 'RUNNING') : 'BUILD';
    this.status.classList.toggle('hud-live', g.mode === 'run' && !g.paused);
    this.budget.textContent = `Budget ${g.editor.spent}/${g.editor.budget()} · Parts ${g.editor.parts.length} · Joints ${g.editor.joints.length}`;
    const res = g.lastGoal || { score: 0, label: '' };
    this.rating.textContent = res.label ? `${res.label}  Score ${res.score}` : '';
    for (const [key, b] of Object.entries(this.partButtons)) {
      b.classList.toggle('hud-active', g.editor.selectedPart === key);
      b.disabled = g.editor.spent + PARTS[key].cost > g.editor.budget();
    }
    this.jointBtn.textContent = `Joint: ${g.editor.jointMode === 'pin' ? 'Pin' : 'Weld'}`;
    this.runBtn.textContent = g.mode === 'run' ? '■ Stop' : '▶ Run';
    this.gravBtn.textContent = `Gravity: ${GRAVITIES[g.gravityKey].name}`;
    if (g.banner) {
      this.banner.textContent = g.banner;
      this.banner.classList.remove('hud-hidden');
      this.banner.classList.toggle('hud-win', g.bannerWin);
    } else this.banner.classList.add('hud-hidden');
  }
}
