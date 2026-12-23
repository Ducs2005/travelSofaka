import { ScreenContainer } from '@/presentation/components/common';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { palette, spacing, typography } from '@/core/theme';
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

export const RootNavigator: React.FC = () => {
  const { currentScreen, navigate, goBack } = useAppNavigation();
  const isAuthReady = useAuthStore((state) => state.isAuthReady);
  const initAuthSession = useAuthStore((state) => state.initAuthSession);

  useEffect(() => initAuthSession(), [initAuthSession]);

  if (!isAuthReady) {
    return (
      <ScreenContainer backgroundColor={palette.slate[50]}>
        <View style={styles.splashContainer}>
          <View style={styles.splashBadge}>
            <Text style={styles.splashBadgeText}>T</Text>
          </View>
          <Text style={styles.splashTitle}>TravelSofaka</Text>
          <ActivityIndicator size="small" color={palette.teal[700]} style={{ marginTop: 12 }} />
          <Text style={styles.splashSubtitle}>Đang khôi phục phiên đăng nhập…</Text>
        </View>
      </ScreenContainer>
    );
  }

  // Determine whether to display the bottom tab bar
  const isTabBarVisible =
    currentScreen === 'HOME' || currentScreen === 'TRIP_DETAILS' ||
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
        return <TripDetailsExpenseScreen onEditPlan={() => navigate('TRIP_PLANNER')} onScanReceipt={() => navigate('RECEIPT_SCANNER')} />;
      case 'RECEIPT_SCANNER':
        return <ReceiptScannerScreen onClose={goBack} onScanComplete={() => navigate('OCR_REVIEW')} />;
      case 'OCR_REVIEW':
        return <OCRExpenseReviewScreen onRetake={() => navigate('RECEIPT_SCANNER')} onSaveSuccess={() => navigate('TRIP_DETAILS')} />;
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
  const hasOwnScroll = currentScreen === 'HOME' || currentScreen === 'TRIP_DETAILS' || currentScreen === 'OCR_REVIEW';

  return (
    <ScreenContainer isDark={isFullScreenCustom} backgroundColor={isFullScreenCustom ? palette.slate[950] : palette.slate[50]}>
      <KeyboardAvoidingView
        style={styles.screenArea}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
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
      </KeyboardAvoidingView>

      {/* Persistent Bottom Bar on main screens */}
      {isTabBarVisible && <BottomTabBar />}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  splashContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  splashBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: palette.teal[700],
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashBadgeText: {
    color: palette.common.white,
    fontSize: 26,
    fontWeight: '800',
  },
  splashTitle: {
    fontSize: typography.fontSizes.xl,
    fontWeight: typography.fontWeights.extrabold,
    color: palette.slate[900],
  },
  splashSubtitle: {
    fontSize: typography.fontSizes.xs,
    color: palette.slate[500],
  },
  screenArea: {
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
