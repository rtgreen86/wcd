import StateProvider from "../components/state-provider";

import LockScreen from "../components/screens/LockScreen";
import CalendarScreen from "../components/screens/SettingsScreen";
import SettingsScreen from "../components/screens/SettingsScreen";

import RequireAuth from "../components/RequireAuth";
import AuthProvider from "../components/AuthProvider";

import {
  Routes,
  Route,
  Navigate,
  MemoryRouter
} from "react-router-dom";

import MainScreen from "../screens/MainScreen";
import { DocumentProvider } from "../entities/document";
import InitProvider from "./providers/InitProvider";

export default function App() {
  return (
    <DocumentProvider>
      <InitProvider>
        <AuthProvider>
          <StateProvider>
            <MemoryRouter>
              <Routes>
                <Route path="*" element={<MainScreen />} />
              </Routes>
            </MemoryRouter>
          </StateProvider>
        </AuthProvider>
      </InitProvider>
    </DocumentProvider>
  );
}

