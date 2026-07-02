import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { SocketProvider } from './context/SocketContext';
import SignInPage from './pages/SignInPage';
import SignUpPage from './pages/SignUpPage';
import MainLayout from './components/layout/MainLayout';
import ChatsPage from './pages/ChatsPage';
import ChatWindow from './pages/ChatWindow';
import RequestsPage from './pages/RequestsPage';
import DiscoverPage from './pages/DiscoverPage';
import CommunityPage from './pages/CommunityPage';
import CommunityHub from './pages/CommunityHub';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import ListsPage from './pages/ListsPage';
import HiddenChatsPage from './pages/HiddenChatsPage';
import StatsPage from './pages/StatsPage';
import StatusPage from './pages/StatusPage';

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', minHeight:'100vh', background:'var(--bg-base)' }}>
      <div style={{ width:40, height:40, border:'3px solid var(--accent)', borderTopColor:'transparent', borderRadius:'50%', animation:'spin 0.8s linear infinite' }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
  return user ? children : <Navigate to="/signin" replace />;
};

const PublicRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to="/" replace /> : children;
};

export default function App() {
  return (
    <ThemeProvider>
    <AuthProvider>
      <SocketProvider>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Toaster
            position="top-right"
            toastOptions={{
              style: { background: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--bg-border)' },
            }}
          />
          <Routes>
            <Route path="/signin" element={<PublicRoute><SignInPage /></PublicRoute>} />
            <Route path="/signup" element={<PublicRoute><SignUpPage /></PublicRoute>} />
            <Route path="/" element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
              <Route index element={<Navigate to="/chats" replace />} />
              <Route path="chats" element={<ChatsPage />} />
              <Route path="chats/:chatId" element={<ChatWindow />} />
              <Route path="requests" element={<RequestsPage />} />
              <Route path="discover" element={<DiscoverPage />} />
              <Route path="community" element={<CommunityPage />} />
              <Route path="community/join/:inviteCode" element={<CommunityHub />} />
              <Route path="community/:communityId" element={<CommunityHub />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="lists" element={<ListsPage />} />
              <Route path="hidden" element={<HiddenChatsPage />} />
              <Route path="status" element={<StatusPage />} />
              <Route path="stats" element={<StatsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/chats" replace />} />
          </Routes>
        </BrowserRouter>
      </SocketProvider>
    </AuthProvider>
    </ThemeProvider>
  );
}
