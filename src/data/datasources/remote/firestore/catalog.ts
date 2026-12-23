import { collection, onSnapshot } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '@/core/firebase/firebaseConfig';
import { usePlaceStore } from '@/presentation/stores/placeStore';
import { applyCatalog, type CatalogPlace } from '@/presentation/screens/explore/destinations';

export function watchCatalog() {
  let stop: (() => void) | undefined;
  const unsubscribe = onAuthStateChanged(auth, user => {
    stop?.();
    if (!user) return;
    stop = onSnapshot(collection(db, 'destinations'), snapshot => {
      if (snapshot.metadata.fromCache && snapshot.empty) return;
      applyCatalog(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as CatalogPlace & { hidden: boolean })));
      // Notify subscribers after updating the shared catalog in place.
      usePlaceStore.setState({});
    }, () => { /* Keep the bundled or last known catalog when offline or before rules deploy. */ });
  });
  return () => { unsubscribe(); stop?.(); };
}
