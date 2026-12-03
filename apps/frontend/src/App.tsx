import Brightness4Icon from '@mui/icons-material/Brightness4';
import Brightness7Icon from '@mui/icons-material/Brightness7';
import { Box, Card, CardContent, Chip, Container, CssBaseline, IconButton, Tooltip, Typography } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';
import { useCallback, useEffect, useMemo, useState } from 'react';

import matterbridgeLogo from './assets/matterbridge.svg';
import { createAppTheme, type ThemeMode } from './theme.ts';

const THEME_MODE_KEY = 'themeMode';

/**
 * The device states returned by the plugin API (GET api/devices), as raw Matter values:
 * setpoints in centi-degrees Celsius and times in tenths of a second. Null when unavailable.
 */
export interface DeviceStates {
  outlet?: { onOff: boolean | null; onTime?: number | null; offWaitTime?: number | null };
  thermostat?: { systemMode: number | null; occupiedHeatingSetpoint: number | null; occupiedCoolingSetpoint: number | null };
}

type ChipColor = 'default' | 'info' | 'success' | 'warning';

const SYSTEM_MODES: Partial<Record<number, { label: string; color: ChipColor }>> = {
  0: { label: 'Off', color: 'default' },
  1: { label: 'Auto', color: 'success' },
  3: { label: 'Cool', color: 'info' },
  4: { label: 'Heat', color: 'warning' },
};

/**
 * Formats a raw Matter setpoint (centi-degrees Celsius) in °C, or a dash when the value is unavailable.
 *
 * @param {number | null | undefined} value - The setpoint in centi-degrees Celsius.
 * @returns {string} The formatted setpoint.
 */
function formatSetpoint(value: number | null | undefined): string {
  return typeof value === 'number' ? `${(value / 100).toFixed(2)} °C` : '—';
}

/**
 * Formats a raw Matter time (tenths of a second) in seconds, or a dash when the value is unavailable.
 *
 * @param {number | null | undefined} value - The time in tenths of a second.
 * @returns {string} The formatted time.
 */
function formatSeconds(value: number | null | undefined): string {
  return typeof value === 'number' ? `${(value / 10).toFixed(1)} s` : '—';
}

/**
 * Reads the initial theme mode from localStorage, falling back to the OS preference.
 *
 * @returns {ThemeMode} The initial theme mode.
 */
function getInitialMode(): ThemeMode {
  const stored = localStorage.getItem(THEME_MODE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * The common page header: plugin logo, title and the light/dark theme toggle.
 *
 * @param {object} props - The component props.
 * @param {ThemeMode} props.mode - The active theme mode, for the toggle icon and tooltip.
 * @param {() => void} props.onToggleMode - Handler that toggles between light and dark mode.
 * @returns {JSX.Element} The rendered header.
 */
function Header({ mode, onToggleMode }: { mode: ThemeMode; onToggleMode: () => void }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, py: 4 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <img src={matterbridgeLogo} alt="Matterbridge" width={64} height={64} />
        <Typography variant="h4" component="h1">
          Matterbridge plugin template
        </Typography>
      </Box>
      <Tooltip title={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
        <IconButton onClick={onToggleMode} color="inherit" aria-label="toggle light/dark theme">
          {mode === 'dark' ? <Brightness7Icon /> : <Brightness4Icon />}
        </IconButton>
      </Tooltip>
    </Box>
  );
}

/**
 * A small card showing the state of the outlet device.
 *
 * @param {object} props - The component props.
 * @param {DeviceStates['outlet']} props.outlet - The outlet state.
 * @returns {JSX.Element} The rendered card.
 */
function OutletCard({ outlet }: { outlet: DeviceStates['outlet'] }) {
  const onOff = outlet?.onOff;
  return (
    <Card sx={{ minWidth: 240, flex: '1 1 240px' }}>
      <CardContent>
        <Typography variant="h6" component="h2" gutterBottom>
          Outlet
        </Typography>
        <Chip label={onOff === true ? 'On' : onOff === false ? 'Off' : '—'} color={onOff === true ? 'success' : 'default'} />
        <Typography variant="body2" sx={{ mt: 1 }}>
          On time: {formatSeconds(outlet?.onTime)}
        </Typography>
        <Typography variant="body2">Off wait time: {formatSeconds(outlet?.offWaitTime)}</Typography>
      </CardContent>
    </Card>
  );
}

/**
 * A small card showing the state of the thermostat device.
 *
 * @param {object} props - The component props.
 * @param {DeviceStates['thermostat']} props.thermostat - The thermostat state.
 * @returns {JSX.Element} The rendered card.
 */
function ThermostatCard({ thermostat }: { thermostat: DeviceStates['thermostat'] }) {
  const mode = thermostat?.systemMode;
  const modeChip: { label: string; color: ChipColor } =
    mode === null || mode === undefined ? { label: '—', color: 'default' } : (SYSTEM_MODES[mode] ?? { label: `${mode}`, color: 'default' });
  return (
    <Card sx={{ minWidth: 240, flex: '1 1 240px' }}>
      <CardContent>
        <Typography variant="h6" component="h2" gutterBottom>
          Thermostat
        </Typography>
        <Chip label={modeChip.label} color={modeChip.color} sx={{ mb: 1 }} />
        <Typography variant="body2">Heating setpoint: {formatSetpoint(thermostat?.occupiedHeatingSetpoint)}</Typography>
        <Typography variant="body2">Cooling setpoint: {formatSetpoint(thermostat?.occupiedCoolingSetpoint)}</Typography>
      </CardContent>
    </Card>
  );
}

/**
 * Single-page app for the matterbridge plugin template frontend.
 *
 * @returns {JSX.Element} The rendered page.
 */
export default function App() {
  const [mode, setMode] = useState<ThemeMode>(getInitialMode);
  const theme = useMemo(() => createAppTheme(mode), [mode]);
  // The device configUrl (./plugins/<name>/?device=<id>) opens the frontend with only that device card.
  const deviceId = new URLSearchParams(window.location.search).get('device');
  const [devices, setDevices] = useState<DeviceStates | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const loadDevices = async () => {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}api/devices`, { signal: controller.signal, headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data: DeviceStates = await response.json();
        setDevices(data);
      } catch (err: unknown) {
        setError(String(err));
      }
    };
    void loadDevices();
    return () => controller.abort();
  }, []);

  const toggleMode = useCallback(() => {
    setMode((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      localStorage.setItem(THEME_MODE_KEY, next);
      return next;
    });
  }, []);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Container maxWidth="lg" sx={{ pb: 4 }}>
        <Header mode={mode} onToggleMode={toggleMode} />
        {error && <Typography color="error">Cannot load the device states: {error}</Typography>}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
          {(!deviceId || deviceId === 'outlet1') && <OutletCard outlet={devices?.outlet} />}
          {(!deviceId || deviceId === 'thermo1') && <ThermostatCard thermostat={devices?.thermostat} />}
        </Box>
      </Container>
    </ThemeProvider>
  );
}
