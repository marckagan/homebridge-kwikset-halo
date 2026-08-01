import { Service, PlatformAccessory, CharacteristicValue } from 'homebridge';
import { KwiksetHaloPlatform } from './platform';
/**
 * Platform Accessory
 * An instance of this class is created for each accessory your platform registers
 * Each accessory may expose multiple services of different service types.
 */
export declare class KwiksetHaloAccessory {
    private readonly platform;
    private readonly accessory;
    service: Service;
    batteryservice: Service;
    private batterylevel;
    /**
     * These are just used to create a working example
     * You should implement your own code to track the state of your accessory
     */
    private lockStates;
    constructor(platform: KwiksetHaloPlatform, accessory: PlatformAccessory);
    pollLock(): Promise<void>;
    /**
     * Handle "SET" requests from HomeKit
     * These are sent when the user changes the state of an accessory, for example, turning on a Light bulb.
     */
    setShouldLock(value: CharacteristicValue): Promise<void>;
}
//# sourceMappingURL=lock.d.ts.map