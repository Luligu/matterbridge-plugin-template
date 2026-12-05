/**
 * @file src/module.ts
 * @description This file contains the plugin template.
 * @author Luca Liguori
 * @created 2025-06-15
 * @version 2.0.0
 * @license Apache-2.0
 *
 * Copyright 2025, 2026, 2027 Luca Liguori.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { type BasePlatformConfig, MatterbridgeDynamicPlatform, MatterbridgeEndpoint, onOffPlugInUnit, type PlatformMatterbridge, thermostat } from 'matterbridge';
import type { AnsiLogger, LogLevel } from 'matterbridge/logger';
import type { ActionContext } from 'matterbridge/matter';
import { OnOff, Thermostat } from 'matterbridge/matter/clusters';

// This allows to have type checking and autocompletion for the instance config.
export type TemplatePlatformConfig = BasePlatformConfig & {
  whiteList: string[];
  blackList: string[];
};

/**
 * This is the standard interface for Matterbridge plugins.
 * Each plugin should export a default function that follows this signature.
 *
 * @param {PlatformMatterbridge} matterbridge - An instance of MatterBridge.
 * @param {AnsiLogger} log - An instance of AnsiLogger. This is used for logging messages in a format that can be displayed with ANSI color codes and in the frontend.
 * @param {TemplatePlatformConfig} config - The platform configuration.
 * @returns {TemplatePlatform} - An instance of the MatterbridgeAccessory or MatterbridgeDynamicPlatform class. This is the main interface for interacting with the Matterbridge system.
 */
export default function initializePlugin(matterbridge: PlatformMatterbridge, log: AnsiLogger, config: TemplatePlatformConfig): TemplatePlatform {
  return new TemplatePlatform(matterbridge, log, config);
}

// Here we define the TemplatePlatform class, which extends the MatterbridgeDynamicPlatform.
// If you want to create an Accessory platform plugin, you should extend the MatterbridgeAccessoryPlatform class instead.
export class TemplatePlatform extends MatterbridgeDynamicPlatform {
  constructor(matterbridge: PlatformMatterbridge, log: AnsiLogger, config: TemplatePlatformConfig) {
    // Always call super(matterbridge, log, config)
    super(matterbridge, log, config);

    // Verify that Matterbridge is the correct version
    if (typeof this.verifyMatterbridgeVersion !== 'function' || !this.verifyMatterbridgeVersion('3.11.6')) {
      throw new Error(
        `This plugin requires Matterbridge version >= "3.11.6". Please update Matterbridge from ${this.matterbridge.matterbridgeVersion} to the latest version in the frontend.`,
      );
    }

    this.log.info(`Initializing platform ${this.config.name}...`);

    // You can initialize your platform here, like setting up initial state or loading configurations.

    this.log.info(`Platform ${this.config.name} initialized successfully`);
  }

  override async onStart(reason?: string): Promise<void> {
    this.log.info(`Starting platform ${this.config.name} with reason: ${reason ?? 'no reason provided'}...`);

    // Wait for the platform to fully load the select if you use them.
    await this.ready;

    // Clean the selectDevice and selectEntity maps, if you want to reset the select. This is useful when you have an API that sends all the devices and you want to rediscover all of them.
    await this.clearSelect();

    // Implements your own logic there
    await this.discoverDevices();

    this.log.info(`Platform ${this.config.name} started successfully`);
  }

  override async onConfigure(): Promise<void> {
    // Always call super.onConfigure()
    await super.onConfigure();

    this.log.info(`Configuring platform ${this.config.name}...`);

    // Configure all your devices. The persisted attributes need to be updated.
    for (const device of this.getDevices()) {
      this.log.info(`Configuring device ${device.deviceName} with id ${device.originalId}`);
      // You can update the device state here, for example:
      if (device.id === 'outlet1') {
        // Set the outlet to be on by default with setCluster or setAttribute methods. Prefer setting the cluster when more attributes need to be updated.
        // await device.setCluster(OnOff, { onOff: true }, this.log); // this.log is optional, but it is useful to log the attribute changes.
        await device.setAttribute(OnOff, 'onOff', true, this.log); // this.log is optional, but it is useful to log the attribute changes.
      }
      if (device.id === 'thermo1') {
        // Set the thermostat to heat mode by default with setCluster or setAttribute methods. Prefer setting the cluster when more attributes need to be updated.
        await device.setCluster(
          Thermostat,
          {
            localTemperature: 1800,
            systemMode: Thermostat.SystemMode.Heat,
            thermostatRunningMode: Thermostat.ThermostatRunningMode.Heat,
            thermostatRunningState: { heat: true },
          },
          this.log,
        ); // this.log is optional, but it is useful to log the attribute changes.
        // await device.setAttribute(Thermostat, 'systemMode', Thermostat.SystemMode.Heat, this.log); // this.log is optional, but it is useful to log the attribute changes.
      }
    }

    this.log.info(`Platform ${this.config.name} configured successfully`);
  }

  // oxlint-disable-next-line typescript/require-await
  override async onChangeLoggerLevel(logLevel: LogLevel): Promise<void> {
    this.log.info(`onChangeLoggerLevel called with: ${logLevel}`);
    // Change here the logger level of the api you use or of your devices
  }

  /**
   * Plugin frontend REST API: GET api/devices returns the current state of the outlet and the thermostat.
   *
   * @param {string} method - The HTTP method of the request.
   * @param {string} [path] - The API path after api/.
   * @returns {Promise<unknown>} The device states, or undefined when the devices are not registered yet.
   */
  override async onFetch(method: string, path?: string): Promise<unknown> {
    if (method === 'GET' && path === 'devices') {
      const outlet = this.getDeviceById('outlet1');
      const thermostat = this.getDeviceById('thermo1');
      // Only the devices currently selected are returned, so the frontend shows just those (an empty object means no devices selected)
      const states: Record<string, unknown> = {};
      if (outlet) {
        states.outlet = {
          onOff: outlet.getAttribute(OnOff, 'onOff'),
          onTime: outlet.getAttribute(OnOff, 'onTime'),
          offWaitTime: outlet.getAttribute(OnOff, 'offWaitTime'),
        };
      }
      if (thermostat) {
        states.thermostat = {
          systemMode: thermostat.getAttribute(Thermostat, 'systemMode'),
          occupiedHeatingSetpoint: thermostat.getAttribute(Thermostat, 'occupiedHeatingSetpoint'),
          occupiedCoolingSetpoint: thermostat.getAttribute(Thermostat, 'occupiedCoolingSetpoint'),
        };
      }
      return states;
    }
    return super.onFetch(method, path);
  }

  override async onShutdown(reason?: string): Promise<void> {
    // Always call super.onShutdown(reason)
    await super.onShutdown(reason);

    this.log.info(`Shutting down platform ${this.config.name} with reason: ${reason ?? 'no reason provided'}...`);

    if (this.config.unregisterOnShutdown) await this.unregisterAllDevices();

    this.log.info(`Platform ${this.config.name} shut down successfully`);
  }

  private async discoverDevices(): Promise<void> {
    this.log.info('Discovering devices...');

    // Implement device discovery logic here.
    // For example, you might fetch devices from an API.
    // and register them with the Matterbridge instance.

    // Example: Create and register an outlet device (shows how to use the addCommandHandler method)
    // If you want to create an Accessory platform plugin and your platform extends MatterbridgeAccessoryPlatform,
    // instead of createDefaultBridgedDeviceBasicInformationClusterServer, call createDefaultBasicInformationClusterServer().
    const outlet = new MatterbridgeEndpoint(onOffPlugInUnit, { id: 'outlet1' })
      .createDefaultBridgedDeviceBasicInformationClusterServer('Outlet', 'SN123456', this.matterbridge.aggregatorVendorId, 'Matterbridge', 'Matterbridge Outlet', 10000, '1.0.0')
      .createDefaultPowerSourceWiredClusterServer()
      .addRequiredClusters() // This will add both server and client clusters that are required by the device.
      .addCommandHandler('on', (data) => {
        // This is called before any validation and state updates are applied. You can use this to intercept commands early.
        outlet.log.info(
          `Command ${data.command} called on cluster ${data.cluster} with onOff ${data.attributes.onOff}, onTime ${data.attributes.onTime} and offWaitTime ${data.attributes.offWaitTime}`,
        );
      })
      .addCommandHandler('off', (data) => {
        // This is called before any validation and state updates are applied. You can use this to intercept commands early.
        outlet.log.info(
          `Command ${data.command} called on cluster ${data.cluster} with onOff ${data.attributes.onOff}, onTime ${data.attributes.onTime} and offWaitTime ${data.attributes.offWaitTime}`,
        );
      })
      .subscribeCommand(OnOff, 'on', (data) => {
        // This is called after the command has been validated and state updates have been applied. You can use this to react to the command execution.
        outlet.log.info(
          `Command ${data.command} executed on cluster ${data.cluster} with onOff ${data.attributes.onOff}, onTime ${data.attributes.onTime} and offWaitTime ${data.attributes.offWaitTime}`,
        );
      })
      .subscribeCommand(OnOff, 'off', (data) => {
        // This is called after the command has been validated and state updates have been applied. You can use this to react to the command execution.
        outlet.log.info(
          `Command ${data.command} executed on cluster ${data.cluster} with onOff ${data.attributes.onOff}, onTime ${data.attributes.onTime} and offWaitTime ${data.attributes.offWaitTime}`,
        );
      });

    // Set the configUrl of the outlet so the frontend shows the config icon and opens only the outlet card.
    outlet.configUrl = `./plugins/${this.name}/?device=outlet1`;

    // Set the selectDevice for the outlet we created. This is used to link the device with the select in the frontend.
    this.setSelectDevice('SN123456', 'Outlet', `./plugins/${this.name}/?device=outlet1`);

    // Validate the device with the select before registering it.
    if (this.validateDevice(['Outlet', 'SN123456'])) {
      // Register the device with this Matterbridge Platform.
      await this.registerDevice(outlet);
    }

    // Example: Create and register an thermostat device (shows how to use the subscribeAttribute method to listen for attribute changes)
    // If you want to create an Accessory platform plugin and your platform extends MatterbridgeAccessoryPlatform,
    // instead of createDefaultBridgedDeviceBasicInformationClusterServer, call createDefaultBasicInformationClusterServer().
    const thermo = new MatterbridgeEndpoint(thermostat, { id: 'thermo1' })
      .createDefaultBridgedDeviceBasicInformationClusterServer(
        'Thermostat',
        'SN654321',
        this.matterbridge.aggregatorVendorId,
        'Matterbridge',
        'Matterbridge Thermostat',
        10000,
        '1.0.0',
      )
      .createDefaultPowerSourceBatteryClusterServer()
      // Configure realistic setpoint limits (7-30 °C heating, 16-35 °C cooling) instead of the 0-50 °C
      // defaults, so the heating/cooling limits satisfy the Matter spec minimum of 7 °C for MinHeatSetpointLimit.
      .createDefaultThermostatClusterServer(23, 21, 25, 2.5, 7, 30, 16, 35)
      .addRequiredClusters() // This will add both server and client clusters that are required by the device.
      .addCommandHandler('setpointRaiseLower', (data) => {
        // This is called before any validation and state updates are applied. You can use this to intercept commands early.
        thermo.log.info(
          `Command ${data.command} called on cluster ${data.cluster} with systemMode ${data.attributes.systemMode}, occupiedHeatingSetpoint ${data.attributes.occupiedHeatingSetpoint} and occupiedCoolingSetpoint ${data.attributes.occupiedCoolingSetpoint}`,
        );
      })
      .subscribeCommand(Thermostat, 'setpointRaiseLower', (data) => {
        thermo.log.info(
          `Command ${data.command} executed on cluster ${data.cluster} with systemMode ${data.attributes.systemMode}, occupiedHeatingSetpoint ${data.attributes.occupiedHeatingSetpoint} and occupiedCoolingSetpoint ${data.attributes.occupiedCoolingSetpoint}`,
        );
      })
      .subscribeAttribute(Thermostat, 'systemMode', (newValue: Thermostat.SystemMode, oldValue: Thermostat.SystemMode, context: ActionContext) => {
        thermo.log.info(`Attribute systemMode changed ${context.fabric === undefined ? 'offline' : 'online'} from ${oldValue} to ${newValue}`);
      })
      .subscribeAttribute(Thermostat, 'occupiedCoolingSetpoint', (newValue: number, oldValue: number, context: ActionContext) => {
        thermo.log.info(`Attribute occupiedCoolingSetpoint changed ${context.fabric === undefined ? 'offline' : 'online'} from ${oldValue} to ${newValue}`);
      })
      .subscribeAttribute(Thermostat, 'occupiedHeatingSetpoint', (newValue: number, oldValue: number, context: ActionContext) => {
        thermo.log.info(`Attribute occupiedHeatingSetpoint changed ${context.fabric === undefined ? 'offline' : 'online'} from ${oldValue} to ${newValue}`);
      });

    // Set the configUrl of the thermostat so the frontend shows the config icon and opens only the thermostat card.
    thermo.configUrl = `./plugins/${this.name}/?device=thermo1`;

    // Set the selectDevice for the thermostat we created. This is used to link the device with the select in the frontend.
    this.setSelectDevice('SN654321', 'Thermostat', `./plugins/${this.name}/?device=thermo1`);

    // Validate the device with the select before registering it.
    if (this.validateDevice(['Thermostat', 'SN654321'])) {
      // Register the device with this Matterbridge Platform.
      await this.registerDevice(thermo);
    }

    this.log.info('Devices registered successfully...');
  }
}
