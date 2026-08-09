import { GestureHandlerRootView } from 'react-native-gesture-handler';
import AppRoot from './src/app/AppRoot';
import { ErrorBoundary } from './src/shared/components/ErrorBoundary';

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ErrorBoundary>
        <AppRoot />
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}
