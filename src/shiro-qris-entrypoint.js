import {WorkerEntrypoint} from "cloudflare:workers";
import {shiroQrisBridge} from "./shiro-qris-bridge.js";
// Named service entrypoint only, never exposed through the public fetch router.
export class ShiroQrisService extends WorkerEntrypoint{
 status(){return shiroQrisBridge(this.env).status();}
 create(input){return shiroQrisBridge(this.env).create(input);}
 read(input){return shiroQrisBridge(this.env).read(input);}
}
