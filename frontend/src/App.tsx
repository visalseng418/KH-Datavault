import { useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from 'sonner';
import Layout from '@/components/layout/Layout';
import ProtectedRoute from '@/components/layout/ProtectedRoute';
import Home from '@/pages/Home';
import Datasets from '@/pages/Datasets';
import DatasetDetailPage from '@/pages/DatasetDetail';
import Upload from '@/pages/Upload';
import Profile from '@/pages/Profile';
import Dashboard from '@/pages/Dashboard';
import EditProfile from '@/pages/EditProfile';
import { useAuthStore } from '@/store/auth.store';
function NotFound() { return <div className="p-8 text-muted-foreground">404 — Page not found</div>; }

export default function App() {
  const { initialize } = useAuthStore();

  useEffect(() => {
    initialize();
  }, [initialize]);

  return (
    <BrowserRouter>
      <Toaster position="bottom-right" richColors />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="/datasets" element={<Datasets />} />
          <Route path="/datasets/:slug" element={<DatasetDetailPage />} />
          <Route path="/upload" element={<ProtectedRoute><Upload /></ProtectedRoute>} />
          <Route path="/profile/:id" element={<Profile />} />

          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><EditProfile /></ProtectedRoute>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
