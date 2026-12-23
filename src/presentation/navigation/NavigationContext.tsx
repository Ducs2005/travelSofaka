import React, { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { BackHandler, Platform } from 'react-native';
import { useAuthStore } from '@/presentation/stores/authStore';
import { ScreenName, TabName, RouteState, NavigationContextType } from './types';

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

function tabForScreen(screen: ScreenName): TabName | null {
  if (screen === 'HOME') return 'home';
  if (screen === 'EXPLORE') return 'explore';
  if (screen === 'TRIP_DETAILS' || screen === 'TRIP_PLANNER') return 'trips';
  if (screen === 'PROFILE') return 'profile';
  return null;
}

function screenForTab(tab: TabName): ScreenName {
  switch (tab) {
    case 'home':
      return 'HOME';
    case 'explore':
      return 'EXPLORE';
    case 'trips':
      return 'TRIP_DETAILS';
    case 'profile':
      return 'PROFILE';
  }
}

export const NavigationProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const [history, setHistory] = useState<RouteState[]>([{ name: isAuthenticated ? 'HOME' : 'LOGIN' }]);
  const [activeTab, setActiveTab] = useState<TabName>('home');

  const currentRoute = history[history.length - 1];

  // Đồng bộ màn gốc khi phiên đăng nhập thay đổi (khôi phục phiên hoặc đăng xuất)
  useEffect(() => {
    if (isAuthenticated) {
      setHistory((prev) => (prev.length === 1 && prev[0].name === 'LOGIN' ? [{ name: 'HOME' }] : prev));
    } else {
      setActiveTab('home');
      setHistory([{ name: 'LOGIN' }]);
    }
  }, [isAuthenticated]);

  const navigate = useCallback((screen: ScreenName, params: Record<string, any> = {}) => {
    if (screen === 'LOGIN') {
      if (useAuthStore.getState().isAuthenticated) return;
      setActiveTab('home');
      setHistory([{ name: 'LOGIN' }]);
      return;
    }

    const mappedTab = tabForScreen(screen);
    if (mappedTab) setActiveTab(mappedTab);

    setHistory((prev) => {
      // Nếu đang ở LOGIN và chuyển sang màn chính sau đăng nhập -> thay thế gốc, không giữ LOGIN trong stack
      if (prev.length === 1 && prev[0].name === 'LOGIN') {
        return [{ name: screen, params }];
      }
      return [...prev, { name: screen, params }];
    });
  }, []);

  const goBack = useCallback(() => {
    setHistory((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.slice(0, prev.length - 1);
      const last = next[next.length - 1];
      if (last.name === 'LOGIN' && useAuthStore.getState().isAuthenticated) {
        setActiveTab('home');
        return [{ name: 'HOME' }];
      }
      const mappedTab = tabForScreen(last.name);
      if (mappedTab) setActiveTab(mappedTab);
      return next;
    });
  }, []);

  const switchTab = useCallback((tab: TabName) => {
    setActiveTab(tab);
    setHistory([{ name: screenForTab(tab) }]);
  }, []);

  // Xử lý nút Back vật lý / cử chỉ trên Android
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (history.length > 1) {
        goBack();
        return true;
      }
      if (useAuthStore.getState().isAuthenticated && activeTab !== 'home') {
        switchTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [history.length, activeTab, goBack, switchTab]);

  return (
    <NavigationContext.Provider
      value={{
        currentScreen: currentRoute.name,
        params: currentRoute.params || {},
        activeTab,
        canGoBack: history.length > 1,
        navigate,
        goBack,
        switchTab,
      }}
    >
      {children}
    </NavigationContext.Provider>
  );
};

export const useAppNavigation = (): NavigationContextType => {
  const context = useContext(NavigationContext);
  if (!context) {
    throw new Error('Cần đặt useAppNavigation bên trong NavigationProvider');
  }
  return context;
};
