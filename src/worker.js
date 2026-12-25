// Named WorkerEntrypoint exposes RPC only to an explicitly bound Worker.
// Keep ordinary Node-tested router and all existing named exports unchanged.
import {WorkerEntrypoint} from 'cloudflare:workers';
import {verifyShiroLiveWebhook,shiroMembershipPayment425,shiroMembershipStatus425} from './shiro-qris-bridge.js';
export {default} from './index.js';
export * from './index.js';
export class ShiroQrisService extends WorkerEntrypoint {
 status(){return shiroMembershipStatus425(this.env);}
 createLive(input){return shiroMembershipPayment425(this.env,"create",input);}
 readLive(input){return shiroMembershipPayment425(this.env,"read",input);}
 verifyLiveWebhook(input){return verifyShiroLiveWebhook(this.env,input);}
 create(){throw Error('QRIS TEST Shiro tidak diaktifkan.');}
 read(){throw Error('QRIS TEST Shiro tidak diaktifkan.');}
}

