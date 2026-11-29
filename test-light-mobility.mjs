import assert from 'node:assert/strict';
import { Game, blankInput, gameFromSnapshot } from './js/game.js';
import { emptyBuild } from './js/profile.js';
const players = ['A', 'B'].map(id => ({ id, name: id, color: '#38b6ff', build: emptyBuild() }));
function setup(speed = 380) {
  const g = new Game(players, 3, 'flatlands');
  const f = g.fighters[0];
  f.x = 0; f.vx = speed; f.invuln = 0;
  g.fighters[1].x = 800;
  return { g, f };
}
function step(g, mx, ticks = 1) {
  for (let i = 0; i < ticks; i++) { const inp = blankInput(); inp.mx = mx; g.setInput('A', inp); g.step(); }
}
for (const stage of [0, 1, 2, 3]) {
  const {g, f} = setup(250);
  f.comboN = stage; f.comboT = stage ? 0.6 : 0;
  g._startAttack(f, {kind:'tap',dx:0,dy:0});
  assert.ok(f.vx >= 250, `stage ${stage} preserves entry momentum`);
  const before = f.vx;
  f.dashT = 0; // compare steering after any initial combo lunge
  step(g, 1);
  assert.ok(f.vx >= before || f.vx >= 380, `stage ${stage} keeps moving forward`);
  assert.equal(f.state, 'attack');
}
{
  const {g, f} = setup();
  g._startAttack(f, {kind:'tap',dx:1,dy:0});
  assert.equal(f.atk,'dash');
  step(g, 1, 12);
  assert.equal(f.vx,380);
  assert.equal(f.state,'attack');
  step(g, 0, 7);
  assert.equal(f.vx,0, 'release uses normal braking');
}
{
  const {g, f} = setup(200);
  g._startAttack(f, {kind:'tap',dx:0,dy:0});
  step(g, 1);
  assert.ok(f.vx > 200 && f.vx < 200+3400/60, 'steering is weaker than normal running');
  const before=f.vx;
  step(g,-1);
  assert.ok(f.vx < before && f.vx > 0, 'reversal is gradual');
  assert.equal(f.facing,1, 'steering does not rotate the active swing');
}
{
  const {g, f} = setup(250);
  g._startAttack(f, {kind:'swipe',dx:0,dy:1});
  const before=f.vx;
  step(g,1);
  assert.ok(f.vx < before, 'heavy attacks still brake despite held direction');
}
{
  const {g, f} = setup();
  g._startAttack(f, {kind:'tap',dx:1,dy:0});
  step(g,1,4);
  const restored=gameFromSnapshot(players,g.snapshot(),3);
  step(g,-1,8); step(restored,-1,8);
  assert.deepEqual(restored.snapshot().f,g.snapshot().f, 'handoff retains light attack movement');
}
// Drive real input edges: an early second tap used to expire before recovery.
{
  const {g, f} = setup(0);
  const tap = { ...blankInput(), atk: {kind: 'tap', dx: 1, dy: 0} };
  const swings = [];
  for (let frame = 0; frame < 32; frame++) {
    g.setInput(f.id, frame === 0 || frame === 5 ? tap : blankInput());
    g.step();
    for (const ev of g.events) if (ev.e === 'swing') swings.push([ev.atk, frame]);
  }
  assert.deepEqual(swings.map(([name]) => name), ['jab', 'cross']);
  assert.ok(swings[1][1] <= 11, 'buffered cross links before a jab finishes recovering');
}
{
  const {g, f} = setup(0);
  g.updateBuild(f.id, { ...emptyBuild(), abilities: ['fireball'] });
  g.setInput(f.id, { ...blankInput(), atk: {kind: 'tap', dx: 1, dy: 0} });
  g.step();
  g.setInput(f.id, { ...blankInput(), ab0: true });
  g.step();
  assert.equal(g.projectiles.length, 0, 'ability waits through the jab startup');
  step(g, 0, 9);
  assert.equal(f.atk, 'jab');
  assert.equal(g.projectiles.filter(p => p.kind === 'fireball').length, 1, 'buffered cast fires in jab recovery');
}
{
  const {g, f} = setup(0), other = g.fighters[1];
  other.x = f.x + 40;
  g.setInput(f.id, { ...blankInput(), atk: {kind: 'tap', dx: 0, dy: 0} });
  for (let i = 0; i < 8 && !g.hitPauseTicks; i++) g.step();
  assert.equal(g.hitPauseTicks, 2, 'a jab against a fresh target freezes two ticks');
  const handoff = gameFromSnapshot(players, g.snapshot(), 3);
  for (const sim of [g, handoff]) {
    const fighter = sim.fighters[0], atContact = fighter.stateT;
    step(sim, 0, 2);
    assert.equal(fighter.stateT, atContact);
    step(sim, 0);
    assert.ok(fighter.stateT > atContact, 'host and successor resume on the same tick');
  }
}
console.log('PASS light mobility: combo momentum, sustained dash, release braking, reduced steering, committed aim, heavy attacks, host handoff');
