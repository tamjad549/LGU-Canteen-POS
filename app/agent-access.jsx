'use client';
import {useEffect} from 'react';
import {api} from './client';
export default function AgentAccess({user}){
 useEffect(()=>{
  const context=document.modelContext;if(!context?.registerTool)return;
  const lifecycle=new AbortController();
  const register=tool=>{try{Promise.resolve(context.registerTool(tool,{signal:lifecycle.signal})).catch(()=>{});}catch{}};
  register({name:'read_canteen_menu',title:'Read canteen menu',description:'Read active menu items, their current availability and prices in PKR minor units. Uses the signed-in account; does not create orders.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:true},async execute(input){if(!input||Object.keys(input).length)throw new Error('No input fields are accepted.');const b=await api('/bootstrap');return b.items.filter(i=>i.active).map(i=>({id:i.id,name:i.name,stall_id:i.stall_id,price_minor_units:Number(i.price),available:!!i.available,stock:i.track_stock?i.stock:null}));}});
  if(user.role==='OWNER')register({name:'read_payment_collections',title:'Read payment collections',description:'Read the owner’s manually recorded collections, refunds and net totals by payment method for a date range. Does not connect to bank accounts or change records.',inputSchema:{type:'object',properties:{from:{type:'string',pattern:'^\\d{4}-\\d{2}-\\d{2}$'},to:{type:'string',pattern:'^\\d{4}-\\d{2}-\\d{2}$'}},required:['from','to'],additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:true},async execute(input){if(!input||Object.keys(input).some(k=>!['from','to'].includes(k))||![input.from,input.to].every(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)))throw new Error('Supply from and to as YYYY-MM-DD.');const r=await api('/reports?'+new URLSearchParams(input));return {currency:'PKR',amount_unit:'minor_units',from:input.from,to:input.to,collections:r.collections};}});
  return()=>lifecycle.abort();
 },[user.id,user.role]);return null;
}
