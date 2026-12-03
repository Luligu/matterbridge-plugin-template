/**
 * @file apps/frontend/vitest/App.test.tsx
 * @description Tests for the frontend application cards and the device states API call.
 * @author Luligu
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import App from '../src/App.tsx';

// Tell React that this is a test environment, so act(...) warnings are not logged
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

/**
 * Builds a JSON response for the mocked fetch.
 *
 * @param {unknown} body - The JSON body.
 * @param {number} [status] - The HTTP status.
 * @returns {Response} The response.
 */
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/**
 * Mocks window.matchMedia for the dark color scheme query and keeps its change listeners.
 *
 * @param {boolean} matches - Whether the dark color scheme matches.
 * @returns {{ emit: (matches: boolean) => void }} The helper to emit a color scheme change.
 */
function mockMatchMedia(matches: boolean): { emit: (matches: boolean) => void } {
  const listeners: ((event: { matches: boolean }) => void)[] = [];
  window.matchMedia = vi.fn().mockReturnValue({
    matches,
    addEventListener: vi.fn((_type: string, listener: (event: { matches: boolean }) => void) => listeners.push(listener)),
    removeEventListener: vi.fn(),
  });
  return { emit: (next: boolean) => listeners.forEach((listener) => listener({ matches: next })) };
}

describe('App', () => {
  let container: HTMLDivElement;
  let root: Root;

  /**
   * Returns the active theme preference shown by the theme button (auto, light or dark).
   *
   * @returns {string | null | undefined} The preference from the button label.
   */
  const themePreference = (): string | null | undefined => container.querySelector('button[aria-label^="theme "]')?.getAttribute('aria-label')?.replace('theme ', '');

  /**
   * Clicks the theme button to select the next theme preference.
   *
   * @returns {Promise<void>} Resolves after the click is handled.
   */
  const clickTheme = async (): Promise<void> => {
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-label^="theme "]')?.click();
    });
  };

  /**
   * Returns the text of every rendered chip, in DOM order (outlet first, then thermostat).
   *
   * @returns {(string | null)[]} The chip labels.
   */
  const chipLabels = (): (string | null)[] => Array.from(container.querySelectorAll('.MuiChip-label'), (label) => label.textContent);

  beforeEach(() => {
    localStorage.clear();
    mockMatchMedia(false);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it('should render the outlet and thermostat cards from the plugin API', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        outlet: { onOff: true, onTime: 50, offWaitTime: 30 },
        thermostat: { systemMode: 4, occupiedHeatingSetpoint: 2100, occupiedCoolingSetpoint: 2550 },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await act(async () => root.render(<App />));

    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('api/devices'), expect.objectContaining({ headers: { Accept: 'application/json' } }));
    expect(container.textContent).toContain('Outlet');
    expect(container.textContent).toContain('On');
    expect(container.textContent).toContain('On time: 5.0 s');
    expect(container.textContent).toContain('Off wait time: 3.0 s');
    expect(chipLabels()).toEqual(['On', 'Heat']);
    expect(container.textContent).toContain('Heating setpoint: 21.00 °C');
    expect(container.textContent).toContain('Cooling setpoint: 25.50 °C');
  });

  it('should render off, unknown mode and missing setpoints', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ outlet: { onOff: false }, thermostat: { systemMode: 9, occupiedHeatingSetpoint: null, occupiedCoolingSetpoint: null } })),
    );

    await act(async () => root.render(<App />));

    expect(chipLabels()).toEqual(['Off', '9']);
    expect(container.textContent).toContain('Heating setpoint: —');
    expect(container.textContent).toContain('Cooling setpoint: —');
  });

  it('should render dashes when the device states are unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ outlet: { onOff: null }, thermostat: { systemMode: null, occupiedHeatingSetpoint: null, occupiedCoolingSetpoint: null } })),
    );

    await act(async () => root.render(<App />));

    expect(container.textContent).toContain('On time: —');
    expect(container.textContent).toContain('Off wait time: —');
    expect(chipLabels()).toEqual(['—', '—']);
    expect(container.textContent).toContain('Heating setpoint: —');
  });

  it('should show a no devices message when no devices are selected', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

    await act(async () => root.render(<App />));

    expect(container.textContent).toContain('No devices selected');
    expect(container.textContent).not.toContain('Outlet');
    expect(container.textContent).not.toContain('Thermostat');
  });

  it('should show only the cards of the selected devices', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ outlet: { onOff: true } })));

    await act(async () => root.render(<App />));

    expect(container.textContent).toContain('Outlet');
    expect(container.textContent).not.toContain('Thermostat');
    expect(container.textContent).not.toContain('No devices selected');
  });

  it('should default to auto when no theme preference is stored', async () => {
    mockMatchMedia(true);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

    await act(async () => root.render(<App />));

    expect(themePreference()).toBe('auto');
    expect(localStorage.getItem('themeMode')).toBeNull();
  });

  it('should start from the stored theme preference', async () => {
    localStorage.setItem('themeMode', 'light');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

    await act(async () => root.render(<App />));

    expect(themePreference()).toBe('light');
  });

  it('should ignore an unknown stored theme preference', async () => {
    localStorage.setItem('themeMode', 'sepia');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

    await act(async () => root.render(<App />));

    expect(themePreference()).toBe('auto');
  });

  it('should cycle auto, light and dark and store each preference', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

    await act(async () => root.render(<App />));
    await clickTheme();
    expect(localStorage.getItem('themeMode')).toBe('light');
    expect(themePreference()).toBe('light');

    await clickTheme();
    expect(localStorage.getItem('themeMode')).toBe('dark');
    expect(themePreference()).toBe('dark');

    await clickTheme();
    expect(localStorage.getItem('themeMode')).toBe('auto');
    expect(themePreference()).toBe('auto');
  });

  it('should follow OS color scheme changes while the preference is auto', async () => {
    const media = mockMatchMedia(false);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

    await act(async () => root.render(<App />));
    const lightBackground = getComputedStyle(document.body).backgroundColor;
    await act(async () => media.emit(true));

    expect(getComputedStyle(document.body).backgroundColor).not.toBe(lightBackground);
  });

  it('should show only the outlet card when opened with the outlet device query', async () => {
    window.history.replaceState({}, '', '/?device=outlet1');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ outlet: { onOff: true }, thermostat: { systemMode: 1 } })));

    await act(async () => root.render(<App />));
    window.history.replaceState({}, '', '/');

    expect(container.textContent).toContain('Outlet');
    expect(container.textContent).not.toContain('Thermostat');
  });

  it('should show only the thermostat card when opened with the thermostat device query', async () => {
    window.history.replaceState({}, '', '/?device=thermo1');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ outlet: { onOff: true }, thermostat: { systemMode: 1 } })));

    await act(async () => root.render(<App />));
    window.history.replaceState({}, '', '/');

    expect(container.textContent).toContain('Thermostat');
    expect(container.textContent).not.toContain('Outlet');
  });

  it('should show a no devices message when the queried device is not selected', async () => {
    window.history.replaceState({}, '', '/?device=outlet1');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ thermostat: { systemMode: 1 } })));

    await act(async () => root.render(<App />));
    window.history.replaceState({}, '', '/');

    expect(container.textContent).toContain('No devices selected');
    expect(container.textContent).not.toContain('Outlet');
    expect(container.textContent).not.toContain('Thermostat');
  });

  it('should show an error when the device states cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, 404)));

    await act(async () => root.render(<App />));

    expect(container.textContent).toContain('Cannot load the device states: Error: HTTP 404');
  });
});
