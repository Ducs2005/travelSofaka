import { displayDate } from '@/core/utils/display';
import { destinationLabel } from '../explore/destinations';
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { palette, typography, radii, spacing, shadows } from '@/core/theme';
import {
  PinIcon,
  HeartIcon,
  CommentIcon,
  RefreshIcon,
} from '@/presentation/components/common/MonochromeIcons';
import { AppLogo } from '@/presentation/components/common/AppLogo';
import { AvatarCircle } from '@/presentation/components/common/AvatarCircle';
import { CommentSheet } from '@/presentation/components/social/CommentSheet';
import { useAuthStore } from '@/presentation/stores/authStore';
import { useSocialStore } from '@/presentation/stores/socialStore';
import { useTripStore } from '@/presentation/stores/tripStore';
import { useAppNavigation } from '@/presentation/navigation/NavigationContext';
import { TravelPost } from '@/domain/entities/post';

interface HomeFeedScreenProps {
  onViewActiveTrip?: () => void;
}

/**
 * SOC-01: Screen 02 — Home Feed.
 * Dữ liệu bài đăng lấy từ socialStore (Firestore + cache SQLite), tương tác Like / Comment thật.
 */
export const HomeFeedScreen: React.FC<HomeFeedScreenProps> = ({
  onViewActiveTrip,
}) => {

  const { navigate } = useAppNavigation();
  const currentUid = useAuthStore((state) => state.user?.uid);
  const { activeTrip } = useTripStore();
  const {
    posts,
    commentsByPost,
    likedPostIds,
    pendingCount,
    pausedCount,
    isSyncing,
    isOnline,
    isLoading,
    isRefreshing,
    error,
    loadFeed,
    deletePost,
    toggleLike,
    loadComments,
    addComment,
    syncPending,
    clearError,
  } = useSocialStore();

  const confirmDeletePost = useCallback(
    (post: TravelPost) => {
      Alert.alert('Xóa bài viết?', 'Bạn có chắc muốn xóa bài viết này không?', [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => {
            void deletePost(post.id).catch(() =>
              Alert.alert('Không thể xóa', 'Vui lòng thử lại sau.')
            );
          },
        },
      ]);
    },
    [deletePost]
  );

  const [commentTarget, setCommentTarget] = useState<TravelPost | null>(null);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  const handleRefresh = useCallback(() => {
    void loadFeed({ silent: true });
  }, [loadFeed]);

  const handleSyncNow = useCallback(async (paused: boolean) => {
    const result = await syncPending(paused);
    if (!result) return;
    Alert.alert(
      'Đồng bộ dữ liệu',
      `Đã gửi ${result.pushed} mục.` +
        (result.failed ? ` Còn ${result.failed} mục gửi lỗi, dữ liệu vẫn được giữ trên máy.` : '')
    );
  }, [syncPending]);

  const openComments = useCallback(
    (post: TravelPost) => {
      setCommentTarget(post);
      void loadComments(post.id);
    },
    [loadComments]
  );

  const activeTripLabel = activeTrip
    ? `Chuyến đang mở · ${displayDate(activeTrip.startDate)}`
    : 'Chuyến đang mở';

  return (
    <View style={styles.screenContainer}>
      <ScrollView
        style={styles.scrollArea}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={palette.teal[700]}
          />
        }
      >
        {/* TOP BRAND BAR WITH SAFE NOTCH INSET */}
        <View style={[styles.topBrandBar, { paddingTop: 12 }]}>
          <View style={styles.brandTitleRow}>
            <AppLogo size={34} />
            <Text style={styles.brandTitleText}>TravelSofaka</Text>
          </View>

          <TouchableOpacity
            style={styles.createPostBtn}
            onPress={() => navigate('CREATE_POST')}
            activeOpacity={0.8}
          >
            <Text style={styles.createPostBtnText}>+ Viết bài</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.contentPadding}>
          {/* TRẠNG THÁI ĐỒNG BỘ NGOẠI TUYẾN */}
          {(!isOnline || pendingCount > 0) && (
            <TouchableOpacity
              style={styles.syncBanner}
              disabled={!isOnline || isSyncing || !pendingCount}
              onPress={() => void handleSyncNow(false)}
              activeOpacity={0.85}
            >
              <View style={styles.syncDot} />
              <Text style={styles.syncText}>
                {isOnline
                  ? `${pendingCount} mục chờ đồng bộ`
                  : `Ngoại tuyến • ${pendingCount} mục đang chờ`}
              </Text>
              {isOnline && (
                <View style={styles.syncActionRow}>
                  <RefreshIcon size={13} color={palette.teal[700]} />
                  <Text style={styles.syncAction}>{isSyncing ? 'Đang gửi…' : 'Đồng bộ'}</Text>
                </View>
              )}
            </TouchableOpacity>
          )}

          {pausedCount > 0 && (
            <TouchableOpacity
              style={[styles.syncBanner, { marginTop: 6 }]}
              accessibilityRole="button"
              disabled={!isOnline || isSyncing}
              onPress={() => void handleSyncNow(true)}
            >
              <Text style={styles.syncText}>{pausedCount} mục tạm dừng sau 5 lần lỗi</Text>
              <Text style={styles.syncAction}>
                {!isOnline ? 'Cần kết nối mạng' : isSyncing ? 'Đang gửi…' : 'Thử lại'}
              </Text>
            </TouchableOpacity>
          )}

          {/* LỖI TẢI DỮ LIỆU */}
          {error && (
            <TouchableOpacity style={styles.errorBanner} onPress={clearError}>
              <Text style={styles.errorText}>{error}</Text>
            </TouchableOpacity>
          )}

          {/* ACTIVE TRIP BANNER */}
          {activeTrip && (
            <View style={styles.activeTripCard}>
              <View style={styles.activeTripTopRow}>
                <View style={styles.activeTripPill}>
                  <Text style={styles.activeTripPillText}>{activeTripLabel}</Text>
                </View>

                <TouchableOpacity
                  onPress={onViewActiveTrip}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.viewTripText}>Xem →</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.activeTripTitle}>{activeTrip.title}</Text>
            </View>
          )}

          {/* DANH SÁCH BÀI ĐĂNG */}
          {isLoading && posts.length === 0 ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={palette.teal[700]} />
              <Text style={styles.loadingText}>Đang tải bảng tin…</Text>
            </View>
          ) : posts.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>Chưa có bài viết nào</Text>
              <Text style={styles.emptyText}>Hãy là người đầu tiên chia sẻ chuyến đi của bạn!</Text>
            </View>
          ) : (
            posts.map((post) => {
              const isLiked = likedPostIds.includes(post.id);
              return (
                <View key={post.id} style={styles.postCard}>
                  {/* Author row */}
                  <View style={styles.authorRow}>
                    <AvatarCircle uri={post.authorAvatar} name={post.authorName} size={38} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.authorName}>{post.authorName}</Text>
                      <View style={styles.locationRow}>
                        <PinIcon size={12} color={palette.teal[700]} />
                        <Text style={styles.locationText}>
                          {destinationLabel(post.destinationTag)}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.authorRight}>
                      {post.isSynced === false ? (
                        <Text style={styles.pendingTag}>Chờ đồng bộ</Text>
                      ) : (
                        <Text style={styles.timeAgoText}>{post.timeAgo}</Text>
                      )}
                      {currentUid === post.authorUid && (
                        <TouchableOpacity onPress={() => confirmDeletePost(post)} hitSlop={8}>
                          <Text style={styles.deletePostText}>Xóa</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>

                  {/* Post image */}
                  <Image source={{ uri: post.imageUrl }} style={styles.postImage} />

                  {/* Caption */}
                  {!!post.caption && <Text style={styles.captionText}>{post.caption}</Text>}

                  {/* Action Row */}
                  <View style={styles.engagementRow}>
                    <View style={styles.engagementLeft}>
                      <TouchableOpacity
                        style={styles.statBtn}
                        disabled={post.isSynced === false}
                        onPress={() => void toggleLike(post.id)}
                      >
                        <HeartIcon
                          size={16}
                          filled={isLiked}
                          color={isLiked ? '#EF4444' : palette.slate[500]}
                        />
                        <Text style={[styles.statText, isLiked && styles.statTextLiked]}>
                          {post.likesCount} lượt thích
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity style={styles.statBtn} disabled={post.isSynced === false} onPress={() => openComments(post)}>
                        <CommentIcon size={14} color={palette.slate[500]} />
                        <Text style={styles.statText}>{post.commentsCount} bình luận</Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      onPress={() =>
                        navigate('DESTINATION_DETAILS', {
                          title: post.destinationTag.replace('📍 ', ''),
                          image: post.imageUrl,
                        })
                      }
                    >
                      <Text style={styles.viewPlaceText}>Địa điểm →</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* BOTTOM NAV BAR */}

      {/* COMMENT SHEET */}
      <CommentSheet
        key={commentTarget?.id}
        post={commentTarget}
        comments={commentTarget ? commentsByPost[commentTarget.id] ?? [] : []}
        onClose={() => setCommentTarget(null)}
        onSubmit={async (body) => {
          return commentTarget ? addComment(commentTarget.id, body) : false;
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: palette.common.white,
    justifyContent: 'space-between',
  },
  scrollArea: {
    flex: 1,
  },
  topBrandBar: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: palette.teal[700],
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoBadgeText: {
    color: palette.common.white,
    fontWeight: '800',
    fontSize: 16,
  },
  brandTitleText: {
    fontSize: 18,
    fontWeight: '800',
    color: palette.slate[900],
  },
  createPostBtn: {
    backgroundColor: palette.coral[800],
    paddingHorizontal: 14,
    minHeight: 38,
    justifyContent: 'center',
    borderRadius: radii.full,
    ...shadows.sm,
  },
  createPostBtnText: {
    color: palette.common.white,
    fontSize: typography.fontSizes.sm,
    fontWeight: '700',
  },
  contentPadding: {
    paddingHorizontal: 16,
    gap: 16,
    paddingBottom: 16,
  },
  syncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  syncDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: palette.amber[500],
  },
  syncText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
  },
  syncActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  syncAction: {
    fontSize: 12,
    fontWeight: '800',
    color: palette.teal[700],
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B91C1C',
  },
  activeTripCard: {
    backgroundColor: palette.teal[700],
    borderRadius: 18,
    padding: 16,
    gap: 10,
    ...shadows.sm,
  },
  activeTripTopRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  activeTripPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  activeTripPillText: {
    color: palette.common.white,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  viewTripText: {
    color: palette.common.white,
    fontSize: 12,
    fontWeight: '700',
  },
  activeTripTitle: {
    color: palette.common.white,
    fontSize: 15,
    fontWeight: '800',
  },
  loadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 10,
  },
  loadingText: {
    fontSize: 12,
    color: palette.slate[500],
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
    gap: 6,
    borderWidth: 1,
    borderColor: palette.slate[100],
    borderRadius: 18,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: palette.slate[900],
  },
  emptyText: {
    fontSize: 12,
    color: palette.slate[500],
    textAlign: 'center',
  },
  postCard: {
    backgroundColor: palette.common.white,
    borderWidth: 1,
    borderColor: palette.slate[100],
    borderRadius: 18,
    padding: 14,
    gap: 12,
    ...shadows.sm,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  authorAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: palette.slate[100],
  },
  authorName: {
    fontSize: typography.fontSizes.base,
    fontWeight: '700',
    color: palette.slate[900],
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 1,
  },
  locationText: {
    fontSize: 12,
    color: palette.teal[700],
    fontWeight: '600',
  },
  timeAgoText: {
    fontSize: 12,
    color: palette.slate[500],
  },
  authorRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  deletePostText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B91C1C',
  },
  pendingTag: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B45309',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  postImage: {
    width: '100%',
    height: 180,
    borderRadius: 14,
    resizeMode: 'cover',
  },
  captionText: {
    fontSize: typography.fontSizes.base,
    color: palette.slate[700],
    lineHeight: 20,
  },
  engagementRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: palette.slate[50],
  },
  engagementLeft: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 14,
  },
  statBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statText: {
    fontSize: 12,
    color: palette.slate[500],
    fontWeight: '600',
  },
  statTextLiked: {
    color: palette.coral[800],
    fontWeight: '700',
  },
  viewPlaceText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.teal[700],
  },
});
