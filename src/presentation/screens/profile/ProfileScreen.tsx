import { destinationLabel } from '../explore/destinations';
import { displayError, displayDate } from '@/core/utils/display';
import { PostLocalDataSource } from '@/data/datasources/local/sqlite/PostLocalDataSource';
import type { TravelPost } from '@/domain/entities/post';
import { defaultFilters, usePlaceStore } from '@/presentation/stores/placeStore';
import { LibraryStatus, PlaceCard } from '../explore/PlaceCard';
import * as ImagePicker from 'expo-image-picker';
import { createPostImageStorage } from '@/data/datasources/remote/storage/PostImageStorage';
import { useTripStore } from '@/presentation/stores/tripStore';
import { tripDate, tripStatus } from '@/domain/usecases/trip/tripDates';
import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Alert,
  Platform,
} from 'react-native';
import { palette, typography, radii, spacing } from '@/core/theme';
import { Card, Button, AvatarCircle, DestinationAutocomplete } from '@/presentation/components/common';
import {
  PinIcon,
  EditIcon,
  CameraIcon,
  HeartIcon,
  BookmarkIcon,
  MapIcon,
  LogOutIcon,
} from '@/presentation/components/common/MonochromeIcons';
import { useAuthStore } from '@/presentation/stores/authStore';
import { useSocialStore } from '@/presentation/stores/socialStore';
import { useAppNavigation } from '@/presentation/navigation/NavigationContext';
import { AuthRepositoryImpl } from '@/data/repositories/AuthRepositoryImpl';
import { saveProfile, type ProfileDraft } from './saveProfile';

const authRepo = new AuthRepositoryImpl();
const cache = new PostLocalDataSource();

// ─── Edit Profile Modal ───────────────────────────────────────────────────────
interface EditProfileModalProps {
  initialName: string;
  initialAvatar?: string;
  initialBio: string;
  initialLocation: string;
  onClose: () => void;
  onSave: (data: ProfileDraft) => Promise<void>;
}

const EditProfileModal: React.FC<EditProfileModalProps> = ({
  initialName,
  initialAvatar,
  initialBio,
  initialLocation,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(initialName);
  const [bio, setBio] = useState(initialBio);
  const [location, setLocation] = useState(initialLocation);
  const [photo, setPhoto] = useState<string>();
  const pickPhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.85,
      });
      if (!result.canceled) setPhoto(result.assets[0].uri);
    } catch { setError('Không mở được thư viện ảnh. Hãy kiểm tra quyền truy cập.'); }
  };
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const savingRef = React.useRef(false);
  const handleSave = async () => {
    if (savingRef.current) return;
    if (!name.trim()) {
      setError('Tên hiển thị không được để trống');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave({ displayName: name, bio, location, photoUri: photo });
      onClose();
    } catch (e: unknown) {
      setError(displayError(e, 'Lưu thất bại'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal animationType="slide" transparent onRequestClose={() => { if (!saving) onClose(); }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.modalOverlay}
      >
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.modalSheet} contentContainerStyle={{ paddingBottom: 54 }}>
          <View style={styles.modalHandle} />
          <Text style={styles.modalTitle}>Chỉnh sửa hồ sơ</Text>

          <TouchableOpacity disabled={saving} onPress={pickPhoto} style={styles.photoPicker}>
            {(photo || initialAvatar) ? <Image source={{ uri: photo || initialAvatar }} style={styles.avatar} /> : null}
            <Text style={styles.editBtnText}>Chọn ảnh đại diện</Text>
          </TouchableOpacity>
          {photo && <Text style={styles.emptyDesc}>Ảnh sẽ được tải lên khi bạn bấm Lưu.</Text>}
          <Text style={styles.inputLabel}>Tên hiển thị *</Text>
          <TextInput
            editable={!saving}
            style={styles.textInput}
            value={name}
            onChangeText={setName}
            placeholder="Nguyễn Văn A"
            placeholderTextColor={palette.slate[500]}
          />

          <Text style={styles.inputLabel}>Giới thiệu bản thân</Text>
          <TextInput
            editable={!saving}
            style={[styles.textInput, styles.textArea]}
            value={bio}
            onChangeText={setBio}
            placeholder="Chia sẻ đôi điều về bạn..."
            placeholderTextColor={palette.slate[500]}
            multiline
            numberOfLines={3}
          />

          <DestinationAutocomplete
            label="Vị trí"
            placeholder="Đà Nẵng, Việt Nam"
            multiple={false}
            value={location}
            onChangeText={setLocation}
            containerStyle={{ marginTop: spacing.sm, marginBottom: 0 }}
          />

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={saving}>
              <Text style={styles.cancelBtnText}>Huỷ</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.6 }]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={palette.common.white} size="small" />
              ) : (
                <Text style={styles.saveBtnText}>Lưu</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
};

// ─── ProfileScreen ────────────────────────────────────────────────────────────
export const ProfileScreen: React.FC = () => {
  const { navigate } = useAppNavigation();
  const { user, logout } = useAuthStore();
  const { posts, deletePost } = useSocialStore();
  const { trips, selectTrip, isLoading: loadingTrips } = useTripStore();
  const history = trips.filter(t => tripStatus(t) === 'Đã kết thúc')
    .sort((a, b) => tripDate(b.endDate).getTime() - tripDate(a.endDate).getTime());
  const { entries, tab: activeSubTab, setTab: setActiveSubTab, loading, error } = usePlaceStore();
  const saved = entries.filter(e => e.savedAt);
  const notes = entries.filter(e => !e.savedAt && (e.stars || e.note));
  const [postId, setPostId] = useState<string>();
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const [cached, setCached] = useState<TravelPost[]>([]);
  const uid = user?.uid;
  React.useEffect(() => {
    let mounted = true;
    setCached([]);
    if (uid) void cache.getByAuthor(uid).then(items => {
      if (mounted) setCached(items);
    }).catch(() => undefined);
    return () => { mounted = false; };
  }, [uid, posts.length]);
  const myPosts = useMemo(() => {
    const mine = [...cached, ...posts].filter(p => p.authorUid === uid);
    return [...new Map(mine.map(p => [p.id, p])).values()].sort((a,b) => b.createdAt - a.createdAt);
  }, [cached, posts, uid]);

  const selectedPost = myPosts.find(p => p.id === postId);
  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await authRepo.logout();
      logout();
      navigate('LOGIN');
    } catch {
      setSigningOut(false);
      Alert.alert('Không đăng xuất được', 'Vui lòng thử lại.');
    }
  };

  const handleSaveProfile = async (data: ProfileDraft) => {
    if (!user) return;
    await saveProfile(user.uid, data,
      (uri, uid) => createPostImageStorage().uploadAvatarImage(uri, uid),
      changes => authRepo.updateProfile(changes));
  };

  if (!user) {
    return (
      <Card>
        <Text style={{ textAlign: 'center', color: palette.slate[600] }}>Chưa đăng nhập.</Text>
        <Button
          title="Đăng nhập"
          variant="primary"
          onPress={() => navigate('LOGIN')}
          style={{ marginTop: spacing.base }}
        />
      </Card>
    );
  }


  return (
    <>
      <View style={styles.container}>
        {/* ── Header Card ── */}
        <Card style={styles.headerCard}>
          <View style={styles.profileHeader}>
            <AvatarCircle uri={user.avatarUrl} name={user.displayName} size={64} style={styles.avatar} />
            <View style={{ flex: 1 }}>
              <Text style={styles.profileName}>{user.displayName}</Text>
              <Text style={styles.profileEmail} numberOfLines={1}>
                {user.email}
              </Text>
              {user.location ? (
                <View style={styles.locationChip}>
                  <PinIcon size={12} color={palette.teal[700]} />
                  <Text style={styles.locationChipText} numberOfLines={1}>{user.location}</Text>
                </View>
              ) : null}
            </View>
            {/* Edit button */}
            <TouchableOpacity style={styles.editBtn} onPress={() => setEditingUid(user.uid)}>
              <EditIcon size={13} color={palette.slate[600]} />
              <Text style={styles.editBtnText}>Sửa</Text>
            </TouchableOpacity>
          </View>

          {user.bio ? (
            <Text style={styles.profileBio}>{user.bio}</Text>
          ) : (
            <TouchableOpacity onPress={() => setEditingUid(user.uid)}>
              <Text style={styles.profileBioPlaceholder}>
                + Thêm giới thiệu bản thân…
              </Text>
            </TouchableOpacity>
          )}

          {/* Stats */}
          <View style={styles.statsRow}>
            <TouchableOpacity style={styles.statBox} onPress={() => navigate('TRIP_DETAILS')}>
              <Text style={styles.statNum}>{trips.length}</Text>
              <Text style={styles.statLabel}>CHUYẾN ĐI</Text>
            </TouchableOpacity>
            <View style={styles.statDivider} />
            <TouchableOpacity style={styles.statBox} onPress={() => setActiveSubTab('saved')}>
              <Text style={styles.statNum}>{loading || error ? '–' : saved.length}</Text>
              <Text style={styles.statLabel}>ĐÃ LƯU</Text>
            </TouchableOpacity>
            <View style={styles.statDivider} />
            <TouchableOpacity style={styles.statBox} onPress={() => setActiveSubTab('posts')}>
              <Text style={styles.statNum}>{myPosts.length}</Text>
              <Text style={styles.statLabel}>BÀI VIẾT</Text>
            </TouchableOpacity>
          </View>
        </Card>

        {/* ── Tabs ── */}
        <View style={styles.subTabRow}>
          {(['posts', 'saved', 'history'] as const).map((tab) => (
            <TouchableOpacity
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeSubTab === tab }}
              onPress={() => setActiveSubTab(tab)}
              style={[styles.subTabButton, activeSubTab === tab && styles.subTabButtonActive]}
            >
              <Text
                style={[styles.subTabText, activeSubTab === tab && styles.subTabTextActive]}
              >
                {tab === 'posts' ? 'Bài viết' : tab === 'saved' ? 'Đã lưu' : 'Lịch sử'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Tab: POSTS ── */}
        {activeSubTab === 'posts' && (
          <>
            {myPosts.length === 0 ? (
              <Card style={styles.emptyCard}>
                <View style={styles.emptyIconWrap}>
                  <CameraIcon size={30} color={palette.slate[400]} />
                </View>
                <Text style={styles.emptyTitle}>Chưa có bài đăng nào</Text>
                <Text style={styles.emptyDesc}>
                  Chia sẻ những khoảnh khắc du lịch của bạn!
                </Text>
                <Button
                  title="Tạo bài đăng đầu tiên"
                  variant="primary"
                  size="sm"
                  onPress={() => navigate('CREATE_POST')}
                  style={{ marginTop: spacing.base }}
                />
              </Card>
            ) : (
              <View style={styles.photoGrid}>
                {myPosts.map((post) => (
                  <TouchableOpacity key={post.id} style={styles.gridTouch} onPress={() => setPostId(post.id)}>
                    {post.imageUrl ? <Image source={{ uri: post.imageUrl }} style={styles.gridImage} /> :
                      <Text numberOfLines={4} style={{ padding: 10 }}>{post.caption}</Text>}
                    <View style={styles.gridOverlay}>
                      <HeartIcon size={13} filled color="#EF4444" />
                      <Text style={styles.gridLikes}>{post.likesCount}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </>
        )}

        {/* ── Tab: SAVED ── */}
        {activeSubTab === 'saved' && <>
          <LibraryStatus />
          {saved.length > 0 && <Text style={styles.emptyTitle}>Địa điểm yêu thích ({saved.length})</Text>}
          {saved.map(item => <PlaceCard key={item.id} item={item} />)}
          {!!notes.length && <Text style={styles.emptyTitle}>Đã đánh giá nhưng chưa lưu</Text>}
          {notes.map(item => <PlaceCard key={item.id} item={item} />)}
        </>}
        {activeSubTab === 'saved' && !loading && !error && !saved.length && !notes.length && (
          <Card style={styles.emptyCard}>
            <View style={styles.emptyIconWrap}>
              <BookmarkIcon size={30} color={palette.slate[400]} />
            </View>
            <Text style={styles.emptyTitle}>Chưa có địa điểm nào được lưu</Text>
            <Text style={styles.emptyDesc}>
              Khám phá và lưu các địa điểm yêu thích để xem lại sau.
            </Text>
            <Button
              title="Khám phá ngay"
              variant="primary"
              size="sm"
              onPress={() => { usePlaceStore.getState().filter(defaultFilters); navigate('EXPLORE'); }}
              style={{ marginTop: spacing.base }}
            />
          </Card>
        )}

        {/* ── Tab: HISTORY ── */}
        {activeSubTab === 'history' && history.map(trip => (
          <TouchableOpacity key={trip.id} disabled={loadingTrips} onPress={async () => {
            await selectTrip(trip.id);
            if (useTripStore.getState().activeTrip?.id === trip.id) navigate('TRIP_DETAILS');
            else Alert.alert('Không mở được chuyến đi.');
          }}>
            <Card style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>{trip.title}</Text>
              <Text style={styles.emptyDesc}>{displayDate(trip.startDate)} – {displayDate(trip.endDate)}</Text>
              <Text style={styles.emptyDesc}>Đã chi {trip.spentTotal.toLocaleString('vi-VN')} ₫ · Xem chuyến đi →</Text>
            </Card>
          </TouchableOpacity>
        ))}
        {activeSubTab === 'history' && !history.length && (
          <Card style={styles.emptyCard}>
            <View style={styles.emptyIconWrap}>
              <MapIcon size={30} color={palette.slate[400]} />
            </View>
            <Text style={styles.emptyTitle}>Chưa có lịch sử chuyến đi</Text>
            <Text style={styles.emptyDesc}>
              Các chuyến đi đã hoàn thành sẽ hiển thị ở đây.
            </Text>
            <Button
              title="Lên kế hoạch chuyến đi"
              variant="primary"
              size="sm"
              onPress={() => navigate('TRIP_PLANNER', { newTrip: true })}
              style={{ marginTop: spacing.base }}
            />
          </Card>
        )}

        {/* ── Sign Out ── */}
        <TouchableOpacity
          style={[styles.signOutBtn, signingOut && { opacity: 0.5 }]}
          onPress={handleSignOut}
          disabled={signingOut}
        >
          {signingOut ? (
            <ActivityIndicator color={palette.coral[800]} size="small" />
          ) : (
            <View style={styles.signOutRow}>
              <LogOutIcon size={16} color={palette.coral[800]} />
              <Text style={styles.signOutText}>Đăng xuất</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {!!selectedPost && (
        <Modal animationType="slide" transparent onRequestClose={() => setPostId(undefined)}>
          <View style={styles.modalOverlay}>
            <ScrollView style={styles.modalSheet} contentContainerStyle={{ gap: 14, paddingBottom: 56 }}>
              <Text style={styles.profileName}>{destinationLabel(selectedPost.destinationTag)}</Text>
              {!!selectedPost.imageUrl && <Image source={{ uri: selectedPost.imageUrl }} style={styles.preview} />}
              <Text style={styles.profileBio}>{selectedPost.caption}</Text>
              <Text>{selectedPost.likesCount} lượt thích · {selectedPost.commentsCount} bình luận</Text>
              <Button title="Xem địa điểm" onPress={() => {
                setPostId(undefined);
                navigate('DESTINATION_DETAILS', { title: selectedPost.destinationTag, image: selectedPost.imageUrl });
              }} />
              <Button
                title="Xóa bài viết"
                variant="secondary"
                onPress={() => {
                  Alert.alert('Xóa bài viết?', 'Bạn có chắc muốn xóa bài viết này không?', [
                    { text: 'Hủy', style: 'cancel' },
                    {
                      text: 'Xóa',
                      style: 'destructive',
                      onPress: async () => {
                        try {
                          await deletePost(selectedPost.id);
                          setPostId(undefined);
                        } catch {
                          Alert.alert('Không thể xóa', 'Vui lòng thử lại sau.');
                        }
                      },
                    },
                  ]);
                }}
              />
              <Button title="Đóng" variant="outline" onPress={() => setPostId(undefined)} />
            </ScrollView>
          </View>
        </Modal>
      )}

      {/* ── Edit Modal ── */}
      {editingUid === user.uid && (
        <EditProfileModal
          key={user.uid}
          initialAvatar={user.avatarUrl}
          initialName={user.displayName}
          initialBio={user.bio ?? ''}
          initialLocation={user.location ?? ''}
          onClose={() => setEditingUid((uid) => uid === user.uid ? null : uid)}
          onSave={handleSaveProfile}
        />
      )}
    </>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    gap: spacing.base,
    paddingBottom: 24,
  },
  // Header
  headerCard: { backgroundColor: palette.common.white },
  profileHeader: {
    flexDirection: 'row',
    gap: spacing.base,
    alignItems: 'flex-start',
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: radii.full,
    borderWidth: 3,
    borderColor: palette.teal[200],
    backgroundColor: palette.slate[200],
  },
  profileName: {
    fontSize: typography.fontSizes.lg,
    fontWeight: typography.fontWeights.extrabold,
    color: palette.slate[900],
  },
  profileEmail: {
    fontSize: typography.fontSizes.xs,
    color: palette.slate[500],
    marginTop: 1,
  },
  profileBio: {
    fontSize: typography.fontSizes.sm,
    color: palette.slate[600],
    marginTop: spacing.base,
    lineHeight: typography.lineHeights.sm,
  },
  profileBioPlaceholder: {
    fontSize: typography.fontSizes.sm,
    color: palette.teal[500],
    marginTop: spacing.base,
    fontStyle: 'italic',
  },
  locationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    backgroundColor: palette.teal[50],
    borderWidth: 1,
    borderColor: palette.teal[200],
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
    marginTop: 5,
  },
  locationChipText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: palette.teal[700],
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: palette.slate[200],
    backgroundColor: palette.slate[50],
  },
  editBtnText: {
    fontSize: typography.fontSizes.xs,
    color: palette.slate[600],
    fontWeight: typography.fontWeights.semibold,
  },
  // Stats
  statsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: palette.slate[100],
    marginTop: spacing.base,
    paddingTop: spacing.base,
    alignItems: 'center',
  },
  statBox: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, height: 32, backgroundColor: palette.slate[100] },
  statNum: {
    fontSize: typography.fontSizes.md,
    fontWeight: typography.fontWeights.extrabold,
    color: palette.slate[900],
  },
  statLabel: {
    fontSize: typography.fontSizes['2xs'],
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[500],
    marginTop: 2,
  },
  // Tabs
  subTabRow: {
    flexDirection: 'row',
    backgroundColor: palette.slate[200],
    borderRadius: radii.md,
    padding: 3,
  },
  subTabButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: radii.sm,
    alignItems: 'center',
  },
  subTabButtonActive: { backgroundColor: palette.common.white },
  subTabText: {
    fontSize: 13,
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[500],
  },
  subTabTextActive: { color: palette.slate[900] },
  // Photo grid
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  gridTouch: {
    width: '48%',
    height: 130,
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  gridImage: { width: '100%', height: '100%' },
  gridOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  gridLikes: {
    color: palette.common.white,
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
  },
  // Empty state
  emptyCard: {
    backgroundColor: palette.common.white,
    alignItems: 'center',
    paddingVertical: spacing['2xl'],
  },
  emptyIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: palette.slate[100],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  emptyTitle: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[700],
    marginBottom: spacing.xs,
  },
  emptyDesc: {
    fontSize: typography.fontSizes.xs,
    color: palette.slate[500],
    textAlign: 'center',
    lineHeight: typography.lineHeights.sm,
  },
  // Sign out
  signOutBtn: {
    minHeight: 46,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: palette.coral[200],
    backgroundColor: palette.coral[50],
    marginTop: spacing.xs,
  },
  signOutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  signOutText: {
    color: palette.coral[800],
    fontWeight: typography.fontWeights.bold,
    fontSize: typography.fontSizes.base,
  },
  // Modal
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  initials: { backgroundColor: palette.teal[100], alignItems: 'center', justifyContent: 'center' },
  photoPicker: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10 },
  preview: { width: '100%', height: 240, borderRadius: 14 },
  modalSheet: {
    flexGrow: 0,
    maxHeight: '90%',
    backgroundColor: palette.common.white,
    borderTopLeftRadius: radii['2xl'],
    borderTopRightRadius: radii['2xl'],
    padding: spacing.xl,
    paddingBottom: 40,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.slate[300],
    alignSelf: 'center',
    marginBottom: spacing.base,
  },
  modalTitle: {
    fontSize: typography.fontSizes.lg,
    fontWeight: typography.fontWeights.extrabold,
    color: palette.slate[900],
    marginBottom: spacing.base,
  },
  inputLabel: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.semibold,
    color: palette.slate[600],
    marginBottom: 4,
    marginTop: spacing.sm,
  },
  textInput: {
    borderWidth: 1,
    borderColor: palette.slate[200],
    borderRadius: radii.md,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    fontSize: typography.fontSizes.sm,
    color: palette.slate[900],
    backgroundColor: palette.slate[50],
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  errorText: {
    color: palette.coral[800],
    fontSize: typography.fontSizes.xs,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: palette.slate[200],
    alignItems: 'center',
  },
  cancelBtnText: {
    color: palette.slate[600],
    fontWeight: typography.fontWeights.semibold,
    fontSize: typography.fontSizes.sm,
  },
  saveBtn: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: radii.md,
    backgroundColor: palette.teal[700],
    alignItems: 'center',
  },
  saveBtnText: {
    color: palette.common.white,
    fontWeight: typography.fontWeights.bold,
    fontSize: typography.fontSizes.sm,
  },
});
