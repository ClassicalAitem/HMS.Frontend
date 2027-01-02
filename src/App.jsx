import React, { useEffect } from 'react';
import { BrowserRouter as Router } from 'react-router-dom';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { Toaster } from 'react-hot-toast';
import { ThemeProvider } from './contexts/ThemeContext';
import { NotificationProvider } from './contexts/NotificationContext';
import { store, persistor } from './store';
import AppRoutes from './routes/AppRoutes';
import AutoLogoutHandler from './components/common/AutoLogoutHandler';
import GlobalShortcutManager from './components/common/GlobalShortcutManager';
import CriticalAlertManager from './components/critical/CriticalAlertManager';
import EmergencyCallManager from './components/emergency/EmergencyCallManager';
import DrugWarningDialog from './components/common/DrugWarningDialog';
import RememberPage from './components/common/RememberPage';
import NotePages from './components/common/NotePages';
import UpdateWatcher from './components/common/UpdateWatcher';
import ShiftGuard from './components/common/ShiftGuard';
import FestiveLights from './components/festive/FestiveLights';
import NewYearGreeting from './components/festive/NewYearGreeting';
import GoodbyeScreen from './components/auth/GoodbyeScreen';
import ErrorBoundary from './components/common/ErrorBoundary';
import { NurseMedicationAlertManager } from './components/nurse';
import { ProfileCompletionModal } from './components/modals';
import SupportFloatingButton from './components/ticket/SupportFloatingButton';
import { initDiagnosticsCollector } from './utils/diagnostics';

function App() {
  useEffect(() => {
    initDiagnosticsCollector();
  }, []);

  return (
    <Provider store={store}>
      <PersistGate loading={<div>Loading...</div>} persistor={persistor}>
        <ThemeProvider>
          <Router>
            <ShiftGuard>
            <NotificationProvider>
              <div className="App">
                <GlobalShortcutManager />
                <AutoLogoutHandler />
                <RememberPage />
                <NotePages />
                <UpdateWatcher />
                <NurseMedicationAlertManager />
                <CriticalAlertManager />
                <EmergencyCallManager />
                <DrugWarningDialog />
                <ProfileCompletionModal />
                <FestiveLights />
                <NewYearGreeting />
                <GoodbyeScreen />
                <ErrorBoundary>
                  <AppRoutes />
                </ErrorBoundary>
                <SupportFloatingButton />
                <Toaster
                  position="top-right"
                  gutter={8}
                  containerStyle={{ zIndex: 99999, top: 72 }} // below the header, so its buttons stay free
                  toastOptions={{
                    duration: 4000,
                    style: {
                      background: '#1f2937',
                      color: '#fff',
                      fontSize: '14px',
                      borderRadius: '10px',
                      boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.2)',
                    },
                    success: {
                      duration: 3000,
                      iconTheme: {
                        primary: '#10b981',
                        secondary: '#fff',
                      },
                    },
                    error: {
                      duration: 4000,
                      iconTheme: {
                        primary: '#ef4444',
                        secondary: '#fff',
                      },
                    },
                  }}
                />

              </div>
            </NotificationProvider>
            </ShiftGuard>
          </Router>
        </ThemeProvider>
      </PersistGate>
    </Provider>
  );
}

export default App;
