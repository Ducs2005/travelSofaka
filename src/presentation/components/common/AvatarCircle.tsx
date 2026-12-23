import React, { useState } from 'react';
import { Image, StyleSheet, Text, View, type ImageStyle } from 'react-native';
import { palette } from '@/core/theme';

interface AvatarCircleProps {
  uri?: string;
  name?: string;
  size?: number;
  style?: ImageStyle;
}

/** Hiển thị ảnh đại diện nếu có URL hợp lệ; ngược lại hiện chữ cái đầu tránh cảnh báo uri rỗng. */
export const AvatarCircle: React.FC<AvatarCircleProps> = ({
  uri,
  name,
  size = 38,
  style,
}) => {
  const [failed, setFailed] = useState(false);
  const cleanUri = uri?.trim();
  const initial = (name?.trim().charAt(0) || 'U').toUpperCase();
  const boxStyle = { width: size, height: size, borderRadius: size / 2 };

  if (cleanUri && !failed) {
    return (
      <Image
        source={{ uri: cleanUri }}
        style={[styles.image, boxStyle, style]}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <View style={[styles.fallback, boxStyle, style]}>
      <Text style={[styles.initial, { fontSize: Math.max(12, Math.round(size * 0.42)) }]}>
        {initial}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  image: {
    backgroundColor: palette.slate[100],
  },
  fallback: {
    backgroundColor: palette.teal[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    fontWeight: '800',
    color: palette.teal[800],
  },
});
