/// <reference types="node" />
import { strict as assert } from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import type { ExpenseItem } from '../src/domain/entities/expense';
import type { TripPlan } from '../src/domain/entities/trip';
import type { UserProfile } from '../src/domain/entities/user';
import { useAuthStore } from '../src/presentation/stores/authStore';
import { filterDestinations } from '../src/presentation/screens/explore/destinations';
import { appendDestination, plannerDraft } from '../src/presentation/screens/planner/plannerDraft';
import { drainSyncQueue } from '../src/data/datasources/sync/drainSyncQueue';
import { tripStatus } from '../src/domain/usecases/trip/tripDates';
import { CalculateBudgetUseCase } from '../src/domain/usecases/expense/CalculateBudgetUseCase';
import { capActivitiesToBudget, normalizeActivityTime } from '../src/data/datasources/remote/ai/gemini_itinerary';

const dir = mkdtempSync(join(tmpdir(), 'trip-expenses-'));
const file = join(dir, 'test.db');
let db = new DatabaseSync(file);
type Args = (string | number | null)[];
const sqlite = {
  execAsync: async (sql: string) => db.exec(sql),
  runAsync: async (sql: string, args: Args = []) => db.prepare(sql).run(...args),
  getAllAsync: async (sql: string, args: Args = []) => db.prepare(sql).all(...args),
  getFirstAsync: async (sql: string, args: Args = []) => db.prepare(sql).get(...args),
  async withExclusiveTransactionAsync(task: (tx: unknown) => Promise<void>) {
    db.exec('BEGIN');
    try {
      await task(sqlite);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },
};

// Use the app's database initialization, queries, repositories and stores.
// Only native APIs, network services and the background sender are substituted.
function stub(name: string, exports: object) {
  const filename = require.resolve(name);
  require.cache[filename] = { filename, loaded: true, exports } as NodeModule;
}
const base = '../src/data/datasources/';
const auth = { currentUser: { uid: 'alice' } };
let fetchExpenses: (id: string) => Promise<ExpenseItem[]> = async () => [];
let remoteTrips: TripPlan[] = [];
let remoteTripsError: Error | undefined;
let failAI = false;
stub('expo-sqlite', { openDatabaseAsync: async () => sqlite });
stub('../src/core/firebase/firebaseConfig', { auth });
stub(base + 'sync', { syncEngine: { syncNow: async () => {} } });
stub(base + 'remote/firestore/TripRemoteDataSource', {
  TripRemoteDataSource: class {
    async getTrips() {
      if (remoteTripsError) throw remoteTripsError;
      return remoteTrips;
    }
    async findUserByEmail(email: string) {
      if (email === 'bob@vku.udn.vn') return { uid: 'bob', displayName: 'Ngọc Đức' };
      return null;
    }
  },
});
stub(base + 'remote/firestore/ExpenseRemoteDataSource', {
  ExpenseRemoteDataSource: class { getExpensesByTrip(id: string) { return fetchExpenses(id); } },
});
stub(base + 'remote/ai/gemini_itinerary', {
  generateGeminiItinerary: async (destination: string) => {
    if (failAI) throw Error('Gemini unavailable');
    return [{ id: 'day-' + destination, dayIndex: 1, time: '09:00', title: 'Walk', locationName: destination }];
  },
});
stub(base + 'remote/ocr/MLKitOCRDataSource', {
  MLKitOCRDataSource: class { async recognizeText() { return { text: 'Cafe\nTotal: 185000 VND' }; } },
});
const { getDatabase, initDatabase } = require(base + 'local/sqlite/database') as
  typeof import('../src/data/datasources/local/sqlite/database');
const { useTripStore } = require('../src/presentation/stores/tripStore') as
  typeof import('../src/presentation/stores/tripStore');
const { useExpenseStore } = require('../src/presentation/stores/expenseStore') as
  typeof import('../src/presentation/stores/expenseStore');
const trips = useTripStore.getState;
const expenses = useExpenseStore.getState;
const settle = () => new Promise<void>(resolve => setImmediate(resolve));
async function login(uid: string) {
  auth.currentUser = { uid };
  useAuthStore.getState().setUser({ uid } as UserProfile);
  await settle();
}
const draft = {
  title: 'A', destinations: ['Hội An'], startDate: 'Dec 20, 2026',
  endDate: 'Dec 21, 2026', budgetTotal: 1000000,
};
const bill = {
  merchantName: 'Cafe', amount: 185000, category: 'FOOD' as const,
  isFromOCR: true, date: '20/12/2026', splitMemberUids: ['alice'],
};

test('Trip groups use inclusive local calendar dates', () => {
  assert.equal(tripStatus(draft, new Date(2026, 11, 19, 23, 59)), 'Sắp đi');
  assert.equal(tripStatus(draft, new Date(2026, 11, 20, 0, 0)), 'Đang đi');
  assert.equal(tripStatus(draft, new Date(2026, 11, 21, 23, 59)), 'Đang đi');
  assert.equal(tripStatus(draft, new Date(2026, 11, 22)), 'Đã kết thúc');
  assert.equal(tripStatus({ startDate: '29/02/2024', endDate: '2024-02-29' }, new Date(2024, 1, 29)), 'Đang đi');
  assert.equal(tripStatus({ ...draft, startDate: '29/02/2026' }), 'Chưa rõ ngày');
  assert.equal(tripStatus({ ...draft, endDate: '2026-12-01' }), 'Chưa rõ ngày');
});

test('Category totals and member shares account for every đồng', () => {
  const base = { ...bill, id: 'e1', tripId: 'a', createdAt: 0, isSynced: false };
  const summary = new CalculateBudgetUseCase().execute(100000, [
    { ...base, amount: 100001, splitMemberUids: ['A', 'B', 'C'] },
    { ...base, id: 'e2', amount: 20001, category: 'OTHER', splitMemberUids: ['C', 'A'] },
  ]);
  assert.deepEqual(summary.memberSplitSummary, { A: 43334, B: 33334, C: 43334 });
  assert.equal(summary.categoryBreakdown.FOOD, 100001);
  assert.equal(summary.categoryBreakdown.OTHER, 20001);
  assert.equal(Object.values(summary.memberSplitSummary).reduce((a,b) => a+b), summary.totalSpent);
});

test('Trip and receipt lifecycle on disk', async t => {
  t.after(() => { db.close(); rmSync(dir, { recursive: true }); });
  await login('alice');
  assert.equal(trips().activeTrip, null);
  await trips().savePlan(draft);
  await settle();
  const a = trips().activeTrip!.id;
  const input = { ...bill, tripId: a };
  await t.test('empty trip, missing date, invalid amount and rapid double save', async () => {
    assert.equal(expenses().totalSpent, 0);
    const scan = await expenses().scanReceipt('file:///receipt.jpg');
    assert.equal(scan.date, '');
    await assert.rejects(expenses().addExpense({ ...input, date: '' }));
    await assert.rejects(expenses().addExpense({ ...input, date: '31/02/2026' }));
    await assert.rejects(expenses().addExpense({ ...input, splitMemberUids: ['bob'] }));
    await assert.rejects(expenses().addExpense({ ...input, amount: 0 }));
    await assert.rejects(expenses().addExpense({ ...input, amount: -1 }));
    const result = await Promise.allSettled([expenses().addExpense(input), expenses().addExpense(input)]);
    assert.equal(result.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(expenses().remainingBudget, 815000);
    assert.equal(trips().activeTrip!.spentTotal, 185000);
    await assert.rejects(expenses().addExpense(input));
    const rows = db.prepare("SELECT payload_json FROM sync_queue WHERE table_name='expenses'").all();
    assert.equal(rows.length, 1);
    assert.equal(JSON.parse(String(rows[0].payload_json)).tripId, a);
  });
  await expenses().scanReceipt('file:///second.jpg');
  await trips().savePlan({ ...draft, title: 'B', budgetTotal: 0 }, undefined, { days: 2, preferences: '' });
  await settle();
  const b = trips().activeTrip!.id;
  await t.test('AI creates B without inheriting A or its scan', async () => {
    assert.notEqual(a, b);
    assert.equal(trips().activeTrip!.activities[0].tripId, b);
    assert.equal(expenses().totalSpent, 0);
    assert.equal(expenses().budgetUsagePercentage, 0);
    await assert.rejects(expenses().addExpense(input));
    await assert.rejects(expenses().addExpense({ ...input, tripId: b }));
  });
  await t.test('edit, switch, close and reopen with foreign keys enabled', async () => {
    await trips().selectTrip(a);
    await settle();
    await trips().savePlan({ ...draft, title: 'A edited' }, a);
    await settle();
    assert.equal(trips().trips.length, 2);
    db.close();
    db = new DatabaseSync(file);
    db.exec('PRAGMA foreign_keys=ON');
    await trips().restore();
    await settle();
    assert.equal(trips().activeTrip?.title, 'A edited');
    assert.equal(expenses().expenses.length, 1);
    assert.equal(expenses().remainingBudget, 815000);
    assert.equal(trips().activeTrip?.spentTotal, 185000);
  });
  await t.test('upgrading removes legacy samples and preserves real A/B totals', async () => {
    const receiptId = expenses().expenses[0].id;
    const insert = db.prepare(`INSERT INTO expenses SELECT ?, ?, merchant_name, date, ?,
      category, is_from_ocr, receipt_image_url, split_member_uids, 0, created_at
      FROM expenses WHERE id = ?`);
    insert.run('exp_01', a, 185000, receiptId);
    insert.run('exp_02', b, 1800000, receiptId);
    const updateTotal = db.prepare('UPDATE trips SET spent_total = ? WHERE id = ?');
    updateTotal.run(370000, a);
    updateTotal.run(1800000, b);

    db.close();
    db = new DatabaseSync(file);
    await initDatabase(await getDatabase());
    await initDatabase(await getDatabase());
    await trips().restore();
    await trips().selectTrip(a);
    await settle();
    assert.deepEqual(expenses().expenses.map(item => item.id), [receiptId]);
    assert.equal(expenses().totalSpent, 185000);
    assert.equal(expenses().remainingBudget, 815000);
    assert.equal(trips().activeTrip?.spentTotal, 185000);

    await trips().selectTrip(b);
    await settle();
    assert.equal(expenses().expenses.length, 0);
    assert.equal(expenses().totalSpent, 0);
    assert.equal(trips().activeTrip?.spentTotal, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM expenses').get()?.count, 1);
    await trips().selectTrip(a);
    await settle();
  });
  await t.test('late A response cannot replace B, cached and pending expenses coexist', async () => {
    const cloud = { ...input, id: 'cloud', amount: 1000, createdAt: 1, isSynced: true };
    let release!: (items: ExpenseItem[]) => void;
    fetchExpenses = id => id === a ? new Promise(resolve => { release = resolve; }) : Promise.resolve([]);
    await trips().selectTrip(a);
    await settle();
    await trips().selectTrip(b);
    await settle();
    release([cloud]);
    await settle();
    assert.equal(expenses().totalSpent, 0);
    fetchExpenses = async id => id === a ? [cloud] : [];
    await trips().selectTrip(a);
    await settle();
    assert.equal(expenses().totalSpent, 186000);
    assert.equal(db.prepare('SELECT spent_total FROM trips WHERE id=?').get(a)?.spent_total, 186000);
  });
  await t.test('queue failure rolls back local insert and unlocks save', async () => {
    db.exec("CREATE TRIGGER fail_queue BEFORE INSERT ON sync_queue BEGIN SELECT RAISE(ABORT,'queue error'); END");
    await expenses().scanReceipt('file:///third.jpg');
    await assert.rejects(expenses().addExpense(input), /queue error/);
    assert.equal(expenses().isSaving, false);
    assert.equal(db.prepare('SELECT count(*) AS n FROM expenses').get()?.n, 2);
    db.exec('DROP TRIGGER fail_queue');
  });
  await t.test('manual expense on B stays separate even when switching back', async () => {
    await trips().selectTrip(b);
    await settle();
    expenses().startManualEntry();
    await expenses().addExpense({ ...input, tripId: b, isFromOCR: false, amount: 50000 });
    assert.equal(expenses().totalSpent, 50000);
    assert.equal(expenses().budgetUsagePercentage, 100);
    assert.equal(expenses().budgetStatus, 'EXCEEDED');
    assert.equal(expenses().expenses[0].isFromOCR, false);
    await trips().selectTrip(a);
    await settle();
    assert.equal(expenses().totalSpent, 186000);
  });
  await t.test('logout clears data, shared trip selection belongs to each user', async () => {
    useAuthStore.getState().logout();
    assert.equal(expenses().expenses.length, 0);
    remoteTripsError = new Error('Firestore query failed');
    await login('bob');
    assert.equal(trips().trips.length, 0);
    assert.equal(trips().error, 'Không tải được chuyến đi.');
    assert.equal(trips().isLoading, false);

    remoteTripsError = undefined;
    remoteTrips = [{ ...draft, id: 'shared', joinedMemberUids: ['bob', 'alice'], creatorUid: 'bob',
      createdAt: Date.now(), spentTotal: 0, activities: [], isSynced: true }];
    await trips().restore();
    await settle();
    assert.equal(trips().error, null);
    assert.equal(trips().activeTrip?.id, 'shared');

    remoteTripsError = new Error('Firestore unavailable');
    await trips().restore();
    assert.equal(trips().activeTrip?.id, 'shared');
    assert.equal(trips().error, null);
    remoteTripsError = undefined;
    await trips().selectTrip('shared');
    await settle();
    await login('alice');
    assert.equal(trips().activeTrip?.id, a);
    assert.equal(trips().trips.length, 3);
    assert.equal(expenses().totalSpent, 186000);
  });
  await t.test('Explore adds a destination to A only once without losing its expenses', async () => {
    const place = filterDestinations('da nang', 'Beaches')[0];
    const update = appendDestination(trips().activeTrip!, place.title)!;
    assert.equal(plannerDraft({}, trips().activeTrip).editId, a);
    await trips().savePlan(update, a);
    await settle();
    assert.equal(trips().activeTrip?.id, a);
    assert.deepEqual(trips().activeTrip?.destinations, ['Hội An', place.title]);
    assert.equal(appendDestination(trips().activeTrip!, '  ' + place.title.toUpperCase()), null);
    assert.equal(appendDestination(trips().activeTrip!, place.name), null);
    assert.equal(appendDestination(trips().activeTrip!, 'Hoi An Ancient Town'), null);
    assert.equal(expenses().totalSpent, 186000);
  });
  await t.test('Explore draft survives AI failure, retry creates a separate trip', async () => {
    const place = filterDestinations('hoi an', 'Heritage')[0];
    const form = plannerDraft({ destinationTitle: place.title }, trips().activeTrip);
    assert.equal(form.editId, undefined);
    assert.equal(form.destination, place.title);
    assert.equal(plannerDraft({ newTrip: true }, trips().activeTrip).destination, '');
    const data = { ...draft, title: form.title, destinations: [form.destination] };
    const save = () => trips().savePlan(data, form.editId, { days: 2, preferences: 'food' });
    failAI = true;
    await assert.rejects(save(), /Gemini unavailable/);
    assert.equal(trips().activeTrip?.id, a);
    assert.equal(expenses().totalSpent, 186000);
    assert.equal(trips().isLoading, false);
    failAI = false;
    await save();
    await settle();
    assert.notEqual(trips().activeTrip?.id, a);
    assert.equal(trips().activeTrip?.activities[0].locationName, place.title);
    assert.equal(expenses().totalSpent, 0);
    await trips().selectTrip(a);
    await settle();
    assert.equal(expenses().totalSpent, 186000);
  });
  await t.test('real queued trip and expense writes survive pause and manual retry', async () => {
    const { SyncQueueLocalDataSource } = require(base + 'local/sqlite/SyncQueueLocalDataSource') as
      typeof import('../src/data/datasources/local/sqlite/SyncQueueLocalDataSource');
    const queue = new SyncQueueLocalDataSource();
    const initial = await queue.getPending();
    assert.ok(initial.some(row => row.tableName === 'trips'));
    const receipts = initial.filter(row => row.tableName === 'expenses');
    assert.equal(receipts.length, 2);
    for (let i = 0; i < 5; i++) {
      await drainSyncQueue(queue, async item => {
        if (item.tableName === 'expenses') throw Error('offline');
      });
    }
    assert.deepEqual({ ...await queue.getCounts() }, { pendingCount: 0, pausedCount: 2 });
    const sent = new Map<string, string>();
    await drainSyncQueue(queue, async item => {
      const payload = JSON.parse(item.payloadJson);
      sent.set(payload.id, payload.tripId);
    }, await queue.getPaused());
    assert.deepEqual([...sent.values()].sort(), [a, b].sort());
    assert.deepEqual({ ...await queue.getCounts() }, { pendingCount: 0, pausedCount: 0 });
  });
  const original = expenses().expenses.find(e => e.id !== 'cloud')!;
  await t.test('an older fetch cannot overwrite an edit even after upload completes', async () => {
    const normal = fetchExpenses;
    let resolve!: (items: ExpenseItem[]) => void;
    fetchExpenses = () => new Promise(done => { resolve = done; });
    await trips().selectTrip(a);
    await settle();
    expenses().startManualEntry();
    await expenses().addExpense({ ...input, amount: 220000 }, original.id);
    db.prepare('UPDATE expenses SET is_synced=1 WHERE id=?').run(original.id);
    resolve([{ ...original, isSynced: true }]);
    await settle();
    fetchExpenses = normal;
    assert.equal(expenses().totalSpent, 221000);
    assert.equal(db.prepare('SELECT amount FROM expenses WHERE id=?').get(original.id)?.amount, 220000);
  });
  await t.test('editing preserves receipt identity, updates totals and replaces old retries', async () => {
    expenses().startManualEntry();
    await expenses().addExpense({ ...input, amount: 230000 }, original.id);
    db.exec("UPDATE sync_queue SET retry_count=5 WHERE table_name='expenses'");
    expenses().startManualEntry();
    const changed = await expenses().addExpense({ ...input, amount: 140000, category: 'TRANSPORT' }, original.id);
    assert.equal(changed.id, original.id);
    assert.equal(changed.createdAt, original.createdAt);
    assert.equal(changed.isFromOCR, true);
    assert.equal(expenses().remainingBudget, 859000);
    assert.equal(expenses().getCategoryTotal('TRANSPORT'), 140000);
    assert.equal(expenses().getSplitSummary().alice, 141000);
    const pending = db.prepare("SELECT * FROM sync_queue WHERE table_name='expenses'").all();
    assert.equal(pending.length, 1);
    assert.equal(pending[0].action, 'UPDATE');
    assert.equal(pending[0].retry_count, 0);
    await trips().restore();
    await settle();
    assert.equal(expenses().expenses.length, 2);
    assert.equal(expenses().totalSpent, 141000);
  });
  await t.test('delete rolls back on failure, then persists despite stale remote item', async () => {
    db.exec("CREATE TRIGGER reject_delete BEFORE INSERT ON sync_queue BEGIN SELECT RAISE(ABORT,'rollback'); END");
    await assert.rejects(expenses().deleteExpense('cloud'), /rollback/);
    assert.equal(expenses().totalSpent, 141000);
    assert.equal(db.prepare("SELECT id FROM expenses WHERE id='cloud'").get()?.id, 'cloud');
    db.exec('DROP TRIGGER reject_delete');
    await expenses().deleteExpense('cloud');
    await assert.rejects(expenses().deleteExpense('cloud'));
    await trips().restore();
    await settle();
    assert.equal(expenses().expenses.length, 1);
    assert.equal(expenses().totalSpent, 140000);
    assert.equal(trips().activeTrip?.spentTotal, 140000);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sync_queue WHERE action='DELETE'").get()?.n, 1);
  });
  await t.test('cross-trip edit and delete rejected, non-owner cannot delete a shared trip', async () => {
    await trips().selectTrip('shared');
    await settle();
    await assert.rejects(trips().deleteTrip('shared'));
    await assert.rejects(expenses().deleteExpense(original.id));
    await assert.rejects(expenses().addExpense({ ...input, isFromOCR: false, tripId: 'shared' }, original.id));
    await trips().selectTrip(a);
    await settle();
    assert.equal(expenses().totalSpent, 140000);
  });
  await t.test('delete A removes children and retries, preserves B and blocks late reload', async () => {
    const removed = trips().activeTrip!;
    await trips().addActivity({ id: 'act_a', tripId: a, dayIndex: 1, title: 'Visit', time: '10:00' });
    await settle();
    db.exec("CREATE TRIGGER reject_trip BEFORE INSERT ON sync_queue BEGIN SELECT RAISE(ABORT,'blocked'); END");
    await assert.rejects(trips().deleteTrip(a), /blocked/);
    assert.equal(trips().activeTrip?.id, a);
    assert.equal(db.prepare('SELECT count(*) n FROM activities WHERE trip_id=?').get(a)?.n, 1);
    db.exec('DROP TRIGGER reject_trip');
    await trips().deleteTrip(a);
    await settle();
    const next = trips().activeTrip?.id;
    assert.ok(next && next !== a);
    for (const table of ['expenses', 'activities', 'trip_selection']) {
      assert.equal(db.prepare('SELECT count(*) n FROM ' + table + ' WHERE trip_id=?').get(a)?.n, 0);
    }
    const queued = db.prepare("SELECT action FROM sync_queue WHERE json_extract(payload_json,'$.id')=? OR json_extract(payload_json,'$.tripId')=?").all(a,a);
    assert.deepEqual(queued.map(item => item.action), ['DELETE']);
    remoteTrips.push(removed);
    db.close();
    db = new DatabaseSync(file);
    await trips().restore();
    await settle();
    assert.equal(trips().activeTrip?.id, next);
    assert.ok(!trips().trips.some(trip => trip.id === a));
    await trips().selectTrip(b);
    await settle();
    assert.equal(expenses().totalSpent, 50000);
  });
  await t.test('deleting the last trip resets selection, scan and budget', async () => {
    remoteTrips = [];
    await login('charlie');
    await trips().savePlan(draft);
    await settle();
    expenses().startManualEntry();
    await trips().deleteTrip(trips().activeTrip!.id);
    assert.equal(trips().activeTrip, null);
    assert.equal(trips().trips.length, 0);
    assert.equal(expenses().scanTripId, null);
    assert.equal(expenses().totalBudget, 0);
    await trips().restore();
    assert.equal(trips().activeTrip, null);
  });
  await t.test('multi-device synced trip update, group members, draft activities & AI budget cap', async () => {
    await login('dave');
    remoteTrips = [{
      ...draft, id: 'sync_trip_1', creatorUid: 'dave', joinedMemberUids: ['dave'],
      memberAliases: { dave: 'Dave' }, createdAt: 1000, spentTotal: 0, activities: [], isSynced: true,
    }];
    await trips().restore();
    await settle();
    assert.equal(trips().activeTrip?.title, 'A');

    // Device B updates title & budget on server -> Device A refreshes and receives updates
    remoteTrips = [{ ...remoteTrips[0], title: 'A từ máy B', budgetTotal: 4500000 }];
    await trips().restore();
    await settle();
    assert.equal(trips().activeTrip?.title, 'A từ máy B');
    assert.equal(trips().activeTrip?.budgetTotal, 4500000);

    // Add real user by email + companion by name, then remove companion while keeping alias
    await trips().addMember('bob@vku.udn.vn');
    await trips().addMember('Minh Anh');
    assert.ok(trips().activeTrip?.joinedMemberUids.includes('bob'));
    assert.equal(trips().memberLabels.bob, 'Ngọc Đức');
    const guestId = trips().activeTrip!.joinedMemberUids.find(id => id.startsWith('guest_'))!;
    assert.equal(trips().memberLabels[guestId], 'Minh Anh');
    await assert.rejects(trips().removeMember('dave'), /chủ chuyến/);
    await trips().removeMember(guestId);
    assert.ok(!trips().activeTrip?.joinedMemberUids.includes(guestId));
    assert.equal(trips().activeTrip?.memberAliases?.[guestId], 'Minh Anh');

    // Manual draft activities on new trip + trim orphaned dayIndex when shortening trip
    await trips().savePlan(draft, undefined, {
      draftActivities: [
        { id: 'd1', tripId: '', dayIndex: 1, time: '08:30', title: 'Sáng ngày 1' },
        { id: 'd3', tripId: '', dayIndex: 3, time: '14:00', title: 'Ngày 3 vượt khung' },
      ],
    });
    await settle();
    assert.deepEqual(trips().activeTrip?.activities.map(x => x.id), ['d1']);

    // Gemini time normalization & budget capping
    assert.equal(normalizeActivityTime('2:30 PM'), '14:30');
    assert.equal(normalizeActivityTime('8h05'), '08:05');
    const capped = capActivitiesToBudget([
      { id: '1', tripId: '', dayIndex: 1, time: '09:00', title: 'A', estimatedCost: 2000000 },
      { id: '2', tripId: '', dayIndex: 1, time: '14:00', title: 'B', estimatedCost: 2000000 },
    ], 1500000);
    const cappedSum = capped.reduce((s, a) => s + (a.estimatedCost ?? 0), 0);
    assert.ok(cappedSum <= 1500000 && cappedSum > 0);
  });
  await t.test('multi-device expense deletion updates local cache while network error preserves cache', async () => {
    await login('erin');
    const tripId = 'sync_trip_exp';
    remoteTrips = [{
      ...draft, id: tripId, creatorUid: 'erin', joinedMemberUids: ['erin'],
      memberAliases: { erin: 'Erin' }, createdAt: 2000, spentTotal: 0, activities: [], isSynced: true,
    }];
    const cloudExp: ExpenseItem = {
      ...bill, id: 'exp_remote_1', tripId, amount: 120000, splitMemberUids: ['erin'], createdAt: 100, isSynced: true,
    };
    fetchExpenses = async (id) => (id === tripId ? [cloudExp] : []);
    await trips().restore();
    await settle();
    assert.equal(expenses().totalSpent, 120000);

    // Network error must NOT wipe cached expenses
    fetchExpenses = async () => { throw Error('offline'); };
    await trips().selectTrip(tripId);
    await settle();
    assert.equal(expenses().totalSpent, 120000);

    // Server returns empty list (expense deleted from another device) -> local synced expense removed
    fetchExpenses = async () => [];
    await trips().restore();
    await settle();
    assert.equal(expenses().expenses.length, 0);
    assert.equal(expenses().totalSpent, 0);
  });
});
