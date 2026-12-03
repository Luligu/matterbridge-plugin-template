import { createTheme, type Theme } from '@mui/material/styles';

export type ThemeMode = 'light' | 'dark';

/** The saved preference: 'auto' follows the OS or browser color scheme. */
export type ThemePreference = 'auto' | ThemeMode;

/** The media query matching a dark OS or browser color scheme. */
export const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * Creates the MUI theme for the matterbridge-mqtt frontend.
 *
 * @param {ThemeMode} mode - The palette mode (`light` or `dark`).
 * @returns {Theme} The MUI theme for the given mode.
 */
export function createAppTheme(mode: ThemeMode): Theme {
  return createTheme({
    palette: {
      mode,
      primary: { main: '#1976d2' },
    },
  });
}
