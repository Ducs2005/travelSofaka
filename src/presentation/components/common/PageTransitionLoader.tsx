import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { palette, typography } from '@/core/theme';
import { AppLogo } from './AppLogo';

export interface PageTransitionLoaderProps {
  visible: boolean;
  /** Chiều cao phần top bar phía trên cần chừa lại để không bị làm mờ */
  topOffset?: number;
  isDark?: boolean;
  label?: string;
}

/**
 * Hiệu ứng loading khi chuyển trang:
 * - Làm mờ vùng nội dung trang (chừa top bar và bottom nav bar)
 * - Hiển thị logo TravelSofaka với chuyển động nổi & nhịp thở mượt
 * - Hiển thị chữ "ĐANG TẢI" kèm hiệu ứng 3 dấu chấm lượn sóng liên tiếp
 */
export const PageTransitionLoader: React.FC<PageTransitionLoaderProps> = ({
  visible,
  topOffset = 0,
  isDark = false,
  label = 'ĐANG TẢI',
}) => {
  const overlayOpacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const logoFloat = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(1)).current;
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;
  const [rendered, setRendered] = React.useState(visible);

  useEffect(() => {
    if (visible) {
      setRendered(true);
      Animated.timing(overlayOpacity, {
        toValue: 1,
        duration: 140,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 220,
        easing: Easing.in(Easing.ease),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setRendered(false);
      });
    }
  }, [visible, overlayOpacity]);

  useEffect(() => {
    if (!rendered) return;

    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(logoFloat, {
            toValue: -6,
            duration: 600,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(logoScale, {
            toValue: 1.06,
            duration: 600,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(logoFloat, {
            toValue: 0,
            duration: 600,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(logoScale, {
            toValue: 0.97,
            duration: 600,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ])
    );

    const makeDotAnim = (dot: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(dot, {
            toValue: 1,
            duration: 280,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(dot, {
            toValue: 0,
            duration: 280,
            easing: Easing.in(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay(360 - delay),
        ])
      );

    const d1 = makeDotAnim(dot1, 0);
    const d2 = makeDotAnim(dot2, 160);
    const d3 = makeDotAnim(dot3, 320);

    floatLoop.start();
    d1.start();
    d2.start();
    d3.start();

    return () => {
      floatLoop.stop();
      d1.stop();
      d2.stop();
      d3.stop();
    };
  }, [rendered, logoFloat, logoScale, dot1, dot2, dot3]);

  if (!rendered) return null;

  const textColor = isDark ? palette.teal[300] : palette.teal[700];

  const renderDot = (anim: Animated.Value, key: string) => (
    <Animated.Text
      key={key}
      style={[
        styles.dotText,
        {
          color: textColor,
          opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.28, 1] }),
          transform: [
            {
              translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }),
            },
          ],
        },
      ]}
    >
      .
    </Animated.Text>
  );

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[
        styles.overlay,
        {
          top: topOffset,
          opacity: overlayOpacity,
          backgroundColor: isDark
            ? 'rgba(9, 13, 22, 0.84)'
            : 'rgba(248, 250, 252, 0.86)',
        },
      ]}
    >
      <View style={styles.centerBox}>
        <Animated.View
          style={{
            transform: [{ translateY: logoFloat }, { scale: logoScale }],
          }}
        >
          <AppLogo size={68} />
        </Animated.View>

        <View style={styles.labelRow}>
          <Text style={[styles.loadingLabel, { color: textColor }]}>{label}</Text>
          <View style={styles.dotsRow}>
            {renderDot(dot1, 'd1')}
            {renderDot(dot2, 'd2')}
            {renderDot(dot3, 'd3')}
          </View>
        </View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  loadingLabel: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.extrabold,
    letterSpacing: 1.8,
  },
  dotsRow: {
    flexDirection: 'row',
    marginLeft: 2,
  },
  dotText: {
    fontSize: typography.fontSizes.md,
    fontWeight: typography.fontWeights.extrabold,
    lineHeight: 18,
    marginHorizontal: 1,
  },
});
