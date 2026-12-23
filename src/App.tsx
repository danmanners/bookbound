/**
 * App shell — routing, tab navigation, and lazy-loaded screens.
 * Every screen is <React.lazy>-loaded for a fast initial bundle.
 */
import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Shell from './components/Shell';
import ScrollToTop from './components/ScrollToTop';
import SyncBridge from './components/SyncBridge';
import SharingBridge from './components/SharingBridge';
import { AuthProvider } from './lib/auth';

const Home = lazy(() => import('./screens/Home'));
const Library = lazy(() => import('./screens/Library'));
const BookDetail = lazy(() => import('./screens/BookDetail'));
const Discover = lazy(() => import('./screens/Discover'));
const Shelves = lazy(() => import('./screens/Shelves'));
const ShelfDetail = lazy(() => import('./screens/ShelfDetail'));
const Stats = lazy(() => import('./screens/Stats'));
const SharedLibrary = lazy(() => import('./screens/SharedLibrary'));
const Settings = lazy(() => import('./screens/Settings'));
const AuthScreen = lazy(() => import('./screens/AuthScreen'));

function LoadingScreen() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center" role="status">
      <div className="flex flex-col items-center gap-3 text-ink-soft">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-ink/20 border-t-ink" />
        <p className="text-sm font-medium">Opening the bookshop…</p>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SyncBridge />
        <SharingBridge />
        <ScrollToTop />
        <Shell>
          <Suspense fallback={<LoadingScreen />}>
            <Routes>
              <Route index element={<Home />} />
              <Route path="library" element={<Library />} />
              <Route path="library/:id" element={<BookDetail />} />
              <Route path="discover" element={<Discover />} />
              <Route path="shelves/:id" element={<ShelfDetail />} />
              <Route path="shelves" element={<Shelves />} />
              <Route path="stats" element={<Stats />} />
              <Route path="shared/:ownerId" element={<SharedLibrary />} />
              <Route path="settings" element={<Settings />} />
              <Route path="auth" element={<AuthScreen />} />
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </Shell>
      </AuthProvider>
    </BrowserRouter>
  );
}
