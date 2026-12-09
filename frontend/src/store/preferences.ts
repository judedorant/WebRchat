import { create } from "zustand";

export type Theme = "system" | "light" | "dark";
const themeKey = "webrchat-theme";
const systemTheme = globalThis.matchMedia?.("(prefers-color-scheme: dark)");

function readTheme(): Theme {
  try {
    const value = localStorage.getItem(themeKey);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

function applyTheme(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && Boolean(systemTheme?.matches));
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  return dark;
}

interface Preferences {
  theme: Theme;
  dark: boolean;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const initialTheme = readTheme();
export const usePreferences = create<Preferences>((set, get) => ({
  theme: initialTheme,
  dark: applyTheme(initialTheme),
  setTheme: (theme) => {
    try {
      localStorage.setItem(themeKey, theme);
    } catch {
      // A blocked browser store still permits switching for the current page.
    }
    set({ theme, dark: applyTheme(theme) });
  },
  toggleTheme: () => get().setTheme(get().dark ? "light" : "dark"),
}));
systemTheme?.addEventListener("change", () => {
  const { theme } = usePreferences.getState();
  if (theme === "system") usePreferences.setState({ dark: applyTheme(theme) });
});
