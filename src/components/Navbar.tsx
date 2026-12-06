import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

interface NavbarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function Navbar({ currentPath, onNavigate }: NavbarProps) {
  const { user, isAdmin, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const go = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  const navItems = [
    { label: 'All Tools', path: '/#all-tools', active: currentPath === '/' },
    { label: 'Merge', path: '/tools/merge-pdf', active: currentPath === '/tools/merge-pdf' },
    { label: 'Split', path: '/tools/split-pdf', active: currentPath === '/tools/split-pdf' },
    { label: 'Compress', path: '/tools/compress-pdf', active: currentPath === '/tools/compress-pdf' },
    { label: 'Feedback', path: '/feedback', active: currentPath === '/feedback' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Mark */}
        <button
          type="button"
          onClick={() => go('/')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
        >
          <svg
            width="30"
            height="30"
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="32" height="32" rx="6" fill="#0F172A" />
            <path d="M9 10H18.5L23 14.5V22H9V10Z" stroke="#FFFFFF" strokeWidth="1.75" strokeLinejoin="round" />
            <path d="M18 10V15H23" stroke="#16A34A" strokeWidth="1.75" strokeLinejoin="round" />
            <path d="M12.5 18H19.5" stroke="#16A34A" strokeWidth="1.75" strokeLinecap="round" />
          </svg>
          <span className="font-display font-bold text-[17px] tracking-tight text-[#0F172A]">
            WordDora PDF
          </span>
        </button>

        {/* Zone 2: Navigation Links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => go(item.path)}
              className={`py-1.5 border-b-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded-sm ${
                item.active
                  ? 'border-[#15803D] text-[#0F172A] font-semibold'
                  : 'border-transparent text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Auth & Action Controls */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          {user ? (
            <>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => go('/admin')}
                  className={`px-3 py-2 text-sm font-medium rounded-md whitespace-nowrap shrink-0 ${
                    currentPath === '/admin'
                      ? 'bg-slate-100 text-[#0F172A] font-semibold'
                      : 'text-slate-700 hover:text-[#0F172A] hover:bg-slate-50'
                  }`}
                >
                  Admin
                </button>
              )}
              <button
                type="button"
                onClick={() => go('/account')}
                className={`px-3 py-2 text-sm font-medium rounded-md whitespace-nowrap shrink-0 ${
                  currentPath === '/account'
                    ? 'bg-slate-100 text-[#0F172A] font-semibold'
                    : 'text-slate-700 hover:text-[#0F172A] hover:bg-slate-50'
                }`}
              >
                Account
              </button>
              <button
                type="button"
                onClick={() => {
                  signOut();
                  go('/');
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0F172A] hover:bg-slate-800 rounded-md whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2"
              >
                Log Out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => go('/login')}
                className={`px-3.5 py-2 text-sm font-medium rounded-md whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                  currentPath === '/login'
                    ? 'bg-slate-100 text-[#0F172A] font-semibold'
                    : 'text-slate-700 hover:text-[#0F172A] hover:bg-slate-50'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => go('/signup')}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
              >
                Sign Up
              </button>
            </>
          )}
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden p-2 text-slate-700 hover:text-[#0F172A] rounded-md border border-slate-200 min-w-[44px] min-h-[44px] flex items-center justify-center"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
          <div className="grid grid-cols-2 gap-1.5">
            {navItems.map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => go(item.path)}
                className={`text-left px-3 py-2.5 rounded-md text-sm font-medium min-h-[44px] ${
                  item.active ? 'bg-slate-100 text-[#0F172A] font-semibold' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => go('/help')}
              className={`text-left px-3 py-2.5 rounded-md text-sm font-medium min-h-[44px] ${
                currentPath === '/help' ? 'bg-slate-100 text-[#0F172A] font-semibold' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              Help & Contact
            </button>
          </div>
          <div className="pt-3 border-t border-slate-200 flex flex-wrap gap-2">
            {user ? (
              <>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => go('/admin')}
                    className="flex-1 px-4 py-2.5 text-sm font-semibold text-[#0F172A] bg-slate-100 rounded-md min-h-[44px]"
                  >
                    Admin
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => go('/account')}
                  className="flex-1 px-4 py-2.5 text-sm font-semibold text-[#0F172A] bg-slate-100 rounded-md min-h-[44px]"
                >
                  Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    signOut();
                    go('/');
                  }}
                  className="flex-1 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-md min-h-[44px]"
                >
                  Log Out
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => go('/login')}
                  className="flex-1 px-4 py-2.5 text-sm font-semibold text-slate-800 border border-slate-300 rounded-md min-h-[44px]"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => go('/signup')}
                  className="flex-1 px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] rounded-md min-h-[44px]"
                >
                  Sign Up
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
