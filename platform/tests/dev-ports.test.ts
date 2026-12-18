import {it,expect} from 'vitest';
import {createServer} from 'node:net';
import {assertDevPortsAvailable} from '../scripts/check-dev-ports.mjs';

for(const host of ['127.0.0.1','::1'])it(`rejects an existing ${host} listener and accepts the released port`,async()=>{
 const server=createServer(socket=>socket.end());
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen({port:0,host,ipv6Only:true},resolve)});
 const address=server.address();if(!address||typeof address==='string')throw new Error('Missing test port');
 try{await expect(assertDevPortsAvailable([address.port])).rejects.toThrow('already has a running server')}
 finally{await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()))}
 await expect(assertDevPortsAvailable([address.port])).resolves.toBeUndefined();
});
