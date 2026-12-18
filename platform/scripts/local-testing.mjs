// Explicit local-only launcher. No production app imports this file or its adapters.
import {assertPreviewRuntime,isLocalRequest} from '../dev/admin-preview/guard.mjs';
assertPreviewRuntime(process.env,process.argv);
process.env.NODE_ENV='development';process.env.NEXT_TELEMETRY_DISABLED='1';process.env.INDEXING_ENABLED='false';process.env.NEXT_PUBLIC_SITE_URL='http://localhost:3000';
const [{default:path},{fileURLToPath},{createServer},{randomBytes},{default:next},{startAdminPreview}]=await Promise.all([import('node:path'),import('node:url'),import('node:http'),import('node:crypto'),import('next'),import('./admin-preview.mjs')]);
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),secret=randomBytes(32).toString('hex');
// Refuse a conflict before starting either surface. Never terminate unrelated processes.
const {assertDevPortsAvailable}=await import('./check-dev-ports.mjs');
await assertDevPortsAvailable([3000,3003]);
// Extra defense: this process cannot make fetch requests to any hosted provider.
const localFetch=globalThis.fetch.bind(globalThis);globalThis.fetch=(input,options)=>{const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);if(!['http:','https:'].includes(url.protocol)||!['localhost','127.0.0.1'].includes(url.hostname)||!['3000','3003'].includes(url.port))throw new Error('External fetch blocked in Local Testing Mode.');return localFetch(input,{...options,redirect:'error'})};
const preview=await startAdminPreview({shared:true,secret,storageDir:path.join(root,'.local-testing')});
process.env.MAHIMAPS_LOCAL_TESTING='1';process.env.MAHIMAPS_LOCAL_TESTING_SECRET=secret;
const app=next({dev:true,webpack:true,dir:path.join(root,'apps/customer'),hostname:'127.0.0.1',port:3000});
let server,ipv6Server;
try{
 await app.prepare();const handler=app.getRequestHandler();
 const handleRequest=async(req,res)=>{
  if(!isLocalRequest(req,3000)){res.writeHead(403);res.end('Loopback-only Local Testing Mode. Forwarded and cross-origin requests are refused.');return}
  res.setHeader('X-Robots-Tag','noindex,nofollow');res.setHeader('Cache-Control','no-store');res.setHeader('X-Frame-Options','DENY');res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; media-src 'self'; connect-src 'self' ws://localhost:3000 ws://127.0.0.1:3000; frame-src 'none'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  const url=new URL(req.url,'http://'+req.headers.host);
  if(/(?:^|\/)\.env(?:\.|\/|$)|\.git\/|^\/auth(?:\/|$)/.test(decodeURIComponent(url.pathname))){res.writeHead(404);res.end('Unavailable in local testing');return}
  if(!['GET','HEAD'].includes(req.method)&&req.headers.origin!==`http://${req.headers.host}`&&!(url.pathname==='/__local/query'&&req.headers['x-mahimaps-local-secret']===secret)){res.writeHead(403);res.end('Same-origin local request required');return}
  if(url.pathname.startsWith('/api/')||url.pathname==='/__local/query')return preview.customerService.handle(req,res);
  if(url.pathname.startsWith('/preview-file/')){const file=preview.customerService.publicFile(url.pathname);if(!file){res.writeHead(404);res.end('Published local media not found');return}res.setHeader('Content-Type',file.mime);res.end(file.bytes);return}
  try{await handler(req,res)}catch(error){console.error('Local render failed:',error.message);if(!res.headersSent)res.writeHead(500);res.end('Local testing render failed. See the terminal.');}
 };
 const handleUpgrade=(req,socket,head)=>{if(!isLocalRequest(req,3000))return socket.destroy();void app.getUpgradeHandler()(req,socket,head)};
 server=createServer(handleRequest);server.on('upgrade',handleUpgrade);
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(3000,'127.0.0.1',resolve)});
 // Serve both loopback families so localhost always reaches this testing adapter.
 ipv6Server=createServer(handleRequest);ipv6Server.on('upgrade',handleUpgrade);
 await new Promise((resolve,reject)=>{ipv6Server.once('error',error=>error.code==='EAFNOSUPPORT'||error.code==='EADDRNOTAVAIL'?resolve():reject(error));ipv6Server.listen({port:3000,host:'::1',ipv6Only:true},resolve)});
 console.log('\nLocal Testing Mode ready\nCustomer: http://localhost:3000\nAdmin: http://localhost:3003\nShared data: platform/.local-testing/state.json\nSimulated OTPs only. No Supabase, CAPTCHA, email or SMS providers are contacted.\n');
}catch(error){server?.close();ipv6Server?.close();await app.close();await preview.close();throw error}
let closing=false;for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{if(closing)return;closing=true;server?.close();ipv6Server?.close();await app.close();await preview.close();process.exit(0)});
