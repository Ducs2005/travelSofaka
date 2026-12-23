import { Activity } from './activity';

export interface TripPlan {
  id: string;
  creatorUid: string;
  title: string;
  destinations: string[];
  startDate: string; // "Oct 24, 2026"
  endDate: string;   // "Oct 26, 2026"
  budgetTotal: number;
  spentTotal: number;
  joinedMemberUids: string[];
  /** Ánh xạ uid hoặc mã thành viên đồng hành -> tên hiển thị (đồng bộ offline & đa thiết bị) */
  memberAliases?: Record<string, string>;
  activities: Activity[];
  isActive?: boolean;
  isSynced: boolean;
  createdAt: number;
}
