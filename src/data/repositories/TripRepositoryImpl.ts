import { auth } from '@/core/firebase/firebaseConfig';
import { ITripRepository } from '@/domain/repositories/trip_repository';
import { TripPlan } from '@/domain/entities/trip';
import { Activity } from '@/domain/entities/activity';
import { TripLocalDataSource } from '../datasources/local/sqlite/TripLocalDataSource';
import { SyncQueueLocalDataSource } from '../datasources/local/sqlite/SyncQueueLocalDataSource';
import { TripRemoteDataSource } from '../datasources/remote/firestore/TripRemoteDataSource';
import { writeTransaction } from '../datasources/local/sqlite/database';
import { syncEngine } from '../datasources/sync';
import { generateGeminiItinerary } from '../datasources/remote/ai/gemini_itinerary';

const remote = new TripRemoteDataSource();

export class TripRepositoryImpl implements ITripRepository {
  constructor(
    private readonly localDataSource: TripLocalDataSource = new TripLocalDataSource(),
    private readonly syncQueue: SyncQueueLocalDataSource = new SyncQueueLocalDataSource()
  ) {}

  async getActiveTrip(): Promise<TripPlan | null> {
    const uid = auth.currentUser?.uid;
    return uid ? (await this.localDataSource.getTrips(uid))[0] ?? null : null;
  }

  getLocalTrips(uid: string) {
    return this.localDataSource.getTrips(uid);
  }

  selectTrip(uid: string, id: string) {
    return this.localDataSource.select(uid, id);
  }

  async getTrips(uid = auth.currentUser?.uid): Promise<TripPlan[]> {
    if (!uid) return [];
    let trips: TripPlan[];
    try {
      trips = await remote.getTrips(uid);
    } catch (error) {
      const cached = await this.getLocalTrips(uid);
      if (cached.length) return cached;
      throw error;
    }
    const remoteIds = new Set(trips.map(t => t.id));
    await writeTransaction(async tx => {
      for (const trip of trips) {
        // Chỉ giữ nguyên nếu đang chờ đẩy chỉnh sửa cục bộ (is_synced = 0) hoặc đã đánh dấu xóa.
        if (await tx.getFirstAsync(
          "SELECT id FROM trips WHERE id = ? AND is_synced = 0 UNION SELECT id FROM deleted_items WHERE kind='trips' AND id = ?",
          [trip.id, trip.id]
        )) continue;
        await this.localDataSource.saveTrip({ ...trip, isSynced: true }, tx);
      }

      // Dọn các chuyến đã đồng bộ (is_synced = 1) nhưng không còn tồn tại trên máy chủ (đã bị xóa từ thiết bị khác).
      const localSynced = await tx.getAllAsync<{ id: string }>(
        `SELECT id FROM trips
         WHERE is_synced = 1 AND (creator_uid = ? OR EXISTS
           (SELECT 1 FROM json_each(joined_member_uids) WHERE value = ?))`,
        [uid, uid]
      );
      for (const row of localSynced) {
        if (!remoteIds.has(row.id)) {
          await tx.runAsync('DELETE FROM trip_selection WHERE trip_id = ?', [row.id]);
          await tx.runAsync('DELETE FROM trips WHERE id = ?', [row.id]);
        }
      }
    });
    return this.getLocalTrips(uid);
  }

  async getTripById(id: string): Promise<TripPlan | null> {
    return (await this.getTrips()).find(trip => trip.id === id) ?? null;
  }

  createTrip(data: Omit<TripPlan, 'id' | 'createdAt' | 'isSynced'>): Promise<TripPlan> {
    const id = 'trip_' + Date.now() + '_' + Math.random().toString(36).slice(2);
    return this.saveTrip({
      ...data, id, createdAt: Date.now(), isSynced: false,
      activities: data.activities.map(activity => ({ ...activity, tripId: id })),
    });
  }

  async findUserByEmail(email: string): Promise<{ uid: string; displayName: string } | null> {
    if (typeof remote.findUserByEmail !== 'function') return null;
    return remote.findUserByEmail(email);
  }

  async generateAIItinerary(
    destination: string,
    days: number,
    budget: number,
    preferences?: string
  ): Promise<Activity[]> {
    return generateGeminiItinerary(destination, days, budget, preferences ?? '');
  }

  async saveTrip(trip: TripPlan): Promise<TripPlan> {
    const uid = auth.currentUser?.uid;
    if (!uid || !trip.joinedMemberUids.includes(uid)) throw Error('Hãy đăng nhập lại.');
    const local = { ...trip, isSynced: false };
    await writeTransaction(async tx => {
      await this.localDataSource.saveTrip(local, tx);
      await this.localDataSource.select(uid, trip.id, tx);
      await this.syncQueue.enqueue('trips', 'UPDATE', local, tx, uid);
    });
    void syncEngine.syncNow(true).catch(console.warn);
    return local;
  }

  async deleteTrip(id: string, nextId?: string) {
    const uid = auth.currentUser?.uid;
    if (!uid) throw Error('Hãy đăng nhập lại.');
    await writeTransaction(async tx => {
      const owned = await tx.getFirstAsync('SELECT id FROM trips WHERE id = ? AND creator_uid = ?', [id, uid]);
      if (!owned) throw Error('Chỉ chủ chuyến mới được xóa.');
      await tx.runAsync("INSERT INTO deleted_items VALUES ('trips', ?)", [id]);
      await tx.runAsync("DELETE FROM sync_queue WHERE owner_uid=? AND table_name='expenses' AND json_extract(payload_json, '$.tripId')=?", [uid, id]);
      await tx.runAsync('DELETE FROM expenses WHERE trip_id = ?', [id]);
      await tx.runAsync('DELETE FROM activities WHERE trip_id = ?', [id]);
      await tx.runAsync('DELETE FROM trip_selection WHERE trip_id = ?', [id]);
      await tx.runAsync('DELETE FROM trips WHERE id = ?', [id]);
      if (nextId) await this.localDataSource.select(uid, nextId, tx);
      await this.syncQueue.enqueue('trips', 'DELETE', { id, creatorUid: uid }, tx, uid);
    });
    void syncEngine.syncNow(true).catch(console.warn);
  }

  async saveActivities(tripId: string, activities: Activity[]): Promise<void> {
    const trip = await this.getActiveTrip();
    if (trip && trip.id === tripId) {
      trip.activities = [...trip.activities, ...activities];
      await this.saveTrip(trip);
    }
  }
}
