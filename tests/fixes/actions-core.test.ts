// Unit tests for universal action lifecycle and conserved stone accounting (src/sim/actions/, docs/13-fixes-brief.md §3).

import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../../src/sim/world.ts';
import { DEFAULT_SIM_TUNING as T } from '../../src/sim/tuning.ts';
import {
  activeActionsOf,
  balanceOf,
  burnStones,
  checkStoneConservation,
  commitReservation,
  ensureAccounting,
  interruptAction,
  isCommitted,
  mintStones,
  registerActionKind,
  reserveStones,
  startAction,
  stepActions,
  transferStones,
} from '../../src/sim/actions/index.ts';

test('stone accounting conserves stones across mint, burn, transfer, reserve, commit and release', () => {
  const w = createWorld('Accounting Core Test');
  ensureAccounting(w);
  const f0 = w.factions[0];
  const f1 = w.factions[1];

  const c0 = checkStoneConservation(w);
  assert.equal(c0.balanced, true);

  mintStones(w, { kind: 'county', id: 0 }, 120, 'mortal_produce');
  assert.equal(balanceOf(w, { kind: 'county', id: 0 }), 120);
  assert.equal(checkStoneConservation(w).balanced, true);

  // Zero-sum transfer from county mortals to faction 0.
  const paid = transferStones(w, { kind: 'county', id: 0 }, { kind: 'faction', id: f0.id }, 50, 'work_pay');
  assert.equal(paid, 50);
  assert.equal(balanceOf(w, { kind: 'county', id: 0 }), 70);
  assert.equal(checkStoneConservation(w).balanced, true);

  // Reserve stones in escrow -> free balance drops, total conserved stays exact.
  const beforeF0 = f0.stones;
  const res = reserveStones(w, { kind: 'faction', id: f0.id }, 40, 1, 'elixir');
  assert.ok(res);
  assert.equal(f0.stones, beforeF0 - 40);
  assert.equal(w.ledger!.reservedTotal, 40);
  assert.equal(checkStoneConservation(w).balanced, true);

  // Commit reservation to burn sink.
  commitReservation(w, res!.id, 'burn', 'elixir');
  assert.equal(w.ledger!.reservedTotal, 0);
  assert.equal(checkStoneConservation(w).balanced, true);

  // Burn directly.
  burnStones(w, { kind: 'faction', id: f1.id }, Math.min(10, f1.stones), 'upkeep');
  assert.equal(checkStoneConservation(w).balanced, true);
});

test('declined and interrupted actions automatically release reserved stones and record interruptReason', () => {
  const w = createWorld('Action Lifecycle Test');
  ensureAccounting(w);
  const f0 = w.factions[0];
  const f1 = w.factions[1];
  mintStones(w, { kind: 'faction', id: f0.id }, 500, 'vein');
  const startStones = f0.stones;

  // 1. Declined immediate action releases reservation intact.
  const declined = startAction(
    w,
    T,
    { kind: 'test_decline', actorKind: 'faction', actorId: f0.id, durationXun: 0 },
    {
      reserve(world, _t, rec) {
        const r = reserveStones(world, { kind: 'faction', id: f0.id }, 100, rec.id, 'test_escrow');
        if (!r) return false;
        rec.reservationIds.push(r.id);
        return true;
      },
      evaluate() {
        return false; // actor declines!
      },
    },
  );
  assert.equal(declined.phase, 'declined');
  assert.equal(declined.interruptReason, 'declined');
  assert.equal(f0.stones, startStones, 'declining must restore 100% of reserved stones');
  assert.equal(w.ledger!.reservedTotal, 0);
  assert.equal(checkStoneConservation(w).balanced, true);

  // 2. Extensible multi-xun action: stays active, tracks commitment, releases escrow on interruption.
  let interruptedNotified = '';
  registerActionKind('test_campaign', {
    reserve(world, _t, rec) {
      const r = reserveStones(world, { kind: 'faction', id: f0.id }, 120, rec.id, 'campaign');
      if (!r) return false;
      rec.reservationIds.push(r.id);
      return true;
    },
    onInterrupt(_world, _t, _rec, reason) {
      interruptedNotified = reason;
    },
  });

  const active = startAction(w, T, {
    kind: 'test_campaign',
    actorKind: 'faction',
    actorId: f0.id,
    durationXun: 5,
  });
  assert.equal(active.phase, 'executing');
  assert.equal(isCommitted(w, 'faction', f0.id, 'test_campaign'), true);
  assert.equal(activeActionsOf(w, 'faction', f0.id).length, 1);
  assert.equal(f0.stones, startStones - 120);

  stepActions(w, T);
  assert.equal(active.elapsedXun, 1);

  interruptAction(w, T, active.id, 'home_attacked');
  assert.equal(active.phase, 'interrupted');
  assert.equal(active.interruptReason, 'home_attacked');
  assert.equal(interruptedNotified, 'home_attacked');
  assert.equal(isCommitted(w, 'faction', f0.id, 'test_campaign'), false);
  assert.equal(f0.stones, startStones, 'interruption restores reserved stones');
  assert.equal(checkStoneConservation(w).balanced, true);

  // 3. Built-in gift action moves stones cleanly from f0 to f1.
  const f1Before = f1.stones;
  const gift = startAction(w, T, {
    kind: 'gift',
    actorKind: 'faction',
    actorId: f0.id,
    targetKind: 'faction',
    targetId: f1.id,
    data: { amount: 75, reason: 'gift' },
  });
  assert.equal(gift.phase, 'completed');
  assert.equal(f0.stones, startStones - 75);
  assert.equal(f1.stones, f1Before + 75);
  assert.equal(checkStoneConservation(w).balanced, true);
});
