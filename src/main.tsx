import { StrictMode, lazy, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Outlet, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './lib/AuthContext';
import { PreferencesProvider } from './lib/PreferencesContext';
import './index.css';

// Eager-loaded (small, always needed)
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';

// Lazy-loaded (split into separate chunks)
const Dashboard        = lazy(() => import('./pages/Dashboard'));
const Chats            = lazy(() => import('./pages/Chats'));
const Ads              = lazy(() => import('./pages/Ads'));
const Integrations     = lazy(() => import('./pages/Integrations'));
const Settings         = lazy(() => import('./pages/Settings'));
const AdminPanel       = lazy(() => import('./pages/AdminPanel'));
const Calendar         = lazy(() => import('./pages/Calendar'));
const Kanban           = lazy(() => import('./pages/Kanban'));
const Collections      = lazy(() => import('./pages/Collections'));
const DormantAutomation = lazy(() => import('./pages/DormantAutomation'));
const BookingReminders  = lazy(() => import('./pages/BookingReminders'));
const Broadcast         = lazy(() => import('./pages/Broadcast'));
const Templates         = lazy(() => import('./pages/Templates'));
const CustomFields      = lazy(() => import('./pages/CustomFields'));
const Analytics         = lazy(() => import('./pages/Analytics'));
const DripSequences     = lazy(() => import('./pages/DripSequences'));
const Catalog           = lazy(() => import('./pages/Catalog'));
const LeadCapture       = lazy(() => import('./pages/LeadCapture'));
const PipelineRules     = lazy(() => import('./pages/PipelineRules'));

const Loader = () => (
  <div className="min-h-screen flex items-center justify-center bg-slate-950">
    <div className="text-center">
      <div className="w-10 h-10 border-3 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin mx-auto mb-4" />
      <p className="text-slate-400 text-sm">Cargando Sellia...</p>
    </div>
  </div>
);

// Only for normal (non-superadmin) users
function TitleUpdater() {
  const { user } = useAuth();
  useEffect(() => {
    document.title = user?.company?.trim() || 'Sellia';
  }, [user?.company]);
  return null;
}

function ProtectedRoute() {
  const { user, loading } = useAuth();
  if (loading) return <Loader />;
  if (!user) return <Navigate to="/login" replace />;
  if (['superadmin', 'subadmin'].includes(user.role)) return <Navigate to="/admin" replace />;
  return <Layout><Outlet /></Layout>;
}

// Only for superadmin
function AdminRoute() {
  const { user, loading } = useAuth();
  if (loading) return <Loader />;
  if (!user) return <Navigate to="/login" replace />;
  if (!['superadmin', 'subadmin'].includes(user.role)) return <Navigate to="/" replace />;
  return <Outlet />;
}

function PublicRoute() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to={['superadmin', 'subadmin'].includes(user.role) ? '/admin' : '/'} replace />;
  return <Outlet />;
}

function ProtectedFullscreen() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (['superadmin', 'subadmin'].includes(user.role)) return <Navigate to="/admin" replace />;
  return <Outlet />;
}

// Helper para proteger rutas de módulos específicos
function ModuleRoute({ feature, children }: { feature: keyof ReturnType<typeof useAuth>['user']; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Loader />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'superadmin') return <>{children}</>;
  if (!user[feature as keyof typeof user]) return <Navigate to="/" replace />;
  return <>{children}</>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <TitleUpdater />
        <PreferencesProvider>
          <Suspense fallback={<Loader />}>
            <Routes>
              {/* Public routes */}
              <Route element={<PublicRoute />}>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
              </Route>

              {/* Superadmin routes */}
              <Route element={<AdminRoute />}>
                <Route path="/admin" element={<AdminPanel />} />
              </Route>

              {/* Protected user routes */}
              <Route element={<ProtectedRoute />}>
                <Route path="/" element={<ModuleRoute feature="has_dashboard"><Dashboard /></ModuleRoute>} />
                <Route path="/chats" element={<ModuleRoute feature="has_chats"><Chats /></ModuleRoute>} />
                <Route path="/calendar" element={<ModuleRoute feature="has_chats"><Calendar /></ModuleRoute>} />
                <Route path="/kanban" element={<ModuleRoute feature="has_chats"><Kanban /></ModuleRoute>} />
                <Route path="/collections" element={<ModuleRoute feature="has_chats"><Collections /></ModuleRoute>} />
                <Route path="/automatizaciones" element={<ModuleRoute feature="has_chats"><DormantAutomation /></ModuleRoute>} />
                <Route path="/recordatorios" element={<ModuleRoute feature="has_chats"><BookingReminders /></ModuleRoute>} />
                <Route path="/broadcast" element={<ModuleRoute feature="has_chats"><Broadcast /></ModuleRoute>} />
                <Route path="/templates" element={<ModuleRoute feature="has_chats"><Templates /></ModuleRoute>} />
                <Route path="/custom-fields" element={<ModuleRoute feature="has_settings"><CustomFields /></ModuleRoute>} />
                <Route path="/analytics" element={<ModuleRoute feature="has_dashboard"><Analytics /></ModuleRoute>} />
                <Route path="/ads" element={<ModuleRoute feature="has_ads"><Ads /></ModuleRoute>} />
                <Route path="/integrations" element={<ModuleRoute feature="has_integrations"><Integrations /></ModuleRoute>} />
                <Route path="/drip" element={<ModuleRoute feature="has_chats"><DripSequences /></ModuleRoute>} />
                <Route path="/catalog" element={<ModuleRoute feature="has_chats"><Catalog /></ModuleRoute>} />
                <Route path="/lead-capture" element={<ModuleRoute feature="has_chats"><LeadCapture /></ModuleRoute>} />
                <Route path="/pipeline-rules" element={<ModuleRoute feature="has_chats"><PipelineRules /></ModuleRoute>} />
                <Route path="/settings/*" element={<ModuleRoute feature="has_settings"><Settings /></ModuleRoute>} />
              </Route>


              {/* Catch-all */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </PreferencesProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
