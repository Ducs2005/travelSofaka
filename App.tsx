import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationProvider } from '@/presentation/navigation/NavigationContext';
import { RootNavigator } from '@/presentation/navigation/RootNavigator';
import { startSyncEngine } from '@/data/datasources/sync';
import { watchCatalog } from '@/data/datasources/remote/firestore/catalog';

export default function App() {
  useEffect(watchCatalog, []);
  // OFF-03: khởi động Sync Engine để tự đồng bộ sync_queue khi thiết bị có mạng trở lại
  useEffect(() => startSyncEngine(), []);

  return (
    <SafeAreaProvider>
      <NavigationProvider>
        <RootNavigator />
      </NavigationProvider>
    </SafeAreaProvider>
  );
}
