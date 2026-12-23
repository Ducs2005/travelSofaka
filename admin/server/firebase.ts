import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type DocumentData } from 'firebase-admin/firestore';
import { mergeCatalog } from '../../src/presentation/screens/explore/destinations';
import type { Account, Audit, Command, Data, Destination } from '../shared';
import { auditEntry, conflict, Problem } from './actions';

const cap = 5000;
const str = (value: unknown) => (typeof value === 'string' ? value : '');
const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const time = (value: any) => num(typeof value?.toMillis === 'function' ? value.toMillis() : value);

export function firebaseStore(projectId: string, admins: Set<string>) {
  const app = initializeApp({ projectId });
  const auth = getAuth(app);
  const db = getFirestore(app);

  async function identify(token: string) {
    try {
      return (await auth.verifyIdToken(token, true)).uid;
    } catch {
      throw new Problem(401, 'Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
    }
  }

  async function snapshot(): Promise<Data> {
    let limited = false;
    async function accounts() {
      const result: Account[] = [];
      let page: string | undefined;
      do {
        const batch = await auth.listUsers(1000, page);
        for (const u of batch.users)
          result.push({
            id: u.uid,
            name: u.displayName || u.email?.split('@')[0] || u.uid,
            email: u.email || '',
            disabled: u.disabled,
            admin: admins.has(u.uid),
            createdAt: Date.parse(u.metadata.creationTime) || 0,
            lastLogin: Date.parse(u.metadata.lastSignInTime) || 0,
          });
        page = batch.pageToken;
      } while (page && result.length < cap);
      if (page) limited = true;
      return result;
    }

    async function read(name: string, group = false) {
      const query = group ? db.collectionGroup(name) : db.collection(name);
      const snap = await query.limit(cap + 1).get();
      if (snap.size > cap) limited = true;
      return snap.docs.slice(0, cap).map((doc) => ({
        id: doc.id,
        postId: doc.ref.parent.parent?.id || '',
        data: doc.data(),
      }));
    }
    const [users, posts, hidden, comments, hiddenComments, trips, expenses, places, log] =
      await Promise.all([
        accounts(),
        read('posts'),
        read('hiddenPosts'),
        read('comments', true),
        read('hiddenComments', true),
        read('trips'),
        read('expenses'),
        read('destinations'),
        db.collection('adminAudit').orderBy('createdAt', 'desc').limit(500).get(),
      ]);
    const social = ({ id, data }: { id: string; data: DocumentData }) => ({
      id,
      author: str(data.authorName),
      uid: str(data.authorUid),
      createdAt: time(data.createdAt),
    });
    return {
      limited,
      accounts: users,
      posts: [posts, hidden].flatMap((items, index) =>
        items.map((item) => ({
          ...social(item),
          text: str(item.data.caption),
          image: str(item.data.imageUrl),
          location: str(item.data.destinationTag),
          likes: num(item.data.likesCount),
          comments: num(item.data.commentsCount),
          hidden: !!index,
        })),
      ),
      comments: [comments, hiddenComments].flatMap((items, index) =>
        items.map((item) => ({
          ...social(item),
          postId: item.postId,
          text: str(item.data.body),
          hidden: !!index,
        })),
      ),
      trips: trips.map(({ id, data: d }) => ({
        id,
        title: str(d.title),
        creator: str(d.creatorUid),
        createdAt: time(d.createdAt),
        destinations: Array.isArray(d.destinations) ? d.destinations.map(str) : [],
        members: Array.isArray(d.joinedMemberUids) ? d.joinedMemberUids.length : 0,
        startDate: str(d.startDate),
        endDate: str(d.endDate),
        budget: num(d.budgetTotal),
        spent: num(d.spentTotal),
      })),
      expenses: expenses.map(({ id, data: d }) => ({
        id,
        tripId: str(d.tripId),
        merchant: str(d.merchantName),
        amount: num(d.amount),
        date: str(d.date),
        category: str(d.category),
        ocr: d.isFromOCR === true,
        createdAt: time(d.createdAt),
      })),
      destinations: mergeCatalog(places.map((p) => ({ ...p.data, id: p.id }) as Destination)),
      audit: log.docs.map((d) => d.data() as Audit),
    };
  }

  async function change(actor: string, cmd: Command) {
    const log = auditEntry(actor, cmd);
    const event = db.collection('adminAudit').doc(log.id);
    if (cmd.kind === 'accounts') {
      // Auth and Firestore cannot share a transaction. Record intent before touching Auth.
      await event.create({ ...log, action: 'Yêu cầu ' + log.action.toLowerCase() });
      await auth.updateUser(cmd.id, { disabled: cmd.hide });
      if (cmd.hide) await auth.revokeRefreshTokens(cmd.id);
      await event.set(log);
      return;
    }
    await db.runTransaction(async (tx) => {
      if (cmd.kind === 'destinations') {
        tx.set(db.collection('destinations').doc(cmd.place.id), cmd.place);
      } else {
        const parent = cmd.kind === 'comments' ? db.collection('posts').doc(cmd.postId) : null;
        const visible = (parent ? parent.collection('comments') : db.collection('posts')).doc(cmd.id);
        const archive = (parent ? parent.collection('hiddenComments') : db.collection('hiddenPosts')).doc(
          cmd.id,
        );
        const [from, to] = cmd.hide ? [visible, archive] : [archive, visible];
        const source = await tx.get(from);
        if (!source.exists || (await tx.get(to)).exists) conflict();
        if (parent) {
          const post = await tx.get(parent);
          if (!post.exists) throw new Problem(409, 'Khôi phục bài viết trước khi xử lý bình luận.');
          tx.update(parent, {
            commentsCount: Math.max(0, num(post.get('commentsCount')) + (cmd.hide ? -1 : 1)),
          });
        }
        tx.create(to, source.data()!);
        tx.delete(from);
      }
      tx.create(event, log);
    });
  }
  return { snapshot, change, identify };
}
