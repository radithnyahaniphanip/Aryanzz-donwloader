// Named WorkerEntrypoint exposes RPC only to an explicitly bound Worker.
// Keep ordinary Node-tested router and all existing named exports unchanged.
import {WorkerEntrypoint} from 'cloudflare:workers';
import {shiroBridgeStatus,createShiroLive,readShiroLive,verifyShiroLiveWebhook} from './shiro-qris-bridge.js';
export {default} from './index.js';
export * from './index.js';
export class ShiroQrisService extends WorkerEntrypoint {
 status(){return shiroBridgeStatus(this.env);}
 createLive(input){return createShiroLive(this.env,input);}
 readLive(input){return readShiroLive(this.env,input);}
 verifyLiveWebhook(input){return verifyShiroLiveWebhook(this.env,input);}
 create(){throw Error('QRIS TEST Shiro tidak diaktifkan.');}
 read(){throw Error('QRIS TEST Shiro tidak diaktifkan.');}
}
