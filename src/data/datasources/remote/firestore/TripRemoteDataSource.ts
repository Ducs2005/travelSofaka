import {
  collection,
  documentId, getDocsFromServer, writeBatch, deleteDoc, limit,
  doc,
  getDoc,
  addDoc,
  setDoc,
  updateDoc,
  query,
  where,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { auth, db } from '@/core/firebase/firebaseConfig';
import { TripPlan } from '@/domain/entities/trip';
import { Activity } from '@/domain/entities/activity';

function timestampToMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return Date.now();
}

export class TripRemoteDataSource {
  private col = collection(db, 'trips');

  async getTrips(uid: string): Promise<TripPlan[]> {
    // SQLite already orders the trips by selection and creation date.
    const q = query(this.col, where('joinedMemberUids', 'array-contains', uid));
    const snap = await getDocsFromServer(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...data,
        id: d.id,
        createdAt: timestampToMs(data.createdAt),
        activities: data.activities ?? [],
      } as TripPlan;
    });
  }

  async getTripById(tripId: string): Promise<TripPlan | null> {
    const snap = await getDoc(doc(this.col, tripId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ...data,
      id: snap.id,
      createdAt: timestampToMs(data.createdAt),
      activities: data.activities ?? [],
    } as TripPlan;
  }

  async createTrip(tripData: Omit<TripPlan, 'id' | 'createdAt' | 'isSynced'>): Promise<TripPlan> {
    const docRef = await addDoc(this.col, {
      ...tripData,
      isSynced: true,
      createdAt: serverTimestamp(),
    });
    return {
      ...tripData,
      id: docRef.id,
      isSynced: true,
      createdAt: Date.now(),
    };
  }

  async saveActivities(tripId: string, activities: Activity[]): Promise<void> {
    const tripRef = doc(this.col, tripId);
    const snap = await getDoc(tripRef);
    if (!snap.exists()) return;
    const existing: Activity[] = snap.data().activities ?? [];
    await updateDoc(tripRef, { activities: [...existing, ...activities] });
  }

  async deleteTrip(id: string, creatorUid: string) {
    const requireOwner = () => {
      if (!creatorUid || auth.currentUser?.uid !== creatorUid) throw Error('Cần đăng nhập bằng tài khoản chủ chuyến.');
    };
    requireOwner();
    const owned = await getDocsFromServer(query(this.col,
      where('creatorUid', '==', creatorUid), where(documentId(), '==', id)));
    if (owned.empty) return;
    // Remove children first, while membership rules still allow access.
    const trip = doc(this.col, id);
    const children = [
      query(collection(db, 'expenses'), where('tripId', '==', id), limit(100)),
      query(collection(trip, 'activities'), limit(100)),
    ];
    for (const source of children) {
      for (;;) {
        const page = await getDocsFromServer(source);
        if (page.empty) break;
        const batch = writeBatch(db);
        page.forEach(item => batch.delete(item.ref));
        requireOwner();
        await batch.commit();
        if (page.size < 100) break;
      }
    }
    requireOwner();
    await deleteDoc(trip);
  }

  async findUserByEmail(email: string): Promise<{ uid: string; displayName: string } | null> {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return null;
    const q = query(collection(db, 'users'), where('email', '==', normalized), limit(1));
    const snap = await getDocsFromServer(q);
    if (snap.empty) return null;
    const docSnap = snap.docs[0];
    const data = docSnap.data();
    return {
      uid: (typeof data.uid === 'string' && data.uid) ? data.uid : docSnap.id,
      displayName: (typeof data.displayName === 'string' && data.displayName.trim())
        ? data.displayName.trim()
        : normalized,
    };
  }

  async upsertTrip(trip: TripPlan): Promise<void> {
    const { id, ...rest } = trip;
    await setDoc(doc(this.col, id), { ...rest, isSynced: true }, { merge: true });
  }
}

