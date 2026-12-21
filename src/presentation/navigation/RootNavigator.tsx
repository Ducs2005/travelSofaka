import { ScreenContainer } from '@/presentation/components/common';
import React from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { palette, spacing } from '@/core/theme';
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
      <View style={styles.screenArea}>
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
      </View>

      {/* Persistent Bottom Bar on main screens */}
      {isTabBarVisible && <BottomTabBar />}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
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
