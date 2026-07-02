import { createContext, useContext, useState, useEffect, useMemo } from 'react';

export const THEMES = [
  {
    id: 'dark',
    name: 'Dark',
    description: 'Classic dark with violet accent',
    supportsNeon: true,
    neonPalette: ['violet', 'cyan', 'pink', 'green', 'orange'],
    preview: { bg: '#020617', surface: '#0f172a', accent: '#7c3aed', text: '#f1f5f9' },
  },
  {
    id: 'amoled',
    name: 'AMOLED Black',
    description: 'Pure black - saves battery on OLED screens',
    supportsNeon: true,
    neonPalette: ['violet', 'cyan', 'green'],
    preview: { bg: '#000000', surface: '#111111', accent: '#8b5cf6', text: '#ffffff' },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    description: 'Deep navy blue with teal accent',
    supportsNeon: false,
    preview: { bg: '#020c1b', surface: '#0a192f', accent: '#64ffda', text: '#ccd6f6' },
  },
  {
    id: 'light',
    name: 'Light',
    description: 'Clean white with violet accent',
    supportsNeon: false,
    preview: { bg: '#f8fafc', surface: '#ffffff', accent: '#7c3aed', text: '#0f172a' },
  },
];

export const NEON_COLORS = [
  { id: 'none', name: 'Off', color: null, glow: null },
  { id: 'violet', name: 'Violet', color: '#a855f7', glow: 'rgba(168,85,247,VAL)' },
  { id: 'cyan', name: 'Cyan', color: '#22d3ee', glow: 'rgba(34,211,238,VAL)' },
  { id: 'pink', name: 'Pink', color: '#ec4899', glow: 'rgba(236,72,153,VAL)' },
  { id: 'green', name: 'Green', color: '#4ade80', glow: 'rgba(74,222,128,VAL)' },
  { id: 'orange', name: 'Orange', color: '#fb923c', glow: 'rgba(251,146,60,VAL)' },
];

export const CUSTOM_WALLPAPER_FIT_OPTIONS = [
  { id: 'cover', label: 'Cover' },
  { id: 'contain', label: 'Contain' },
  { id: 'stretch', label: 'Stretch' },
  { id: 'center-crop', label: 'Center Crop' },
  { id: 'top-focus', label: 'Top Focus' },
  { id: 'bottom-focus', label: 'Bottom Focus' },
  { id: 'left-focus', label: 'Left Focus' },
  { id: 'right-focus', label: 'Right Focus' },
];

const makeDoodleUri = (strokeA, strokeB) => {
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="20" cy="24" r="8" stroke="${strokeA}" stroke-width="1.5" opacity="0.55"/>
    <path d="M45 16l12 12m0-12L45 28" stroke="${strokeB}" stroke-width="1.4" opacity="0.65"/>
    <path d="M76 18c6 0 6 10 12 10s6-10 12-10" stroke="${strokeA}" stroke-width="1.6" opacity="0.55"/>
    <rect x="116" y="12" width="20" height="14" rx="3" stroke="${strokeB}" stroke-width="1.4" opacity="0.55"/>
    <path d="M160 14l10 0m-5-5v10" stroke="${strokeA}" stroke-width="1.5" opacity="0.7"/>
    <path d="M186 12c7 0 12 5 12 12" stroke="${strokeB}" stroke-width="1.5" opacity="0.6"/>
    <path d="M12 56h22l-4 10h-14z" stroke="${strokeB}" stroke-width="1.4" opacity="0.55"/>
    <path d="M52 48l10 8-10 8-10-8z" stroke="${strokeA}" stroke-width="1.5" opacity="0.6"/>
    <circle cx="92" cy="56" r="10" stroke="${strokeB}" stroke-width="1.4" opacity="0.5"/>
    <path d="M114 52h22m-11-11v22" stroke="${strokeA}" stroke-width="1.5" opacity="0.6"/>
    <path d="M152 46c8 0 14 6 14 14s-6 14-14 14" stroke="${strokeB}" stroke-width="1.4" opacity="0.55"/>
    <path d="M182 48l16 16m0-16l-16 16" stroke="${strokeA}" stroke-width="1.3" opacity="0.5"/>
    <path d="M16 88h26M16 96h20M16 104h16" stroke="${strokeA}" stroke-width="1.4" opacity="0.45"/>
    <path d="M48 88c0-7 14-7 14 0 0 6-14 6-14 12 0 5 12 5 12 0" stroke="${strokeB}" stroke-width="1.4" opacity="0.6"/>
    <path d="M80 86l8 18 8-18 8 18" stroke="${strokeA}" stroke-width="1.4" opacity="0.55"/>
    <rect x="120" y="86" width="24" height="18" rx="4" stroke="${strokeB}" stroke-width="1.4" opacity="0.5"/>
    <circle cx="168" cy="94" r="8" stroke="${strokeA}" stroke-width="1.5" opacity="0.55"/>
    <path d="M186 86c8 0 14 6 14 14" stroke="${strokeB}" stroke-width="1.4" opacity="0.6"/>
    <path d="M20 128l8-8 8 8-8 8z" stroke="${strokeA}" stroke-width="1.4" opacity="0.6"/>
    <path d="M48 120h16v16H48z" stroke="${strokeB}" stroke-width="1.4" opacity="0.55"/>
    <path d="M86 120c6 0 11 5 11 11s-5 11-11 11-11-5-11-11 5-11 11-11z" stroke="${strokeA}" stroke-width="1.5" opacity="0.5"/>
    <path d="M118 128h24m-12-12v24" stroke="${strokeB}" stroke-width="1.5" opacity="0.55"/>
    <path d="M158 120l14 22m-14 0l14-22" stroke="${strokeA}" stroke-width="1.4" opacity="0.5"/>
    <path d="M186 120h14v22h-14z" stroke="${strokeB}" stroke-width="1.3" opacity="0.55"/>
    <path d="M16 162c8 0 14 6 14 14" stroke="${strokeB}" stroke-width="1.4" opacity="0.6"/>
    <path d="M44 162l16 0m-8-8v16" stroke="${strokeA}" stroke-width="1.4" opacity="0.6"/>
    <path d="M78 162h18l-9 16z" stroke="${strokeB}" stroke-width="1.3" opacity="0.55"/>
    <circle cx="126" cy="170" r="10" stroke="${strokeA}" stroke-width="1.5" opacity="0.5"/>
    <path d="M152 162h20m-10-8v16" stroke="${strokeB}" stroke-width="1.4" opacity="0.55"/>
    <path d="M184 158l16 12-16 12z" stroke="${strokeA}" stroke-width="1.4" opacity="0.55"/>
    <path d="M14 196h22m-11-8v16" stroke="${strokeA}" stroke-width="1.3" opacity="0.45"/>
    <path d="M52 188h14v14H52z" stroke="${strokeB}" stroke-width="1.3" opacity="0.5"/>
    <path d="M84 188l10 14 10-14" stroke="${strokeA}" stroke-width="1.3" opacity="0.55"/>
    <circle cx="128" cy="196" r="8" stroke="${strokeB}" stroke-width="1.3" opacity="0.55"/>
    <path d="M152 188h18l-9 14z" stroke="${strokeA}" stroke-width="1.3" opacity="0.5"/>
    <path d="M184 188h16v16h-16z" stroke="${strokeB}" stroke-width="1.3" opacity="0.5"/>
  </g>
</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};

export const WALLPAPER_PRESETS = {
  solid: {
    id: 'solid',
    name: 'Solid',
    preview: 'var(--bg-base)',
    style: { backgroundColor: 'var(--bg-base)' },
  },
  dark_doodle: {
    id: 'dark_doodle',
    name: 'Doodle Night',
    preview: '#081226',
    style: {
      backgroundColor: '#081226',
      backgroundImage: makeDoodleUri('#57d7ff', '#5eead4'),
      backgroundSize: '220px 220px',
    },
  },
  amoled_doodle: {
    id: 'amoled_doodle',
    name: 'Doodle Neon',
    preview: '#040404',
    style: {
      backgroundColor: '#040404',
      backgroundImage: makeDoodleUri('#7dd3fc', '#4ade80'),
      backgroundSize: '220px 220px',
    },
  },
  ocean_doodle: {
    id: 'ocean_doodle',
    name: 'Doodle Sea',
    preview: '#06203a',
    style: {
      backgroundColor: '#06203a',
      backgroundImage: makeDoodleUri('#4cc9f0', '#64ffda'),
      backgroundSize: '220px 220px',
    },
  },
  light_doodle: {
    id: 'light_doodle',
    name: 'Doodle Soft',
    preview: '#eef3fb',
    style: {
      backgroundColor: '#eef3fb',
      backgroundImage: makeDoodleUri('#4f46e5', '#06b6d4'),
      backgroundSize: '220px 220px',
    },
  },
};

const THEME_WALLPAPERS = {
  dark: {
    options: ['dark_doodle', 'solid'],
    defaults: { chat: 'dark_doodle', community: 'dark_doodle' },
  },
  amoled: {
    options: ['amoled_doodle', 'solid'],
    defaults: { chat: 'amoled_doodle', community: 'amoled_doodle' },
  },
  ocean: {
    options: ['ocean_doodle', 'solid'],
    defaults: { chat: 'ocean_doodle', community: 'ocean_doodle' },
  },
  light: {
    options: ['light_doodle', 'solid'],
    defaults: { chat: 'light_doodle', community: 'light_doodle' },
  },
};

const ThemeContext = createContext(null);

const getThemeWallpaperDefaults = (themeId) =>
  THEME_WALLPAPERS[themeId]?.defaults || { chat: 'solid', community: 'solid' };

const resolveWallpaperForTheme = (themeId, wallpaperId, surface, hasCustom = false) => {
  const cfg = THEME_WALLPAPERS[themeId] || THEME_WALLPAPERS.dark;
  if (wallpaperId === 'custom' && hasCustom) return 'custom';
  if (cfg.options.includes(wallpaperId)) return wallpaperId;
  return cfg.defaults[surface] || 'solid';
};

const makeCustomWallpaperStyle = (dataUrl, fitMode = 'contain') => {
  const base = {
    backgroundColor: 'var(--bg-base)',
    backgroundImage: `url("${dataUrl}")`,
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'center',
    backgroundSize: 'contain',
  };

  switch (fitMode) {
    case 'cover':
      return { ...base, backgroundSize: 'cover', backgroundPosition: 'center' };
    case 'stretch':
      return { ...base, backgroundSize: '100% 100%', backgroundPosition: 'center' };
    case 'center-crop':
      return { ...base, backgroundSize: 'cover', backgroundPosition: 'center center' };
    case 'top-focus':
      return { ...base, backgroundSize: 'cover', backgroundPosition: 'top center' };
    case 'bottom-focus':
      return { ...base, backgroundSize: 'cover', backgroundPosition: 'bottom center' };
    case 'left-focus':
      return { ...base, backgroundSize: 'cover', backgroundPosition: 'center left' };
    case 'right-focus':
      return { ...base, backgroundSize: 'cover', backgroundPosition: 'center right' };
    case 'contain':
    default:
      return { ...base, backgroundSize: 'contain', backgroundPosition: 'center' };
  }
};

const makeReadableWallpaperStyle = (themeId, wallpaperStyle) => {
  const overlay =
    themeId === 'light'
      ? 'linear-gradient(rgba(248,250,252,0.74), rgba(248,250,252,0.74))'
      : themeId === 'amoled'
        ? 'linear-gradient(rgba(0,0,0,0.72), rgba(0,0,0,0.72))'
        : themeId === 'ocean'
          ? 'linear-gradient(rgba(2,12,27,0.64), rgba(2,12,27,0.64))'
          : 'linear-gradient(rgba(2,6,23,0.64), rgba(2,6,23,0.64))';

  return {
    ...wallpaperStyle,
    backgroundImage: wallpaperStyle?.backgroundImage
      ? `${overlay}, ${wallpaperStyle.backgroundImage}`
      : overlay,
    backgroundBlendMode: 'normal',
  };
};

export const ThemeProvider = ({ children }) => {
  const initialTheme = localStorage.getItem('sc_theme') || 'dark';
  const defaults = getThemeWallpaperDefaults(initialTheme);

  const [theme, setThemeState] = useState(initialTheme);
  const [neonColor, setNeonState] = useState(() => localStorage.getItem('sc_neon_color') || 'violet');
  const [neonOn, setNeonOn] = useState(() => {
    const stored = localStorage.getItem('sc_neon_on');
    if (stored === '1') return true;
    if (stored === '0') return false;
    return (localStorage.getItem('sc_neon_color') || 'violet') !== 'none';
  });
  const [neonPreferenceSet, setNeonPreferenceSet] = useState(
    () => localStorage.getItem('sc_neon_preference_set') === '1',
  );
  const [chatWallpaper, setChatWallpaperState] = useState(
    () => localStorage.getItem('sc_wallpaper_chat') || defaults.chat,
  );
  const [communityWallpaper, setCommunityWallpaperState] = useState(
    () => localStorage.getItem('sc_wallpaper_community') || defaults.community,
  );
  const [chatCustomWallpaper, setChatCustomWallpaperState] = useState(
    () => localStorage.getItem('sc_wallpaper_chat_custom') || '',
  );
  const [communityCustomWallpaper, setCommunityCustomWallpaperState] = useState(
    () => localStorage.getItem('sc_wallpaper_community_custom') || '',
  );
  const [chatCustomWallpaperFit, setChatCustomWallpaperFitState] = useState(
    () => localStorage.getItem('sc_wallpaper_chat_custom_fit') || 'contain',
  );
  const [communityCustomWallpaperFit, setCommunityCustomWallpaperFitState] = useState(
    () => localStorage.getItem('sc_wallpaper_community_custom_fit') || 'contain',
  );

  const currentTheme = THEMES.find((t) => t.id === theme);

  const supportedPalette = useMemo(() => {
    if (!currentTheme?.supportsNeon) return [];
    if (Array.isArray(currentTheme.neonPalette) && currentTheme.neonPalette.length > 0) {
      return currentTheme.neonPalette;
    }
    return NEON_COLORS.filter((n) => n.id !== 'none').map((n) => n.id);
  }, [currentTheme]);

  const neonColorsForTheme = useMemo(() => {
    if (!currentTheme?.supportsNeon) return [NEON_COLORS[0]];
    return [
      NEON_COLORS[0],
      ...NEON_COLORS.filter((n) => n.id !== 'none' && supportedPalette.includes(n.id)),
    ];
  }, [currentTheme, supportedPalette]);

  const wallpapersForTheme = useMemo(() => {
    const cfg = THEME_WALLPAPERS[theme] || THEME_WALLPAPERS.dark;
    return cfg.options.map((id) => WALLPAPER_PRESETS[id]).filter(Boolean);
  }, [theme]);

  useEffect(() => {
    // Keep selected color aligned with current theme palette.
    if (!currentTheme?.supportsNeon || neonColor === 'none') return;
    if (!supportedPalette.includes(neonColor)) {
      const fallback = supportedPalette[0] || 'violet';
      setNeonState(fallback);
      localStorage.setItem('sc_neon_color', fallback);
    }
  }, [currentTheme, neonColor, supportedPalette]);

  useEffect(() => {
    const safeChat = resolveWallpaperForTheme(theme, chatWallpaper, 'chat', Boolean(chatCustomWallpaper));
    if (safeChat !== chatWallpaper) {
      setChatWallpaperState(safeChat);
      localStorage.setItem('sc_wallpaper_chat', safeChat);
    }
    const safeCommunity = resolveWallpaperForTheme(theme, communityWallpaper, 'community', Boolean(communityCustomWallpaper));
    if (safeCommunity !== communityWallpaper) {
      setCommunityWallpaperState(safeCommunity);
      localStorage.setItem('sc_wallpaper_community', safeCommunity);
    }
  }, [theme, chatWallpaper, communityWallpaper, chatCustomWallpaper, communityCustomWallpaper]);

  // Neon is active only when supported by theme, enabled by user, and color is not "none".
  const activeNeon = currentTheme?.supportsNeon && neonOn && neonColor !== 'none' ? neonColor : 'none';
  const neonDef = NEON_COLORS.find((n) => n.id === activeNeon) || NEON_COLORS[0];

  const chatWallpaperBaseStyle =
    chatWallpaper === 'custom' && chatCustomWallpaper
      ? makeCustomWallpaperStyle(chatCustomWallpaper, chatCustomWallpaperFit)
      : (WALLPAPER_PRESETS[chatWallpaper]?.style || WALLPAPER_PRESETS.solid.style);

  const communityWallpaperBaseStyle =
    communityWallpaper === 'custom' && communityCustomWallpaper
      ? makeCustomWallpaperStyle(communityCustomWallpaper, communityCustomWallpaperFit)
      : (WALLPAPER_PRESETS[communityWallpaper]?.style || WALLPAPER_PRESETS.solid.style);

  const chatWallpaperStyle = makeReadableWallpaperStyle(theme, chatWallpaperBaseStyle);
  const communityWallpaperStyle = makeReadableWallpaperStyle(theme, communityWallpaperBaseStyle);

  useEffect(() => {
    const html = document.documentElement;

    THEMES.forEach((t) => html.classList.remove(`theme-${t.id}`));
    html.classList.add(`theme-${theme}`);
    localStorage.setItem('sc_theme', theme);

    if (neonDef.color && currentTheme?.supportsNeon) {
      html.style.setProperty('--neon-color', neonDef.color);
      html.style.setProperty('--neon-glow-sm', neonDef.glow.replace('VAL', '0.35'));
      html.style.setProperty('--neon-glow-md', neonDef.glow.replace('VAL', '0.55'));
      html.style.setProperty('--neon-glow-lg', neonDef.glow.replace('VAL', '0.8'));
      html.style.setProperty('--neon-enabled', '1');
    } else {
      html.style.setProperty('--neon-color', 'transparent');
      html.style.setProperty('--neon-glow-sm', 'transparent');
      html.style.setProperty('--neon-glow-md', 'transparent');
      html.style.setProperty('--neon-glow-lg', 'transparent');
      html.style.setProperty('--neon-enabled', '0');
    }
  }, [theme, activeNeon, neonDef, currentTheme]);

  const setTheme = (id) => {
    setThemeState(id);
    localStorage.setItem('sc_theme', id);
  };

  const setNeonColor = (id) => {
    setNeonState(id);
    localStorage.setItem('sc_neon_color', id);
    if (id === 'none') {
      setNeonOn(false);
      localStorage.setItem('sc_neon_on', '0');
    } else {
      setNeonOn(true);
      localStorage.setItem('sc_neon_on', '1');
    }
  };

  const setNeonEnabled = (enabled) => {
    setNeonOn(enabled);
    localStorage.setItem('sc_neon_on', enabled ? '1' : '0');
    if (enabled && neonColor === 'none') {
      const fallback = supportedPalette[0] || 'violet';
      setNeonState(fallback);
      localStorage.setItem('sc_neon_color', fallback);
    }
  };

  const setNeonPreference = (enabled) => {
    setNeonPreferenceSet(true);
    localStorage.setItem('sc_neon_preference_set', '1');
    setNeonEnabled(enabled);
  };

  const setChatWallpaper = (id) => {
    const safe = resolveWallpaperForTheme(theme, id, 'chat', Boolean(chatCustomWallpaper));
    setChatWallpaperState(safe);
    localStorage.setItem('sc_wallpaper_chat', safe);
  };

  const setCommunityWallpaper = (id) => {
    const safe = resolveWallpaperForTheme(theme, id, 'community', Boolean(communityCustomWallpaper));
    setCommunityWallpaperState(safe);
    localStorage.setItem('sc_wallpaper_community', safe);
  };

  const setCustomChatWallpaper = (dataUrl) => {
    setChatCustomWallpaperState(dataUrl);
    localStorage.setItem('sc_wallpaper_chat_custom', dataUrl);
    setChatWallpaperState('custom');
    localStorage.setItem('sc_wallpaper_chat', 'custom');
  };

  const setCustomCommunityWallpaper = (dataUrl) => {
    setCommunityCustomWallpaperState(dataUrl);
    localStorage.setItem('sc_wallpaper_community_custom', dataUrl);
    setCommunityWallpaperState('custom');
    localStorage.setItem('sc_wallpaper_community', 'custom');
  };

  const setChatCustomWallpaperFit = (fitId) => {
    setChatCustomWallpaperFitState(fitId);
    localStorage.setItem('sc_wallpaper_chat_custom_fit', fitId);
  };

  const setCommunityCustomWallpaperFit = (fitId) => {
    setCommunityCustomWallpaperFitState(fitId);
    localStorage.setItem('sc_wallpaper_community_custom_fit', fitId);
  };

  const clearCustomChatWallpaper = () => {
    setChatCustomWallpaperState('');
    localStorage.removeItem('sc_wallpaper_chat_custom');
    if (chatWallpaper === 'custom') {
      const fallback = resolveWallpaperForTheme(theme, 'solid', 'chat', false);
      setChatWallpaperState(fallback);
      localStorage.setItem('sc_wallpaper_chat', fallback);
    }
  };

  const clearCustomCommunityWallpaper = () => {
    setCommunityCustomWallpaperState('');
    localStorage.removeItem('sc_wallpaper_community_custom');
    if (communityWallpaper === 'custom') {
      const fallback = resolveWallpaperForTheme(theme, 'solid', 'community', false);
      setCommunityWallpaperState(fallback);
      localStorage.setItem('sc_wallpaper_community', fallback);
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        themes: THEMES,
        neonColor,
        setNeonColor,
        neonColors: neonColorsForTheme,
        neonOn,
        setNeonEnabled,
        setNeonPreference,
        neonPreferenceSet,
        activeNeon,
        neonDef,
        neonSupported: currentTheme?.supportsNeon ?? false,
        wallpapers: wallpapersForTheme,
        chatWallpaper,
        setChatWallpaper,
        communityWallpaper,
        setCommunityWallpaper,
        chatCustomWallpaper,
        setCustomChatWallpaper,
        chatCustomWallpaperFit,
        setChatCustomWallpaperFit,
        clearCustomChatWallpaper,
        communityCustomWallpaper,
        setCustomCommunityWallpaper,
        communityCustomWallpaperFit,
        setCommunityCustomWallpaperFit,
        clearCustomCommunityWallpaper,
        chatWallpaperStyle,
        communityWallpaperStyle,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
