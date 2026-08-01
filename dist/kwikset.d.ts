import path from 'path';
export declare const kwiksetLogin: (config: any, log: any, api: any) => Promise<boolean>;
export declare const apiRequest: (log: any, opts: {
    path: string;
    method: string;
    body?: any;
}) => Promise<import("node-fetch").Response>;
export declare const fetchDevices: (log: any, homeId: any) => Promise<any>;
//# sourceMappingURL=kwikset.d.ts.map