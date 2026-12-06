import { useCallback, useEffect, useState } from 'react';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { AuthProvider } from './context/AuthContext';
import { AdminPage } from './pages/AdminPage';
import { AuthPages } from './pages/AuthPages';
import { FeedbackPage } from './pages/FeedbackPage';
import { HomePage } from './pages/HomePage';
import { LegalPages } from './pages/LegalPages';
import { ToolPage } from './pages/ToolPage';
import { DEFAULT_APP_SETTINGS, TOOL_CATALOG, type AppSettings, type ToolDefinition } from './types/pdf';

function AppShell() {
  const [path, setPath] = useState<string>(() => window.location.pathname || '/');
  const [tools, setTools] = useState<ToolDefinition[]>(TOOL_CATALOG);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  const loadCatalog = useCallback(async () => {
    try {
      const res = await fetch('/api/catalog');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.tools)) setTools(data.tools);
        if (data.settings) setSettings(data.settings);
      }
    } catch {
      // Keep default catalog on network error
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    const [cleanPath, hash] = nextPath.split('#');
    const target = cleanPath || '/';
    window.history.pushState({}, '', nextPath);
    setPath(target);
    if (hash) {
      window.setTimeout(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const launchToolWithFiles = useCallback(
    (slug: string, files: File[]) => {
      setPendingFiles(files);
      navigate(`/tools/${slug}`);
    },
    [navigate]
  );

  const consumePendingFiles = useCallback(() => {
    setPendingFiles([]);
  }, []);

  const renderPage = () => {
    if (path === '/' || path === '') {
      return (
        <HomePage
          tools={tools}
          settings={settings}
          onNavigate={navigate}
          onLaunchToolWithFiles={launchToolWithFiles}
        />
      );
    }

    if (path.startsWith('/tools/')) {
      const slug = path.replace('/tools/', '').replace(/\/+$/, '');
      const tool = tools.find((t) => t.slug === slug);
      if (tool) {
        return (
          <ToolPage
            tool={tool}
            allTools={tools}
            settings={settings}
            initialFiles={pendingFiles}
            onConsumeInitialFiles={consumePendingFiles}
            onNavigate={navigate}
          />
        );
      }
      return (
        <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <h1 className="font-display font-bold text-2xl text-[#0F172A]">Tool not found</h1>
          <p className="text-sm text-slate-600">That PDF tool URL does not exist.</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] rounded-md"
          >
            Browse All Tools
          </button>
        </div>
      );
    }

    if (path === '/login') return <AuthPages mode="login" onNavigate={navigate} />;
    if (path === '/signup') return <AuthPages mode="signup" onNavigate={navigate} />;
    if (path === '/forgot-password') return <AuthPages mode="forgot-password" onNavigate={navigate} />;
    if (path === '/reset-password') return <AuthPages mode="reset-password" onNavigate={navigate} />;
    if (path === '/account') return <AuthPages mode="account" onNavigate={navigate} />;
    if (path === '/admin') return <AdminPage onCatalogRefresh={loadCatalog} onNavigate={navigate} />;
    if (path === '/feedback') return <FeedbackPage />;
    if (path === '/help' || path === '/contact') return <LegalPages page="help" settings={settings} onNavigate={navigate} />;
    if (path === '/privacy') return <LegalPages page="privacy" settings={settings} onNavigate={navigate} />;
    if (path === '/terms') return <LegalPages page="terms" settings={settings} onNavigate={navigate} />;
    if (path === '/cookies') return <LegalPages page="cookies" settings={settings} onNavigate={navigate} />;

    return (
      <HomePage
        tools={tools}
        settings={settings}
        onNavigate={navigate}
        onLaunchToolWithFiles={launchToolWithFiles}
      />
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <Navbar currentPath={path} onNavigate={navigate} />
      <main className="flex-1">{renderPage()}</main>
      <Footer onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
