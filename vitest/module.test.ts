/**
 * @file vitest/module.test.ts
 * @description This file contains the tests for the plugin template.
 * @author Luca Liguori
 */

/* oxlint-disable vitest/no-conditional-expect */

/**
 * WARNING!!!
 * The tests in this unit are supposed to run sequentially because they depend on the Matterbridge/Matter state.
 * Is not possible for timing reasons to create and destroy a Matter node each test to keep isolation.
 */

import type { PlatformMatterbridge } from 'matterbridge';
import { LogLevel } from 'matterbridge/logger';
import type { ActionContext } from 'matterbridge/matter';
import { OnOff, Thermostat } from 'matterbridge/matter/clusters';
import {
  addMatterbridge,
  createServerNode,
  createTestEnvironment,
  destroyTestEnvironment,
  flushServerNode,
  getMatterbridge,
  log,
  loggerLogSpy,
  setDebug,
  setupTest,
  startServerNode,
  stopServerNode,
} from 'matterbridge/test-utils/vitest';

import initializePlugin, { TemplatePlatform, type TemplatePlatformConfig } from '../src/module.js';

const NAME = 'TemplatePlugin';
const MATTER_PORT = 6000;
const MATTER_CREATE_ONLY = true;

const mockConfig: TemplatePlatformConfig = {
  name: 'matterbridge-plugin-template',
  type: 'DynamicPlatform',
  version: '1.0.0',
  whiteList: [],
  blackList: [],
  debug: false,
  unregisterOnShutdown: false,
};

await setupTest(NAME, false);

describe('Matterbridge Plugin Template', () => {
  let instance: TemplatePlatform;
  let matterbridge: PlatformMatterbridge;

  beforeAll(async () => {
    await createTestEnvironment();
    await createServerNode(MATTER_PORT);
    if (!MATTER_CREATE_ONLY) await startServerNode();
    matterbridge = getMatterbridge('bridge');
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await setDebug(false);
  });

  afterAll(async () => {
    if (MATTER_CREATE_ONLY) await flushServerNode();
    else await stopServerNode();
    await destroyTestEnvironment();
    vi.restoreAllMocks();
  });

  it('should throw an error if matterbridge is not the required version', () => {
    expect(() => new TemplatePlatform({ ...matterbridge, matterbridgeVersion: '2.0.0' }, log, mockConfig)).toThrow(
      'This plugin requires Matterbridge version >= "3.11.6". Please update Matterbridge from 2.0.0 to the latest version in the frontend.',
    );
  });

  it('should create an instance of the platform', async () => {
    instance = initializePlugin(matterbridge, log, mockConfig);
    expect(instance).toBeInstanceOf(TemplatePlatform);
    addMatterbridge(instance);
    expect(instance.matterbridge).toBe(matterbridge);
    expect(instance.log).toBe(log);
    expect(instance.config).toBe(mockConfig);
    expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Initializing platform matterbridge-plugin-template...');
  });

  it('should start with no devices selected', async () => {
    mockConfig.whiteList = ['No devices'];
    await instance.onStart('Vitest');
    expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Starting platform matterbridge-plugin-template with reason: Vitest...');
    await instance.onStart();
    expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Starting platform matterbridge-plugin-template with reason: no reason provided...');
    expect(instance.getDevices()).toHaveLength(0);
  });

  it('should start', async () => {
    mockConfig.whiteList = [];
    await instance.onStart('Vitest');
    expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Starting platform matterbridge-plugin-template with reason: Vitest...');
    await instance.onStart();
    expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Starting platform matterbridge-plugin-template with reason: no reason provided...');
    expect(instance.getDevices()).toHaveLength(2);
  });

  it('should call the command subscribe handlers', async () => {
    for (const device of instance.getDevices()) {
      if (device.hasClusterServer(OnOff)) {
        await device.executeCommandHandler('on', {}, 'onOff', { onOff: false } as any, device);
        await device.executeCommandHandler('off', {}, 'onOff', { onOff: true } as any, device);
        expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Command on called on cluster onOff with onOff false');
        expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Command off called on cluster onOff with onOff true');

        await device.invokeBehaviorCommand(OnOff, 'on');
        await device.invokeBehaviorCommand(OnOff, 'off');
        expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Command on executed on cluster onOff with onOff true');
        expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Command off executed on cluster onOff with onOff false');
      }
      if (device.hasClusterServer(Thermostat)) {
        await device.executeCommandHandler(
          'setpointRaiseLower',
          { mode: Thermostat.SetpointRaiseLowerMode.Both, amount: 10 },
          'thermostat',
          { systemMode: Thermostat.SystemMode.Auto, occupiedHeatingSetpoint: 21, occupiedCoolingSetpoint: 25 } as any,
          device,
        );
        expect(loggerLogSpy).toHaveBeenCalledWith(
          LogLevel.INFO,
          'Command setpointRaiseLower called on cluster thermostat with systemMode 1, occupiedHeatingSetpoint 21 and occupiedCoolingSetpoint 25',
        );
        await device.invokeBehaviorCommand(Thermostat, 'setpointRaiseLower', { mode: Thermostat.SetpointRaiseLowerMode.Both, amount: 10 });
        expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, expect.stringContaining('Command setpointRaiseLower executed on cluster thermostat with systemMode '));

        const offlineContext = { fabric: undefined } as ActionContext;
        device.eventsOf('thermostat').systemMode$Changed?.emit(Thermostat.SystemMode.Off, Thermostat.SystemMode.Auto, offlineContext);
        device.eventsOf('thermostat').occupiedCoolingSetpoint$Changed?.emit(27, 25, offlineContext);
        device.eventsOf('thermostat').occupiedHeatingSetpoint$Changed?.emit(19, 21, offlineContext);
        expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Attribute systemMode changed offline from 1 to 0');
        expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Attribute occupiedCoolingSetpoint changed offline from 25 to 27');
        expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Attribute occupiedHeatingSetpoint changed offline from 21 to 19');

        const onlineContext = { fabric: 1 } as ActionContext;
        device.eventsOf('thermostat').systemMode$Changed?.emit(Thermostat.SystemMode.Off, Thermostat.SystemMode.Auto, onlineContext);
        device.eventsOf('thermostat').occupiedCoolingSetpoint$Changed?.emit(27, 25, onlineContext);
        device.eventsOf('thermostat').occupiedHeatingSetpoint$Changed?.emit(19, 21, onlineContext);
        expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Attribute systemMode changed online from 1 to 0');
        expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Attribute occupiedCoolingSetpoint changed online from 25 to 27');
        expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Attribute occupiedHeatingSetpoint changed online from 21 to 19');
      }
    }
  });

  it('should configure', async () => {
    await instance.onConfigure();
    expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Configuring platform matterbridge-plugin-template...');
    expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, expect.stringContaining('Configuring device'));
  });

  it('should change logger level', async () => {
    await instance.onChangeLoggerLevel(LogLevel.DEBUG);
    expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'onChangeLoggerLevel called with: debug');
  });

  it('should shutdown', async () => {
    await instance.onShutdown('Vitest');
    expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Shutting down platform matterbridge-plugin-template with reason: Vitest...');
    expect(instance.getDevices()).toHaveLength(0);

    // Mock the unregisterOnShutdown behavior
    mockConfig.unregisterOnShutdown = true;
    await instance.onShutdown();
    expect(loggerLogSpy).toHaveBeenCalledWith(LogLevel.INFO, 'Shutting down platform matterbridge-plugin-template with reason: no reason provided...');
    expect(instance.getDevices()).toHaveLength(0);
    mockConfig.unregisterOnShutdown = false;
  });
});
