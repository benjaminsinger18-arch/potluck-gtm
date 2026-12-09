/** Light is the default. The choice is not sensitive, so it lives in localStorage (outside the vault) and applies before unlock. */
const KEY = "potluck-theme";

export const isDark = () => localStorage.getItem(KEY) === "dark";

export function applyTheme(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  if (dark) localStorage.setItem(KEY, "dark");
  else localStorage.removeItem(KEY);
}
