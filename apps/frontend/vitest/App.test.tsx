/**
 * @file apps/frontend/vitest/App.test.tsx
 * @description Tests for the frontend application cards and the device states API call.
 * @author Luligu
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import App from '../src/App.tsx';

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

describe('App', () => {
  let container: HTMLDivElement;
  let root: Root;

  /**
   * Returns the text of every rendered chip, in DOM order (outlet first, then thermostat).
   *
   * @returns {(string | null)[]} The chip labels.
   */
  const chipLabels = (): (string | null)[] => Array.from(container.querySelectorAll('.MuiChip-label'), (label) => label.textContent);

  beforeEach(() => {
    localStorage.clear();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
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

  it('should render dashes when the device states are missing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

    await act(async () => root.render(<App />));

    expect(container.textContent).toContain('On time: —');
    expect(container.textContent).toContain('Off wait time: —');
    expect(chipLabels()).toEqual(['—', '—']);
    expect(container.textContent).toContain('Heating setpoint: —');
  });

  it('should start from the OS dark preference when no mode is stored', async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

    await act(async () => root.render(<App />));
    const toggle = container.querySelector<HTMLButtonElement>('button[aria-label="toggle light/dark theme"]');
    await act(async () => {
      toggle?.click();
    });

    expect(localStorage.getItem('themeMode')).toBe('light');
  });

  it('should start from the stored theme mode', async () => {
    localStorage.setItem('themeMode', 'dark');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

    await act(async () => root.render(<App />));
    const toggle = container.querySelector<HTMLButtonElement>('button[aria-label="toggle light/dark theme"]');
    await act(async () => {
      toggle?.click();
    });

    expect(localStorage.getItem('themeMode')).toBe('light');
  });

  it('should toggle the light and dark theme and store the mode', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

    await act(async () => root.render(<App />));
    const toggle = container.querySelector<HTMLButtonElement>('button[aria-label="toggle light/dark theme"]');
    expect(toggle).not.toBeNull();

    await act(async () => {
      toggle?.click();
    });
    expect(localStorage.getItem('themeMode')).toBe('dark');

    await act(async () => {
      toggle?.click();
    });
    expect(localStorage.getItem('themeMode')).toBe('light');
  });

  it('should show only the outlet card when opened with the outlet device query', async () => {
    window.history.replaceState({}, '', '/?device=outlet1');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

    await act(async () => root.render(<App />));
    window.history.replaceState({}, '', '/');

    expect(container.textContent).toContain('Outlet');
    expect(container.textContent).not.toContain('Thermostat');
  });

  it('should show only the thermostat card when opened with the thermostat device query', async () => {
    window.history.replaceState({}, '', '/?device=thermo1');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));

    await act(async () => root.render(<App />));
    window.history.replaceState({}, '', '/');

    expect(container.textContent).toContain('Thermostat');
    expect(container.textContent).not.toContain('Outlet');
  });

  it('should show an error when the device states cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, 404)));

    await act(async () => root.render(<App />));

    expect(container.textContent).toContain('Cannot load the device states: Error: HTTP 404');
  });
});
