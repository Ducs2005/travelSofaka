import { FormHeader } from '@/presentation/components/common/FormHeader';
import { DestinationAutocomplete } from '@/presentation/components/common/DestinationAutocomplete';
import { displayError } from '@/core/utils/display';
import { Button } from '@/presentation/components/common/Button';
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { palette, typography, radii, spacing, shadows } from '@/core/theme';
import { ImageIcon, CameraIcon } from '@/presentation/components/common/MonochromeIcons';
import { useSocialStore } from '@/presentation/stores/socialStore';
import { useAppNavigation } from '@/presentation/navigation/NavigationContext';


/**
 * SOC-02: Screen 09 — Viết bài.
 * Chọn ảnh từ thiết bị, gắn thẻ địa điểm, nhập nội dung rồi xuất bản lên cộng đồng.
 */
export const CreatePostScreen: React.FC = () => {
  const { goBack, navigate } = useAppNavigation();
  const { publishPost, isPublishing } = useSocialStore();

  const [destinationTag, setDestinationTag] = useState('');
  const [caption, setCaption] = useState('');
  const [localImageUri, setLocalImageUri] = useState<string | null>(null);

  const pickFromLibrary = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Cần quyền truy cập', 'TravelSofaka cần quyền truy cập thư viện ảnh để chọn ảnh cho bài viết.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: true,
    });
    if (!result.canceled) {
      setLocalImageUri(result.assets[0].uri);
    }
  };

  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Cần quyền dùng máy ảnh', 'TravelSofaka cần quyền dùng máy ảnh để chụp ảnh cho bài viết.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (!result.canceled) {
      setLocalImageUri(result.assets[0].uri);
    }
  };

  const handlePublish = async () => {
    if (!localImageUri) {
      Alert.alert('Thiếu ảnh', 'Vui lòng chọn ảnh cho bài viết du lịch.');
      return;
    }
    if (!destinationTag.trim()) {
      Alert.alert('Thiếu địa điểm', 'Nhập địa điểm bạn muốn chia sẻ.');
      return;
    }
    if (!caption.trim()) {
      Alert.alert('Thiếu nội dung', 'Vui lòng nhập nội dung cho bài viết.');
      return;
    }

    try {
      const published = await publishPost({
        caption,
        destinationTag: destinationTag.trim(),
        localImageUri,
      });

      if (published.isSynced === false) {
        Alert.alert(
          'Đã lưu bài viết',
          'Bài viết sẽ tự động được gửi khi có kết nối mạng.'
        );
      } else {
        Alert.alert('Thành công', 'Bài viết đã được đăng lên bảng tin du lịch!');
      }
      navigate('HOME');
    } catch (error) {
      Alert.alert(
        'Không đăng được bài viết',
        displayError(error, 'Vui lòng thử lại sau.')
      );
    }
  };

  return (
    <View style={styles.screen}>
      <FormHeader onBack={goBack} title="Viết bài" />

      {/* ẢNH BÀI VIẾT */}
      {localImageUri ? (
        <View style={styles.imageWrapper}>
          <Image source={{ uri: localImageUri }} style={styles.postImagePreview} />
          <TouchableOpacity
            style={styles.changeImageBtn}
            onPress={pickFromLibrary}
            activeOpacity={0.85}
          >
            <Text style={styles.changeImageText}>Đổi ảnh</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.imagePlaceholder}>
          <Text style={styles.placeholderTitle}>Chọn ảnh cho bài viết</Text>
          <Text style={styles.placeholderText}>
            Ảnh sẽ được nén tự động trước khi tải.
          </Text>
          <View style={styles.pickerRow}>
            <TouchableOpacity style={styles.pickerBtn} onPress={pickFromLibrary} activeOpacity={0.85}>
              <ImageIcon size={16} color={palette.teal[700]} />
              <Text style={styles.pickerBtnText}>Thư viện</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.pickerBtn, styles.pickerBtnPrimary]}
              onPress={takePhoto}
              activeOpacity={0.85}
            >
              <CameraIcon size={16} color={palette.common.white} />
              <Text style={[styles.pickerBtnText, styles.pickerBtnTextPrimary]}>Chụp ảnh</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* FORM */}
      <View style={styles.formCard}>
        <DestinationAutocomplete
          label="Địa điểm"
          placeholder="Tìm kiếm địa điểm trên bản đồ…"
          multiple={false}
          value={destinationTag}
          onChangeText={setDestinationTag}
          containerStyle={{ marginBottom: 0 }}
        />

        <View>
          <Text style={styles.label}>Nội dung</Text>
          <TextInput
            style={styles.captionInput}
            value={caption}
            onChangeText={setCaption}
            placeholder="Kể lại chuyến đi của bạn cùng hội bạn thân…"
            placeholderTextColor={palette.slate[500]}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
        </View>
      </View>

      <Button title="Đăng bài" onPress={handlePublish} isLoading={isPublishing} />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    gap: spacing.base,
  },
  imageWrapper: {
    position: 'relative',
  },
  postImagePreview: {
    width: '100%',
    height: 200,
    borderRadius: radii.lg,
    backgroundColor: palette.slate[100],
  },
  changeImageBtn: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.md,
  },
  changeImageText: {
    fontSize: typography.fontSizes['2xs'],
    fontWeight: typography.fontWeights.bold,
    color: palette.common.white,
  },
  imagePlaceholder: {
    height: 200,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: palette.slate[200],
    borderStyle: 'dashed',
    backgroundColor: palette.slate[50],
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: spacing.base,
  },
  placeholderTitle: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[700],
  },
  placeholderText: {
    fontSize: typography.fontSizes['2xs'],
    color: palette.slate[500],
    textAlign: 'center',
  },
  pickerRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: palette.teal[50],
    borderWidth: 1,
    borderColor: palette.teal[200],
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.md,
  },
  pickerBtnPrimary: {
    backgroundColor: palette.teal[700],
    borderColor: palette.teal[700],
  },
  pickerBtnText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: palette.teal[700],
  },
  pickerBtnTextPrimary: {
    color: palette.common.white,
  },
  formCard: {
    backgroundColor: palette.common.white,
    borderWidth: 1,
    borderColor: palette.slate[100],
    borderRadius: radii.lg,
    padding: spacing.base,
    gap: spacing.base,
    ...shadows.sm,
  },
  label: {
    fontSize: typography.fontSizes['2xs'],
    fontWeight: typography.fontWeights.bold,
    color: palette.slate[500],
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  tagInput: {
    backgroundColor: palette.slate[50],
    borderWidth: 1,
    borderColor: palette.slate[200],
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.bold,
    color: palette.teal[700],
  },
  captionInput: {
    minHeight: 90,
    backgroundColor: palette.slate[50],
    borderWidth: 1,
    borderColor: palette.slate[200],
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: typography.fontSizes.xs,
    color: palette.slate[700],
    lineHeight: 18,
  },
});
