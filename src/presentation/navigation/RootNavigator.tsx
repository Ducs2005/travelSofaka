import {
  ScreenContainer,
  PageTransitionLoader,
} from '@/presentation/components/common';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { palette, spacing } from '@/core/theme';
import { useAuthStore } from '@/presentation/stores/authStore';
import { useAppNavigation } from './NavigationContext';
import { BottomTabBar } from './BottomTabBar';
import {
  HomeFeedScreen,
  TripDetailsExpenseScreen,
  ReceiptScannerScreen,
  OCRExpenseReviewScreen,
  LoginScreen,
  ExploreScreen,
  DestinationDetailsScreen,
  TripPlannerScreen,
  CreatePostScreen,
  ProfileScreen,
} from '@/presentation/screens';

const TRANSITION_LOADER_MS = 340;

export const RootNavigator: React.FC = () => {
  const { currentScreen, navigate, goBack } = useAppNavigation();
  const isAuthReady = useAuthStore((state) => state.isAuthReady);
  const initAuthSession = useAuthStore((state) => state.initAuthSession);

  const [isTransitioning, setIsTransitioning] = useState(false);
  const prevScreenRef = useRef<string | null>(null);
  const contentOpacity = useRef(new Animated.Value(1)).current;
  const contentTranslateY = useRef(new Animated.Value(0)).current;

  useEffect(() => initAuthSession(), [initAuthSession]);

  // Hiệu ứng chuyển trang mượt (fade + trượt nhẹ) kèm overlay logo ĐANG TẢI...
  useEffect(() => {
    if (!isAuthReady) return;
    if (prevScreenRef.current === null) {
      prevScreenRef.current = currentScreen;
      return;
    }
    if (prevScreenRef.current === currentScreen) return;
    prevScreenRef.current = currentScreen;

    setIsTransitioning(true);
    contentOpacity.setValue(0.35);
    contentTranslateY.setValue(10);

    Animated.parallel([
      Animated.timing(contentOpacity, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(contentTranslateY, {
        toValue: 0,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      setIsTransitioning(false);
    }, TRANSITION_LOADER_MS);

    return () => clearTimeout(timer);
  }, [currentScreen, isAuthReady, contentOpacity, contentTranslateY]);

  if (!isAuthReady) {
    return (
      <ScreenContainer backgroundColor={palette.slate[50]}>
        <View style={styles.splashContainer}>
          <PageTransitionLoader visible topOffset={0} label="ĐANG TẢI" />
        </View>
      </ScreenContainer>
    );
  }

  // Determine whether to display the bottom tab bar
  const isTabBarVisible =
    currentScreen === 'HOME' ||
    currentScreen === 'TRIP_DETAILS' ||
    currentScreen === 'EXPLORE' ||
    currentScreen === 'PROFILE';

  const renderScreen = () => {
    switch (currentScreen) {
      case 'LOGIN':
        return <LoginScreen />;
      case 'HOME':
        return <HomeFeedScreen onViewActiveTrip={() => navigate('TRIP_DETAILS')} />;
      case 'EXPLORE':
        return <ExploreScreen />;
      case 'DESTINATION_DETAILS':
        return <DestinationDetailsScreen />;
      case 'TRIP_PLANNER':
        return <TripPlannerScreen />;
      case 'TRIP_DETAILS':
        return (
          <TripDetailsExpenseScreen
            onEditPlan={() => navigate('TRIP_PLANNER')}
            onScanReceipt={() => navigate('RECEIPT_SCANNER')}
          />
        );
      case 'RECEIPT_SCANNER':
        return (
          <ReceiptScannerScreen
            onClose={goBack}
            onScanComplete={() => navigate('OCR_REVIEW')}
          />
        );
      case 'OCR_REVIEW':
        return (
          <OCRExpenseReviewScreen
            onRetake={() => navigate('RECEIPT_SCANNER')}
            onSaveSuccess={() => navigate('TRIP_DETAILS')}
          />
        );
      case 'CREATE_POST':
        return <CreatePostScreen />;
      case 'PROFILE':
        return <ProfileScreen />;
      default:
        return <HomeFeedScreen onViewActiveTrip={() => navigate('TRIP_DETAILS')} />;
    }
  };

  // Screens with full-screen custom layout (like Receipt Scanner) don't need outer scroll padding
  const isFullScreenCustom = currentScreen === 'RECEIPT_SCANNER';
  const hasOwnScroll =
    currentScreen === 'DESTINATION_DETAILS' ||
    currentScreen === 'HOME' ||
    currentScreen === 'TRIP_DETAILS' ||
    currentScreen === 'OCR_REVIEW';

  // Chừa lại phần top bar phía trên để hiệu ứng làm mờ chỉ che nội dung trang (trừ top bar & bottom nav bar)
  const loaderTopOffset =
    currentScreen === 'HOME' ||
    currentScreen === 'RECEIPT_SCANNER' ||
    currentScreen === 'OCR_REVIEW' ||
    currentScreen === 'TRIP_PLANNER' ||
    currentScreen === 'CREATE_POST' ||
    currentScreen === 'DESTINATION_DETAILS'
      ? 60
      : 0;

  return (
    <ScreenContainer
      isDark={isFullScreenCustom}
      backgroundColor={isFullScreenCustom ? palette.slate[950] : palette.slate[50]}
    >
      <KeyboardAvoidingView
        style={styles.screenArea}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Animated.View
          style={[
            styles.animatedPage,
            {
              opacity: contentOpacity,
              transform: [{ translateY: contentTranslateY }],
            },
          ]}
        >
          {isFullScreenCustom ? (
            <View style={styles.fullScreenArea}>{renderScreen()}</View>
          ) : hasOwnScroll ? (
            <View style={styles.embeddedScreenArea}>{renderScreen()}</View>
          ) : (
            <ScrollView
              key={currentScreen}
              keyboardShouldPersistTaps="handled"
              style={styles.scrollView}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              {renderScreen()}
            </ScrollView>
          )}
        </Animated.View>

        {/* Loading overlay chỉ làm mờ nội dung trang, chừa top bar và bottom nav bar */}
        <PageTransitionLoader
          visible={isTransitioning}
          topOffset={loaderTopOffset}
          isDark={isFullScreenCustom}
          label="ĐANG TẢI"
        />
      </KeyboardAvoidingView>

      {/* Persistent Bottom Bar on main screens — không bị làm mờ khi chuyển trang */}
      {isTabBarVisible && <BottomTabBar />}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  splashContainer: {
    flex: 1,
    position: 'relative',
  },
  screenArea: {
    flex: 1,
    position: 'relative',
  },
  animatedPage: {
    flex: 1,
  },
  fullScreenArea: {
    flex: 1,
    backgroundColor: palette.slate[950],
  },
  embeddedScreenArea: {
    flex: 1,
    backgroundColor: palette.slate[50],
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.base,
  },
});
