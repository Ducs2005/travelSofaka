import { getDatabase } from './database';
import { TripPlan } from '@/domain/entities/trip';
import { Activity } from '@/domain/entities/activity';

export class TripLocalDataSource {
  async getTrips(uid: string): Promise<TripPlan[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<any>(
      `SELECT t.*, s.trip_id = t.id AS selected FROM trips t
       LEFT JOIN trip_selection s ON s.uid = ?
       WHERE t.creator_uid = ? OR EXISTS
         (SELECT 1 FROM json_each(t.joined_member_uids) WHERE value = ?)
       ORDER BY selected DESC, created_at DESC`, [uid, uid, uid]
    );
    return Promise.all(rows.map(row => this.readTrip(row)));
  }

  async select(uid: string, id: string, db?: Awaited<ReturnType<typeof getDatabase>>) {
    const connection = db ?? await getDatabase();
    await connection.runAsync('INSERT OR REPLACE INTO trip_selection(uid, trip_id) VALUES (?, ?)', [uid, id]);
  }

  private async readTrip(tripRow: any): Promise<TripPlan> {
    const db = await getDatabase();
    const activityRows = await db.getAllAsync<any>(
      'SELECT * FROM activities WHERE trip_id = ? ORDER BY day_index ASC, time ASC',
      [tripRow.id]
    );

    return {
      id: tripRow.id,
      creatorUid: tripRow.creator_uid,
      title: tripRow.title,
      destinations: JSON.parse(tripRow.destinations),
      startDate: tripRow.start_date,
      endDate: tripRow.end_date,
      budgetTotal: tripRow.budget_total,
      spentTotal: tripRow.spent_total,
      joinedMemberUids: JSON.parse(tripRow.joined_member_uids),
      memberAliases: tripRow.member_aliases ? JSON.parse(tripRow.member_aliases) : {},
      isActive: Boolean(tripRow.selected),
      isSynced: Boolean(tripRow.is_synced),
      createdAt: tripRow.created_at,
      activities: activityRows.map((a) => ({
        id: a.id,
        tripId: a.trip_id,
        dayIndex: a.day_index,
        time: a.time,
        title: a.title,
        locationName: a.location_name,
        estimatedCost: a.estimated_cost,
        isCompleted: Boolean(a.is_completed),
      })),
    };
  }

  async saveTrip(trip: TripPlan, db: Awaited<ReturnType<typeof getDatabase>>): Promise<void> {
    await db.runAsync(
      `INSERT INTO trips
      (id, creator_uid, title, destinations, start_date, end_date, budget_total, spent_total, joined_member_uids, member_aliases, is_active, is_synced, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET title=excluded.title, destinations=excluded.destinations,
      start_date=excluded.start_date, end_date=excluded.end_date, budget_total=excluded.budget_total,
      joined_member_uids=excluded.joined_member_uids, member_aliases=excluded.member_aliases, is_synced=excluded.is_synced`,
      [
        trip.id,
        trip.creatorUid,
        trip.title,
        JSON.stringify(trip.destinations),
        trip.startDate,
        trip.endDate,
        trip.budgetTotal,
        trip.spentTotal,
        JSON.stringify(trip.joinedMemberUids),
        JSON.stringify(trip.memberAliases ?? {}),
        trip.isActive ? 1 : 0,
        trip.isSynced ? 1 : 0,
        trip.createdAt,
      ]
    );

    await db.runAsync('DELETE FROM activities WHERE trip_id = ?', [trip.id]);
    if (trip.activities && trip.activities.length > 0) {
      for (const act of trip.activities) {
        await db.runAsync(
          `INSERT OR REPLACE INTO activities 
          (id, trip_id, day_index, time, title, location_name, estimated_cost, is_completed)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            act.id,
            trip.id,
            act.dayIndex,
            act.time,
            act.title,
            act.locationName || null,
            act.estimatedCost || 0,
            act.isCompleted ? 1 : 0,
          ]
        );
      }
    }
  }
}
