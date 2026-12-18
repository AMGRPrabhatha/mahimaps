export type LocalQuery={table?:string;operation?:string;name?:string;args?:Record<string,unknown>;filters:{op:string;key:string;value:unknown}[];order?:{key:string;ascending:boolean};single?:boolean;limit?:number};
export type Result={data:unknown;error:{message:string}|null};
export function localQuery(table:string,execute:(value:LocalQuery)=>Promise<Result>){
 const value:LocalQuery={table,filters:[]};
 const builder={select:(fields='*')=>{void fields;return builder},eq:(key:string,v:unknown)=>{value.filters.push({op:'eq',key,value:v});return builder},in:(key:string,v:unknown[])=>{value.filters.push({op:'in',key,value:v});return builder},order:(key:string,options:{ascending?:boolean}={})=>{value.order={key,ascending:options.ascending!==false};return builder},limit:(limit:number)=>{value.limit=limit;return builder},single:()=>{value.single=true;return execute(value)},maybeSingle:()=>{value.single=true;return execute(value)},then:(resolve:(result:Result)=>unknown,reject?:(reason:unknown)=>unknown)=>execute(value).then(resolve,reject)};
 return builder;
}
