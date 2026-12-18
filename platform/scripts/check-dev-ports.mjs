import {connect} from 'node:net';
import {pathToFileURL} from 'node:url';

export async function assertDevPortsAvailable(ports){
 for(const port of ports)for(const host of ['127.0.0.1','::1'])await new Promise((resolve,reject)=>{
  const socket=connect({port,host});
  socket.once('connect',()=>{socket.destroy();reject(new Error(`Port ${port} (${host}) already has a running server. Use the existing server or stop its terminal with Ctrl+C before restarting. For isolated customer/admin testing use npm run dev:local. No process was terminated.`))});
  socket.once('error',error=>{socket.destroy();if(['ECONNREFUSED','EAFNOSUPPORT','EADDRNOTAVAIL','ENETUNREACH'].includes(error.code))resolve();else reject(error)});
  socket.setTimeout(1500,()=>{socket.destroy();reject(new Error(`Unable to verify local port ${port} (${host}). Startup refused.`))});
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{await assertDevPortsAvailable(process.argv.slice(2).map(Number))}catch(error){console.error(error.message);process.exitCode=1}
}
