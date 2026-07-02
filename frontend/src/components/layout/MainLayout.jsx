import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import {
  MessageSquare, UserPlus, Search, Users,
  Settings, LogOut, ListChecks, Lock, BarChart2, Menu, Image,
} from 'lucide-react';
import { useAuth }   from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useTheme }  from '../../context/ThemeContext';
import toast from 'react-hot-toast';

const NAV = [
  { to: '/chats',     label: 'Chats',     Icon: MessageSquare },
  { to: '/requests',  label: 'Requests',  Icon: UserPlus      },
  { to: '/discover',  label: 'Discover',  Icon: Search        },
  { to: '/status',    label: 'Status',    Icon: Image         },
  { to: '/community', label: 'Community', Icon: Users         },
  { to: '/lists',     label: 'Lists',     Icon: ListChecks    },
  { to: '/hidden',    label: 'Hidden',    Icon: Lock          },
  { to: '/stats',     label: 'Stats',     Icon: BarChart2     },
  { to: '/settings',  label: 'Settings',  Icon: Settings      },
];

export default function MainLayout() {
  const { user, signout }       = useAuth();
  const { totalUnread }         = useSocket();
  const {
    activeNeon,
    neonSupported,
    neonPreferenceSet,
    setNeonPreference,
  } = useTheme();
  const navigate                = useNavigate();
  const location                = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isChatDetailRoute = location.pathname.startsWith('/chats/');

  const showNeonPrompt = neonSupported && !neonPreferenceSet;
  const isRouteActive = (to) => location.pathname === to || location.pathname.startsWith(`${to}/`);

  const handleSignout = async () => {
    await signout();
    toast.success('Signed out');
    navigate('/signin');
  };

  const Sidebar = ({ mobile = false }) => (
    <aside
      className={`${mobile ? 'flex' : 'hidden md:flex'} flex-col items-center w-16 py-4 gap-1 h-full`}
      style={{
        background:   'var(--sidebar-bg)',
        borderRight:  '1px solid var(--sidebar-border)',
        flexShrink:   0,
      }}
    >
      {/* Logo */}
      <div style={{
        width:36, height:36, borderRadius:12,
        background:'var(--accent)',
        display:'flex', alignItems:'center', justifyContent:'center',
        marginBottom:8, flexShrink:0,
      }}>
        <span style={{ color:'#fff', fontWeight:700, fontSize:13 }}>SC</span>
      </div>

      {/* Avatar */}
      <button
        onClick={() => { setMobileOpen(false); navigate('/profile'); }}
        className="sidebar-tooltip-anchor"
        data-tooltip="Profile"
        aria-label="Profile"
        style={{ position:'relative', marginBottom:8, background:'none', border:'none', padding:0, cursor:'pointer' }}
      >
        <img
          src={user?.profilePicture?.url || `https://api.dicebear.com/7.x/thumbs/svg?seed=${user?.username}`}
          alt="avatar"
          style={{ width:36, height:36, borderRadius:'50%', objectFit:'cover', border:'2px solid var(--accent-dim)' }}
        />
        <span style={{
          position:'absolute', bottom:0, right:0,
          width:10, height:10, background:'var(--online)',
          borderRadius:'50%', border:'2px solid var(--sidebar-bg)',
        }} />
      </button>

      <div style={{ width:28, height:1, background:'var(--bg-elevated)', margin:'4px 0' }} />

      {/* Nav items */}
      <nav style={{ display:'flex', flexDirection:'column', gap:2, flex:1 }}>
        {NAV.map(({ to, label, Icon }) => (
          <button
            key={to}
            type="button"
            onClick={() => { setMobileOpen(false); navigate(to); }}
            className="sidebar-tooltip-anchor"
            data-tooltip={label}
            aria-label={label}
            style={{
              width:42, height:42, borderRadius:12,
              display:'flex', alignItems:'center', justifyContent:'center',
              color:      isRouteActive(to) ? 'var(--accent-light)' : 'var(--text-faint)',
              background: isRouteActive(to) ? 'var(--accent-dim)'   : 'transparent',
              position:'relative',
              transition:'all 0.15s',
              flexShrink:0,
              border:'none',
              cursor:'pointer',
              padding:0,
            }}
          >
            <Icon size={20} />
            {to === '/chats' && totalUnread > 0 && (
              <span style={{
                position:'absolute', top:4, right:4,
                minWidth:15, height:15, borderRadius:8,
                background:'#dc2626', color:'#fff',
                fontSize:8, fontWeight:700,
                display:'flex', alignItems:'center', justifyContent:'center',
                padding:'0 3px',
              }}>
                {totalUnread > 99 ? '99+' : totalUnread}
              </span>
            )}
          </button>
        ))}
      </nav>

      {/* Sign out */}
      <button
        onClick={handleSignout}
        className="sidebar-tooltip-anchor"
        data-tooltip="Sign out"
        aria-label="Sign out"
        style={{
          width:42, height:42, borderRadius:12,
          display:'flex', alignItems:'center', justifyContent:'center',
          background:'none', border:'none', cursor:'pointer',
          color:'var(--danger)', transition:'all 0.15s',
        }}
      >
        <LogOut size={20} />
      </button>
    </aside>
  );

  return (
    <div
      className={activeNeon !== 'none' && !isChatDetailRoute ? 'app-neon-shell' : ''}
      style={{ display:'flex', height:'100vh', overflow:'hidden', background:'var(--bg-base)' }}
    >

      {/* Desktop sidebar */}
      <Sidebar />

      {/* Mobile sidebar overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            style={{ position:'absolute', inset:0, background:'rgba(0,0,0,0.6)' }}
            onClick={() => setMobileOpen(false)}
          />
          <div style={{ position:'relative', zIndex:50, height:'100%' }}>
            <Sidebar mobile />
          </div>
        </div>
      )}

      {/* Main content */}
      <main style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden', background:'var(--bg-base)' }}>
        {/* Mobile top bar */}
        <div
          className="md:hidden flex items-center gap-3 px-4 py-3"
          style={{ background:'var(--bg-surface)', borderBottom:'1px solid var(--bg-elevated)' }}
        >
          <button
            onClick={() => setMobileOpen(true)}
            style={{ background:'none', border:'none', color:'var(--text-faint)', cursor:'pointer', display:'flex' }}
          >
            <Menu size={22} />
          </button>
          <span style={{ color:'var(--text-primary)', fontWeight:600 }}>SmartConnect</span>
        </div>

        <div style={{ flex:1, overflow:'hidden' }}>
          <Outlet />
        </div>
      </main>

      {showNeonPrompt && (
        <div
          style={{
            position: 'fixed',
            right: 16,
            bottom: 16,
            zIndex: 60,
            width: 'min(420px, calc(100vw - 32px))',
            background: 'var(--bg-surface)',
            border: '1px solid var(--accent)',
            borderRadius: 14,
            boxShadow: '0 0 24px color-mix(in srgb, var(--accent) 30%, transparent)',
            padding: 16,
          }}
        >
          <p style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 15 }}>
            Enable neon glow?
          </p>
          <p style={{ color: 'var(--text-faint)', fontSize: 13, marginTop: 4 }}>
            Adds a subtle neon edge around the app and active controls.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 14 }}>
            <button
              type="button"
              onClick={() => setNeonPreference(false)}
              style={{
                border: '1px solid var(--bg-border)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-muted)',
                borderRadius: 10,
                padding: '8px 12px',
                cursor: 'pointer',
              }}
            >
              Keep Off
            </button>
            <button className="btn-primary" type="button" onClick={() => setNeonPreference(true)}>
              Turn On
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
