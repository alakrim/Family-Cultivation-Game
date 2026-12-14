import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../../src/sim/world.ts';
import { runYears, step } from '../../src/sim/step.ts';
import { DEFAULT_SIM_TUNING, t } from '../../src/sim/tuning.ts';
import { breakthroughs } from '../../src/sim/cultivation.ts';
import { mobilizeAllies } from '../../src/sim/conflict.ts';
import { economy } from '../../src/sim/economy.ts';
import { newPerson } from '../../src/sim/people.ts';
import { travelDays } from '../../src/sim/reach.ts';
import { checkStoneConservation, ensureAccounting } from '../../src/sim/actions/index.ts';

describe('Fix 3: universal action lifecycle and conserved resource accounting', () => {
  it('reserves breakthrough elixir stones before decision, releases them on decline, and burns only on attempt', () => {
    const T = DEFAULT_SIM_TUNING;
    const w = createWorld('fix3-elixir', 1, T);
    ensureAccounting(w);
    const f = w.factions.find((x) => x.ended < 0 && x.seat >= 0)!;
    const cost = t(T, 'elixirCost.foundation');
    f.stones = cost + 50;
    // Re-sync ledger baseline after test setup mutation
    w.ledger = undefined;
    ensureAccounting(w);

    const p = newPerson(w, T, {
      surname: 'Cautious',
      born: w.year - 25,
      faction: f.id,
      county: f.seat,
      roots: { fire: 35, water: 30, wood: 30, metal: 30, earth: 30 }, // weak five-root odds
      realm: 2,
      layer: 9,
    });
    p.progress = 1000;
    p.nextAttempt = w.year;
    p.lifespan = 120;
    p.personality.prudence = 100;
    p.personality.ambition = 0;
    p.heartDemons = 80; // believed odds far below prudent threshold

    const beforeDecline = f.stones;
    breakthroughs(w, T, [p]);

    assert.equal(f.stones, beforeDecline, 'declined breakthrough must return all reserved elixir stones');
    assert.equal(w.ledger!.reservedTotal, 0, 'no reservation left dangling after decline');
    assert.equal(p.nextAttempt, w.year + 1, 'declined cultivator waits until next year');
    assert.equal(checkStoneConservation(w).balanced, true, 'stone conservation holds after decline');

    // Now make the cultivator desperate (near end of lifespan) so they commit to the attempt
    p.nextAttempt = w.year;
    p.lifespan = 26; // left = 1 <= desperate threshold
    breakthroughs(w, T, [p]);

    assert.equal(f.stones, beforeDecline - cost, 'committed breakthrough burns exact elixir cost');
    assert.equal(w.ledger!.burned.elixir, cost, 'elixir burn is accounted in the ledger');
    assert.equal(w.ledger!.reservedTotal, 0, 'no reservation left dangling after attempt');
    assert.equal(checkStoneConservation(w).balanced, true, 'stone conservation holds after attempt');
  });

  it('mobilizes allies only when they answer the call and can physically march in time', () => {
    const T = DEFAULT_SIM_TUNING;
    const w = createWorld('fix3-allies', 1, T);
    const livingFactions = w.factions.filter((x) => x.ended < 0 && x.seat >= 0);
    assert.ok(livingFactions.length >= 4, 'need at least 4 landed factions');

    const defender = livingFactions[0];
    const attacker = livingFactions[1];
    const closeAlly = livingFactions[2];
    const farAlly = livingFactions[3];
    const battleCounty = defender.seat;

    // Pick a county adjacent to battleCounty (short march) and one far away (> allyWarDays)
    const dist = travelDays(w, battleCounty);
    const warDays = t(T, 'combat.allyWarDays');
    const raidDays = t(T, 'combat.allyRaidDays');
    const nearCounty = w.adjacency[battleCounty][0];
    const farCounty = w.counties
      .map((c) => c.id)
      .filter((cid) => dist[cid] > warDays && dist[cid] < 999999)
      .sort((a, b) => dist[b] - dist[a])[0];
    assert.ok(nearCounty !== undefined && farCounty !== undefined, 'map has both near and distant counties');

    // Place fighters of closeAlly in nearCounty and farAlly in farCounty (no stewards blocking them)
    for (const c of w.counties) {
      if (c.steward >= 0) c.steward = -1;
    }
    const closeFighter = newPerson(w, T, {
      surname: 'Close',
      born: w.year - 30,
      faction: closeAlly.id,
      county: nearCounty,
      roots: { metal: 80 },
      realm: 3,
      layer: 5,
    });
    const farFighter = newPerson(w, T, {
      surname: 'Far',
      born: w.year - 30,
      faction: farAlly.id,
      county: farCounty,
      roots: { metal: 80 },
      realm: 3,
      layer: 5,
    });
    // Move all existing members of closeAlly to nearCounty and farAlly to farCounty
    for (const p of w.living) {
      if (p.faction === closeAlly.id) p.county = nearCounty;
      if (p.faction === farAlly.id) p.county = farCounty;
    }
    // Ensure leaders are loyal enough to answer when relations are warm
    if (closeAlly.leader >= 0) w.people[closeAlly.leader].personality.loyalty = 80;
    if (farAlly.leader >= 0) w.people[farAlly.leader].personality.loyalty = 80;
    closeAlly.shortage = false;
    farAlly.shortage = false;

    // Set sworn alliances with defender
    defender.relations[closeAlly.id] = { value: 70, war: false, alliance: true };
    closeAlly.relations[defender.id] = { value: 70, war: false, alliance: true };
    defender.relations[farAlly.id] = { value: 70, war: false, alliance: true };
    farAlly.relations[defender.id] = { value: 70, war: false, alliance: true };
    // Ensure neither is allied to attacker
    delete closeAlly.relations[attacker.id];
    delete farAlly.relations[attacker.id];

    const resWar = mobilizeAllies(w, T, defender, attacker.id, battleCounty, 'war');
    assert.ok(resWar.aidedFactions.includes(closeAlly.id), 'close ally arrives for war');
    assert.ok(resWar.fighters.some((p) => p.id === closeFighter.id), 'close fighter joins battle');
    assert.ok(resWar.power > 0, 'close ally contributes real marching power');
    assert.ok(resWar.lateFactions.includes(farAlly.id), 'distant ally arrives too late');
    assert.ok(!resWar.fighters.some((p) => p.id === farFighter.id), 'distant fighter cannot teleport');
    assert.ok(w.chronicle.some((e) => e.kind === 'ally.aided' && e.factions.includes(closeAlly.id)), 'ally.aided recorded');
    assert.ok(w.chronicle.some((e) => e.kind === 'ally.late' && e.factions.includes(farAlly.id)), 'ally.late recorded');

    // If close ally has cold relation, they refuse even though they are nearby
    closeAlly.relations[defender.id].value = -20;
    if (closeAlly.leader >= 0) w.people[closeAlly.leader].personality.loyalty = 10;
    const resRefuse = mobilizeAllies(w, T, defender, attacker.id, battleCounty, 'war');
    assert.ok(resRefuse.refusedFactions.includes(closeAlly.id), 'cold ally refuses the call');
    assert.equal(resRefuse.power, 0, 'refusing ally + late ally add zero power');
    assert.ok(w.chronicle.some((e) => e.kind === 'ally.refused' && e.factions.includes(closeAlly.id)), 'ally.refused recorded');

    // If a mid-range county is within warDays but outside raidDays, ally helps in war but is too late for raid
    const midCounty = w.counties
      .map((c) => c.id)
      .find((cid) => dist[cid] > raidDays && dist[cid] <= warDays);
    if (midCounty !== undefined) {
      closeAlly.relations[defender.id].value = 80;
      if (closeAlly.leader >= 0) w.people[closeAlly.leader].personality.loyalty = 80;
      for (const p of w.living) if (p.faction === closeAlly.id) p.county = midCounty;
      const onWar = mobilizeAllies(w, T, defender, attacker.id, battleCounty, 'war');
      const onRaid = mobilizeAllies(w, T, defender, attacker.id, battleCounty, 'raid');
      assert.ok(onWar.aidedFactions.includes(closeAlly.id), 'mid-range ally reaches a war in time');
      assert.ok(onRaid.lateFactions.includes(closeAlly.id), 'mid-range ally arrives too late for a sudden raid');
    }
  });

  it('pays work and escort strictly out of county mortal surplus and pays zero when a county has no mortals', () => {
    const T = DEFAULT_SIM_TUNING;
    const w = createWorld('fix3-economy', 1, T);
    const fam = w.factions.find((f) => f.ended < 0 && f.kind === 'family' && f.seat >= 0)!;
    const merc = w.factions.find((f) => f.ended < 0 && f.kind === 'mercenary')!;
    const workCounty = fam.seat;
    const escortCounty = w.counties.find((c) => c.id !== workCounty && w.geo.counties[c.id].fertility >= 40)?.id ?? (workCounty + 1) % w.counties.length;

    // Empty all counties of mortals and mortalStones, clear veins & grain so only work/escort could pay
    for (const c of w.counties) {
      c.mortals = 0;
      c.mortalStones = 0;
      c.veins = [];
    }
    for (const f of w.factions) {
      f.grain = 0;
      f.stones = 1000;
      f.provision = -50; // triggers working for family members
    }
    for (const p of w.living) {
      if (p.faction === merc.id) p.county = escortCounty;
    }
    const worker = newPerson(w, T, {
      surname: 'Worker',
      born: w.year - 25,
      faction: fam.id,
      county: workCounty,
      roots: { earth: 50 },
      realm: 2,
      layer: 3,
    });
    w.ledger = undefined;
    ensureAccounting(w);

    economy(w, T);
    assert.equal(worker.working, false, 'worker cannot be paid in a county with 0 mortals');
    assert.equal(w.ledger!.transferred.work_pay ?? 0, 0, 'zero work_pay transferred when no mortals');
    assert.equal(w.ledger!.transferred.escort_pay ?? 0, 0, 'zero escort_pay transferred when no mortals');
    assert.equal(checkStoneConservation(w).balanced, true, 'stone conservation holds with 0 mortals');

    // Now populate both counties with mortals so surplus is produced and pays workers & escorts
    w.counties[workCounty].mortals = 40000;
    w.counties[escortCounty].mortals = 40000;
    economy(w, T);
    const workPaid = w.ledger!.transferred.work_pay ?? 0;
    const escortPaid = w.ledger!.transferred.escort_pay ?? 0;
    const produced = w.ledger!.minted.mortal_produce ?? 0;
    assert.ok(produced > 0, 'mortals produce real trade surplus');
    assert.ok(workPaid > 0, 'workers are paid out of mortal surplus');
    assert.ok(escortPaid > 0, 'mercenaries are paid out of mortal surplus');
    assert.ok(workPaid + escortPaid <= produced, 'total pay never exceeds mortal surplus produced');
    assert.equal(checkStoneConservation(w).balanced, true, 'stone conservation holds after mortal-paid work & escort');
  });

  it('conserves every spirit stone across 100 years and stays deterministic', () => {
    const T = DEFAULT_SIM_TUNING;
    const w1 = createWorld('Crimson Winter', 1, T);
    const w2 = createWorld('Crimson Winter', 1, T);

    for (const targetYear of [25, 50, 75, 100]) {
      runYears(w1, 25, T);
      const check = checkStoneConservation(w1);
      assert.equal(check.balanced, true, `year ${targetYear}: stones must be conserved (delta=${check.delta})`);
      assert.equal(check.reserved, 0, `year ${targetYear}: no leaked reservations`);
      for (const f of w1.factions) {
        if (f.ended >= 0) assert.equal(f.stones, 0, `year ${targetYear}: ended faction ${f.id} holds no stranded stones`);
      }
    }

    runYears(w2, 100, T);
    assert.deepEqual(w1.hashes, w2.hashes, '100-year hashes must match identically between runs');
  });
});
