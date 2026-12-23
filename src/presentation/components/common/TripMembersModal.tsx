import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { palette, radii, spacing, typography } from '@/core/theme';
import { useAuthStore } from '@/presentation/stores/authStore';
import { useTripStore } from '@/presentation/stores/tripStore';
import { AvatarCircle } from './AvatarCircle';

interface TripMembersModalProps {
  visible: boolean;
  onClose: () => void;
}

export const TripMembersModal: React.FC<TripMembersModalProps> = ({ visible, onClose }) => {
  const { activeTrip, memberLabels, addMember, removeMember, isLoading } = useTripStore();
  const currentUid = useAuthStore((state) => state.user?.uid);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!activeTrip) return null;

  const members = activeTrip.joinedMemberUids;

  const handleAdd = async () => {
    const trimmed = input.trim();
    if (!trimmed || submitting || isLoading) return;
    setError(null);
    setSubmitting(true);
    try {
      await addMember(trimmed);
      setInput('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thêm được thành viên.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = (memberId: string, label: string) => {
    Alert.alert(
      'Xóa thành viên?',
      `Xóa "${label}" khỏi chuyến đi? Các khoản chi trước đó vẫn giữ nguyên lịch sử chia tiền.`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            setError(null);
            try {
              await removeMember(memberId);
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Không xóa được thành viên.');
            }
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}
      >
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <Text style={styles.title}>Thành viên chuyến đi ({members.length})</Text>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <Text style={styles.closeText}>Đóng</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.hint}>
            Nhập email tài khoản TravelSofaka để chia sẻ chuyến chung, hoặc nhập tên bạn đồng hành để chia tiền ngay trên máy.
          </Text>

          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={input}
              editable={!submitting && !isLoading}
              onChangeText={(text) => {
                setInput(text);
                setError(null);
              }}
              placeholder="Email bạn học hoặc tên (vd: Minh Anh)"
              placeholderTextColor={palette.slate[500]}
              autoCapitalize="none"
              onSubmitEditing={() => void handleAdd()}
            />
            <TouchableOpacity
              style={[styles.addBtn, (!input.trim() || submitting || isLoading) && styles.addBtnDisabled]}
              disabled={!input.trim() || submitting || isLoading}
              onPress={() => void handleAdd()}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={palette.common.white} />
              ) : (
                <Text style={styles.addBtnText}>+ Thêm</Text>
              )}
            </TouchableOpacity>
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {members.map((memberId) => {
              const isMe = memberId === currentUid;
              const isCreator = memberId === activeTrip.creatorUid;
              const displayName = memberLabels[memberId] || (isMe ? 'Bạn' : memberId);
              const label = isMe ? `${displayName} (Bạn)` : displayName;

              return (
                <View key={memberId} style={styles.memberRow}>
                  <AvatarCircle name={displayName} size={34} />
                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName}>{label}</Text>
                    <Text style={styles.memberRole}>
                      {isCreator
                        ? 'Chủ chuyến'
                        : memberId.startsWith('guest_')
                        ? 'Bạn đồng hành'
                        : 'Thành viên tài khoản'}
                    </Text>
                  </View>
                  {!isCreator && (
                    <TouchableOpacity
                      disabled={isLoading || submitting}
                      onPress={() => handleRemove(memberId, displayName)}
                      style={styles.removeBtn}
                    >
                      <Text style={styles.removeText}>Xóa</Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheet: {
    backgroundColor: palette.common.white,
    borderTopLeftRadius: radii['2xl'],
    borderTopRightRadius: radii['2xl'],
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.base,
    paddingBottom: Platform.OS === 'ios' ? 32 : spacing.xl,
    maxHeight: '80%',
    gap: spacing.sm,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.slate[300],
    alignSelf: 'center',
    marginBottom: spacing.xs,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: typography.fontSizes.md,
    fontWeight: typography.fontWeights.extrabold,
    color: palette.slate[900],
  },
  closeText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[500],
  },
  hint: {
    fontSize: typography.fontSizes.xs,
    color: palette.slate[600],
    lineHeight: 18,
  },
  inputRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  input: {
    flex: 1,
    backgroundColor: palette.slate[50],
    borderWidth: 1,
    borderColor: palette.slate[200],
    borderRadius: radii.md,
    paddingHorizontal: spacing.base,
    paddingVertical: 10,
    fontSize: typography.fontSizes.xs,
    color: palette.slate[900],
  },
  addBtn: {
    backgroundColor: palette.teal[700],
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minWidth: 74,
    alignItems: 'center',
  },
  addBtnDisabled: {
    backgroundColor: palette.slate[300],
  },
  addBtnText: {
    color: palette.common.white,
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
  },
  errorText: {
    color: palette.coral[800],
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.semibold,
  },
  list: {
    marginTop: spacing.xs,
  },
  listContent: {
    gap: spacing.sm,
    paddingBottom: spacing.base,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radii.md,
    backgroundColor: palette.slate[50],
    borderWidth: 1,
    borderColor: palette.slate[100],
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[900],
  },
  memberRole: {
    fontSize: typography.fontSizes['2xs'],
    color: palette.slate[500],
  },
  removeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  removeText: {
    color: '#B91C1C',
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
  },
});
