import type { CatalogPlace } from '../src/presentation/screens/explore/destinations';

export const imageTypes = ['image/jpeg','image/png','image/webp'];
export const maxImageBytes = 10 * 1024 * 1024;

export type Destination = CatalogPlace & { hidden: boolean };
type Entry = { id: string; createdAt: number };
export type Account = Entry & {
  name: string;
  email: string;
  disabled: boolean;
  admin: boolean;
  lastLogin: number;
};
export type Post = Entry & {
  author: string;
  uid: string;
  text: string;
  location: string;
  image: string;
  likes: number;
  comments: number;
  hidden: boolean;
};
export type Comment = Pick<Post, 'id' | 'createdAt' | 'author' | 'uid' | 'text' | 'hidden'> & {
  postId: string;
};
export type Trip = Entry & {
  title: string;
  destinations: string[];
  creator: string;
  members: number;
  startDate: string;
  endDate: string;
  budget: number;
  spent: number;
};
export type Expense = Entry & {
  tripId: string;
  merchant: string;
  amount: number;
  category: string;
  ocr: boolean;
  date: string;
};
export type Audit = Entry & { actor: string; action: string; target: string; reason: string };
export type Data = {
  accounts: Account[];
  posts: Post[];
  trips: Trip[];
  expenses: Expense[];
  destinations: Destination[];
  comments: Comment[];
  audit: Audit[];
  limited: boolean;
};
export type Command =
  | { kind: 'accounts' | 'posts'; id: string; hide: boolean; reason: string }
  | { kind: 'comments'; postId: string; id: string; hide: boolean; reason: string }
  | { kind: 'destinations'; place: Destination };
export type Config = {
  demo: boolean;
  firebase?: { apiKey: string; projectId: string; authDomain: string };
};
