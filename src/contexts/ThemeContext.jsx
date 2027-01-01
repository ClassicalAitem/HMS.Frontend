import React, { createContext, useContext, useState, useEffect } from 'react';
import { deriveCustomTheme } from '@/utils/themeColor';

// CSS custom properties we override on <html> for a user-picked color.
const CUSTOM_VARS = ['--color-base-100', '--color-base-200', '--color-base-300', '--color-base-content'];

// Available DaisyUI themes
export const AVAILABLE_THEMES = [
  'light',
  'dark', 
  'cupcake',
  'bumblebee',
  'emerald',
  'corporate',
  'synthwave',
  'retro',
  'cyberpunk',
  'valentine',
  'halloween',
  'garden',
  'forest',
  'aqua',
  'lofi',
  'pastel',
  'fantasy',
  'wireframe',
  'black',
  'luxury',
  'dracula',
  'cmyk',
  'autumn',
  'business',
  'acid',
  'lemonade',
  'night',
  'coffee',
  'winter',
  'dim',
  'nord',
  'sunset'
];

// Theme display names for better UX
export const THEME_DISPLAY_NAMES = {
  light: 'Light',
  dark: 'Dark',
  cupcake: 'Cupcake',
  bumblebee: 'Bumblebee',
  emerald: 'Emerald',
  corporate: 'Corporate',
  synthwave: 'Synthwave',
  retro: 'Retro',
  cyberpunk: 'Cyberpunk',
  valentine: 'Valentine',
  halloween: 'Halloween',
  garden: 'Garden',
  forest: 'Forest',
  aqua: 'Aqua',
  lofi: 'Lo-Fi',
  pastel: 'Pastel',
  fantasy: 'Fantasy',
  wireframe: 'Wireframe',
  black: 'Black',
  luxury: 'Luxury',
  dracula: 'Dracula',
  cmyk: 'CMYK',
  autumn: 'Autumn',
  business: 'Business',
  acid: 'Acid',
  lemonade: 'Lemonade',
  night: 'Night',
  coffee: 'Coffee',
  winter: 'Winter',
  dim: 'Dim',
  nord: 'Nord',
  sunset: 'Sunset'
};

const ThemeContext = createContext();

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

export const ThemeProvider = ({ children }) => {
  const [currentTheme, setCurrentTheme] = useState('light');
  const [customColor, setCustomColorState] = useState(null);
  const [customText, setCustomTextState] = useState(null); // null = automatic

  // Load theme from localStorage on mount
  useEffect(() => {
    const savedTheme = localStorage.getItem('hms-theme');
    const savedColor = localStorage.getItem('hms-custom-color');
    const savedText = localStorage.getItem('hms-custom-text');
    if (savedTheme === 'custom' && applyCustomTheme(savedColor, savedText)) {
      setCurrentTheme('custom');
      setCustomTextState(savedText);
      setCustomColorState(savedColor);
    } else if (savedTheme && AVAILABLE_THEMES.includes(savedTheme)) {
      setCurrentTheme(savedTheme);
      applyTheme(savedTheme);
    } else {
      applyTheme('light');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Remove any custom-color overrides so a preset theme shows cleanly
  const clearCustomVars = () => {
    document.documentElement.classList.remove('own-colors');
    CUSTOM_VARS.forEach((name) => document.documentElement.style.removeProperty(name));
  };

  // Apply a built-in DaisyUI theme to the HTML element
  const applyTheme = (theme) => {
    clearCustomVars();
    // Set theme on HTML element - this is how DaisyUI expects it
    document.documentElement.setAttribute('data-theme', theme);
  };

  // Apply a user-picked color app-wide, with text kept readable. Returns true on success.
  const applyCustomTheme = (hex, text) => {
    const derived = deriveCustomTheme(hex, text);
    if (!derived) return false;
    const root = document.documentElement;
    // Baseline theme gives sensible primary/accent/neutral colors; we override the
    // base surfaces + text on top. The override lives on <html>, so the HMO-patient
    // tint (set on <body>) still wins on HMO pages.
    root.setAttribute('data-theme', derived.baseline);
    root.style.setProperty('--color-base-100', derived.base100);
    root.style.setProperty('--color-base-200', derived.base200);
    root.style.setProperty('--color-base-300', derived.base300);
    root.style.setProperty('--color-base-content', derived.baseContent);
    // Green, red and other colored text in shades that can be read on this background
    root.classList.add('own-colors');
    Object.entries(derived.meaning).forEach(([name, color]) => root.style.setProperty(`--own-${name}`, color));
    return true;
  };

  // Change to a built-in theme (clears any custom color)
  const changeTheme = (newTheme) => {
    if (AVAILABLE_THEMES.includes(newTheme)) {
      setCurrentTheme(newTheme);
      setCustomColorState(null);
      setCustomTextState(null);
      applyTheme(newTheme);
      localStorage.setItem('hms-theme', newTheme);
      localStorage.removeItem('hms-custom-color');
      localStorage.removeItem('hms-custom-text');
    } else {
      console.error('Theme not available:', newTheme, 'Available themes:', AVAILABLE_THEMES);
    }
  };

  // Pick a page color, and a text color or none for automatic. Ignored if the page color can't be parsed.
  const setCustomColor = (hex, text = null) => {
    if (!applyCustomTheme(hex, text)) return false;
    setCustomTextState(text);
    if (text) localStorage.setItem('hms-custom-text', text);
    else localStorage.removeItem('hms-custom-text');
    setCurrentTheme('custom');
    setCustomColorState(hex);
    localStorage.setItem('hms-theme', 'custom');
    localStorage.setItem('hms-custom-color', hex);
    return true;
  };

  // Get next theme (for theme cycling)
  const getNextTheme = () => {
    const currentIndex = AVAILABLE_THEMES.indexOf(currentTheme);
    const nextIndex = (currentIndex + 1) % AVAILABLE_THEMES.length;
    return AVAILABLE_THEMES[nextIndex];
  };

  // Cycle to next theme
  const cycleTheme = () => {
    const nextTheme = getNextTheme();
    changeTheme(nextTheme);
  };

  // Check if current theme is dark
  const isDarkTheme = () => {
    if (currentTheme === 'custom') {
      const derived = deriveCustomTheme(customColor);
      return derived ? !derived.isLight : false;
    }
    const darkThemes = ['dark', 'synthwave', 'halloween', 'forest', 'black', 'luxury', 'dracula', 'night', 'coffee', 'dim'];
    return darkThemes.includes(currentTheme);
  };

  const value = {
    currentTheme,
    changeTheme,
    cycleTheme,
    isDarkTheme,
    customColor,
    customText,
    setCustomColor,
    isCustomTheme: currentTheme === 'custom',
    availableThemes: AVAILABLE_THEMES,
    themeDisplayNames: THEME_DISPLAY_NAMES
  };

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
};
