import {createKaskuyPayment,readKaskuyPayment,kaskuyMode,kaskuyReady} from "./kaskuy-qris.js";
const plans=Object.freeze({sharing:78000,private:129000,email:260000});
const invalid=()=>{throw Error("SHIRO_QRIS_INVALID_ORDER")};
export function shiroQrisInput(input,read=false){
 if(!input||!Object.hasOwn(plans,input.plan)||typeof input.id!=="string"||!/^SHIR-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.id))invalid();
 const order={id:input.id,planName:"Shiro "+input.plan,amount:plans[input.plan]};
 if(read){if(typeof input.transactionId!=="string"||!/^PAY-[A-Za-z0-9-]{5,90}$/.test(input.transactionId)||!Number.isSafeInteger(input.totalAmount)||input.totalAmount<order.amount||input.totalAmount>order.amount+999)invalid();Object.assign(order,{transactionId:input.transactionId,totalAmount:input.totalAmount});}
 return order;
}
export function shiroQrisBridge(env,{create=createKaskuyPayment,read=readKaskuyPayment}={}){
 const mode=kaskuyMode(env);
 const ready=env.SHIRO_QRIS_BRIDGE_ENABLED==="true"&&mode==="TEST"&&kaskuyReady(env);
 return {status(){return {ready,mode:ready?mode:null}},async create(input){if(!ready)throw Error("SHIRO_QRIS_BRIDGE_NOT_READY");return create(env,shiroQrisInput(input));},async read(input){if(!ready)throw Error("SHIRO_QRIS_BRIDGE_NOT_READY");return read(env,shiroQrisInput(input,true));}};
}
