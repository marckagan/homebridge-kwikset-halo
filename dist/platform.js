"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.KwiksetHaloPlatform = void 0;
const const_1 = require("./const");
const lock_1 = require("./lock");
const kwikset_1 = require("./kwikset");
/**
 * HomebridgePlatform
 * This class is the main constructor for your plugin, this is where you should
 * parse the user config and discover/register accessories with Homebridge.
 */
class KwiksetHaloPlatform {
    constructor(log, config, api) {
        this.log = log;
        this.config = config;
        this.api = api;
        this.Service = this.api.hap.Service;
        this.Characteristic = this.api.hap.Characteristic;
        // this is used to track restored cached accessories
        this.accessories = [];
        this.homeId = '';
        this.log.debug('Finished initializing platform:', this.config.name);
        // When this event is fired it means Homebridge has restored all cached accessories from disk.
        // Dynamic Platform plugins should only register new accessories after this event was fired,
        // in order to ensure they weren't added to homebridge already. This event can also be used
        // to start discovery of new accessories.
        this.api.on('didFinishLaunching', () => {
            if (!this.config.email) {
                log.error('Invalid email');
                return;
            }
            if (!this.config.password) {
                log.error('Invalid password');
                return;
            }
            if (!this.config.homeName) {
                log.error('Invalid home name');
                return;
            }
            const mfaPort = Number(this.config.mfaPort);
            if (!mfaPort || 1024 > mfaPort || mfaPort > 65535) {
                log.error('Invalid MFA port (must be between 1024 and 65535)');
                return;
            }
            // run the method to discover / register your devices as accessories
            this.discoverDevices().catch((err) => {
                this.log.error(`Failed to discover devices: ${err}`);
            });
        });
    }
    /**
     * This function is invoked when homebridge restores cached accessories from disk at startup.
     * It should be used to setup event handlers for characteristics and update respective values.
     */
    configureAccessory(accessory) {
        this.accessories.push(accessory);
    }
    /**
     * This is an example method showing how to register discovered accessories.
     * Accessories must only be registered once, previously created accessories
     * must not be registered again to prevent "duplicate UUID" errors.
     */
    async discoverDevices() {
        var _a;
        this.log.debug('Discovering devices');
        await (0, kwikset_1.kwiksetLogin)(this.config, this.log, this.api);
        const homes = await (0, kwikset_1.apiRequest)(this.log, {
            path: 'prod_v1/users/me/homes?top=200',
            method: 'GET',
        })
            .then((response) => response.json())
            .then((data) => data.data);
        const home = homes === null || homes === void 0 ? void 0 : homes.find((home) => home.homename === this.config.homeName);
        if (!home) {
            const count = (_a = homes === null || homes === void 0 ? void 0 : homes.length) !== null && _a !== void 0 ? _a : 0;
            throw new Error(`Could not find home "${this.config.homeName}" (API returned ${count} homes) — check config or login`);
        }
        this.homeId = home.homeid;
        const locks = await (0, kwikset_1.fetchDevices)(this.log, this.homeId);
        for (const lock of locks) {
            const uuid = this.api.hap.uuid.generate(lock.deviceid);
            const existingAccessory = this.accessories.find((accessory) => accessory.UUID === uuid);
            if (existingAccessory) {
                existingAccessory.context.device = lock;
                this.api.updatePlatformAccessories([existingAccessory]);
                new lock_1.KwiksetHaloAccessory(this, existingAccessory);
            }
            else {
                this.log.info(`Found new ${lock.modelnumber} device: ${lock.devicename}`);
                const accessory = new this.api.platformAccessory(lock.devicename, uuid);
                accessory.context.device = lock;
                new lock_1.KwiksetHaloAccessory(this, accessory);
                this.api.registerPlatformAccessories(const_1.PLUGIN_NAME, const_1.PLATFORM_NAME, [accessory]);
            }
            if (lock.batterypercentage <= 10) {
                this.log.warn(`${lock.devicename} has a low battery (${lock.batterypercentage}% - "${lock.batterystatus}"). Consider replacing.`);
            }
        }
        const staleAccessories = [];
        this.accessories.forEach((lockAccessory) => {
            const foundLockFromApi = locks.some((cachedLock) => {
                return lockAccessory.context.device.deviceid === cachedLock.deviceid;
            });
            if (!foundLockFromApi) {
                this.log.warn(`Found stale accessory: ${lockAccessory.context.device.devicename} (${lockAccessory.context.device.deviceid})`);
                staleAccessories.push(lockAccessory);
            }
        });
        if (staleAccessories.length > 0) {
            this.api.unregisterPlatformAccessories(const_1.PLUGIN_NAME, const_1.PLATFORM_NAME, staleAccessories);
        }
    }
}
exports.KwiksetHaloPlatform = KwiksetHaloPlatform;
//# sourceMappingURL=platform.js.map