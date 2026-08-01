"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchDevices = exports.apiRequest = exports.kwiksetLogin = void 0;
const amazon_cognito_identity_js_1 = require("amazon-cognito-identity-js");
const aws_amplify_1 = require("aws-amplify");
const constants = __importStar(require("./const"));
const express_1 = __importDefault(require("express"));
const events_1 = __importDefault(require("events"));
const ip_1 = __importDefault(require("ip"));
const fs_1 = __importDefault(require("fs"));
const node_fetch_1 = __importDefault(require("node-fetch"));
const statichtml_1 = require("./statichtml");
const path_1 = __importDefault(require("path"));
aws_amplify_1.Amplify.configure({
    Auth: {
        region: constants.COGNITO_AWS_REGION,
        userPoolId: constants.COGNITO_USER_POOL_ID,
        userPoolWebClientId: constants.COGNITO_USER_POOL_CLIENT,
        authenticationFlowType: 'CUSTOM_AUTH',
    },
});
let idToken;
const getCredentialsFromSession = async (user) => {
    return new Promise((resolve) => {
        user.getSession((err, session) => {
            if (err) {
                resolve(null);
                return;
            }
            resolve({
                idToken: session.idToken.jwtToken,
                accessToken: session.accessToken.jwtToken,
                refreshToken: session.refreshToken.token,
            });
        });
    });
};
const logInWithStoredCreds = async (config, log, idToken, accessToken, refreshToken) => {
    const userPool = new amazon_cognito_identity_js_1.CognitoUserPool({
        UserPoolId: constants.COGNITO_USER_POOL_ID,
        ClientId: constants.COGNITO_USER_POOL_CLIENT,
    });
    const cognitoIdToken = new amazon_cognito_identity_js_1.CognitoIdToken({
        IdToken: idToken,
    });
    const cognitoAccessToken = new amazon_cognito_identity_js_1.CognitoAccessToken({
        AccessToken: accessToken,
    });
    const cognitoRefreshToken = new amazon_cognito_identity_js_1.CognitoRefreshToken({
        RefreshToken: refreshToken,
    });
    let user = new amazon_cognito_identity_js_1.CognitoUser({
        Username: config.email,
        Pool: userPool,
    });
    user = await aws_amplify_1.Auth.signIn(config.email, config.password).catch((err) => {
        log.error(`Failed to sign in for stored creds login attempt: ${err}`);
    });
    if (user) {
        user.setSignInUserSession(new amazon_cognito_identity_js_1.CognitoUserSession({
            AccessToken: cognitoAccessToken,
            IdToken: cognitoIdToken,
            RefreshToken: cognitoRefreshToken,
        }));
        return getCredentialsFromSession(user);
    }
    return null;
};
const kwiksetLogin = async (config, log, api) => {
    log.debug('Running kwikset login');
    const kwiksetSavePath = path_1.default.join(api.user.storagePath(), 'homebridge-kwikset-halo.json');
    log.debug(`Storage path: ${kwiksetSavePath}`);
    let savedCreds;
    if (fs_1.default.existsSync(kwiksetSavePath)) {
        savedCreds = JSON.parse(fs_1.default.readFileSync(kwiksetSavePath, 'utf8'));
    }
    log.debug('Logging in via cached tokens');
    let credentials = savedCreds
        ? await logInWithStoredCreds(config, log, savedCreds.idToken, savedCreds.accessToken, savedCreds.refreshToken)
        : null;
    if (!credentials) {
        log.warn('Failed to login with cached tokens, reauthenticating...');
        let user;
        try {
            user = await aws_amplify_1.Auth.signIn(config.email, config.password);
        }
        catch (err) {
            log.error(`Failed to log in: ${err} - Make sure your username and password are correct.`);
            return false;
        }
        if (user.challengeName === 'CUSTOM_CHALLENGE') {
            await aws_amplify_1.Auth.sendCustomChallengeAnswer(user, 'answerType:generateCode,medium:phone,codeType:login');
            log.info('Generated mfa code, waiting for input');
            let server = null;
            const mfaCodeSignal = new events_1.default();
            const app = (0, express_1.default)();
            app.get('/', (req, res) => {
                res.send(statichtml_1.INDEXHTML);
            });
            app.get('/success', (req, res) => {
                res.send(statichtml_1.SUCCESSHTML);
            });
            app.use(express_1.default.urlencoded({ extended: true }));
            app.post('/submitmfa', (req, res) => {
                mfaCodeSignal.emit('code', req.body.code);
                mfaCodeSignal.once('authFeedback', async (success) => {
                    if (success) {
                        await res.redirect('/success');
                        setTimeout(() => {
                            server === null || server === void 0 ? void 0 : server.close();
                        }, 7000);
                    }
                    else {
                        res.redirect('/?error=bad+code');
                    }
                });
            });
            server = app.listen(config.mfaPort, () => {
                log.info(`MFA server listening on http://${ip_1.default.address()}:${config.mfaPort}`);
            });
            let codeVerified = false;
            do {
                const authSuccess = await new Promise((resolve) => {
                    mfaCodeSignal.once('code', async (code) => {
                        log.info(`Input received: ${code}. Verifying...`);
                        await aws_amplify_1.Auth.sendCustomChallengeAnswer(user, `answerType:verifyCode,medium:phone,codeType:login,code:${code}`);
                        try {
                            const authenticatedUser = await aws_amplify_1.Auth.currentAuthenticatedUser();
                            credentials = await getCredentialsFromSession(authenticatedUser);
                            resolve(true);
                        }
                        catch (err) {
                            log.error(`Failed to verify mfa code: ${err} - Try again.`);
                            resolve(false);
                        }
                    });
                });
                mfaCodeSignal.emit('authFeedback', authSuccess);
                codeVerified = authSuccess;
            } while (!codeVerified);
            log.info('Code verified!');
            const creds = await getCredentialsFromSession(await aws_amplify_1.Auth.currentAuthenticatedUser());
            fs_1.default.writeFileSync(kwiksetSavePath, JSON.stringify(creds));
            log.debug('Credentials saved!');
        }
        else if (user.challengeName === undefined) {
            log.info('No auth challenge, proceeding...');
            return true;
        }
        else {
            log.error(`Unknown auth challenge name ${user.challengeName}`);
            return false;
        }
    }
    const refreshCreds = async () => {
        const user = await aws_amplify_1.Auth.currentAuthenticatedUser();
        await new Promise((resolve) => {
            user.refreshSession(user.getSignInUserSession().getRefreshToken(), (err, session) => {
                if (err) {
                    log.error(`An error occurred refreshing session: ${err}`);
                    return;
                }
                idToken = session.idToken.jwtToken;
                resolve();
            });
        });
    };
    setInterval(refreshCreds, 10 * 60 * 1000);
    await refreshCreds();
    log.info('Logged in!');
    return true;
};
exports.kwiksetLogin = kwiksetLogin;
const apiRequest = async (log, opts) => {
    const apiHeaders = {
        Host: constants.API_HOST,
        'User-Agent': constants.API_USER_AGENT,
        'Accept-Encoding': 'gzip',
        Authorization: `Bearer ${idToken}`,
    };
    return (0, node_fetch_1.default)(`https://${constants.API_HOST}/${opts.path}`, {
        method: opts.method,
        headers: apiHeaders,
        body: opts.body,
    });
};
exports.apiRequest = apiRequest;
const fetchDevices = (log, homeId) => {
    return (0, exports.apiRequest)(log, {
        path: `prod_v1/homes/${homeId}/devices`,
        method: 'GET',
    })
        .then((response) => response.json())
        .then((data) => data.data);
};
exports.fetchDevices = fetchDevices;
//# sourceMappingURL=kwikset.js.map