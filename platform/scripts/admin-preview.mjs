// Explicit development-only server. Never imported by either Next.js application.
import {assertPreviewRuntime,isLocalRequest} from '../dev/admin-preview/guard.mjs';
export async function startAdminPreview({shared=false,secret='',storageDir=''}={}){
assertPreviewRuntime(process.env,['--local-preview']);
const [{createServer},{default:path},{fileURLToPath},{readFile},{randomBytes},{default:sharp},{createPreviewStore}]=await Promise.all([import('vite'),import('node:path'),import('node:url'),import('node:fs/promises'),import('node:crypto'),import('sharp'),import('../dev/admin-preview/store.mjs')]);
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),port=3003;
const sessions=new Map(),cookie='mahimaps_local_preview';let store,customerService;
const blocked=/@supabase|twilio|nodemailer|resend|server-only|(?:@mahimaps\/core|core\/src)\/(server|auth-form|auth-flow|uploads|proxy)/;
const server=await createServer({
 configFile:false,envDir:false,envPrefix:'__UNUSED_LOCAL_PREVIEW_',root:path.join(root,'dev/admin-preview'),publicDir:false,
 esbuild:{jsx:'automatic'},define:{'__MAHI_SHARED_TESTING__':JSON.stringify(shared),'process.env.NEXT_PUBLIC_SITE_URL':'window.location.origin','process.env':JSON.stringify({NODE_ENV:'development'})},
 resolve:{alias:[{find:'next/link',replacement:path.join(root,'dev/admin-preview/link.tsx')}]},
 plugins:[{name:'no-live-integrations',enforce:'pre',resolveId(source,importer){if(blocked.test(source)||(/\/(server|auth-form|auth-flow|proxy)$/.test(source)&&importer?.includes('/packages/core/')))throw new Error('Live service modules are forbidden in the local preview.');if(source==='./browser'&&importer?.includes('/packages/core/'))return path.join(root,'dev/admin-preview/no-live-client.ts')},configureServer(vite){vite.middlewares.use(async(req,res,next)=>{
  const send=(status,payload)=>{if(customerService&&!['GET','HEAD'].includes(req.method)&&status<300)customerService.persist();res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(payload))};
  if(!isLocalRequest(req,port))return send(403,{error:'Loopback-only preview. Forwarded and cross-origin requests are refused.'});
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src 'self' ws://127.0.0.1:3003 ws://localhost:3003; object-src 'none'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  const url=new URL(req.url,'http://'+req.headers.host),route=url.pathname;
  if(/(?:^|\/)\.env(?:\.|\/|$)|\.git\/|\/server\.js/.test(decodeURIComponent(route)))return send(404,{error:'Not found'});
  try{
   if(route.startsWith('/assets/images/')){const file=route.slice('/assets/images/'.length);if(file!==path.basename(file)||!/\.(webp|png|jpe?g)$/i.test(file))return send(404,{error:'Not found'});const bytes=await readFile(path.join(root,'apps/customer/public/assets/images',file));res.setHeader('Content-Type',/webp$/i.test(file)?'image/webp':/png$/i.test(file)?'image/png':'image/jpeg');res.end(bytes);return}
   if(!route.startsWith('/api/')&&!route.startsWith('/preview-file/')&&route!=='/__local-testing/query')return next();
   const mutation=!['GET','HEAD'].includes(req.method);if(mutation&&req.headers.origin!==`http://${req.headers.host}`&&!(customerService&&route==='/__local-testing/query'&&req.headers['x-mahimaps-local-secret']===secret))return send(403,{error:'A same-origin preview request is required.'});
   let bytes=Buffer.alloc(0);if(mutation){let size=0;const parts=[];for await(const part of req){size+=part.length;if(size>5*1024*1024)return send(413,{error:'Preview upload/request is too large.'});parts.push(part)}bytes=Buffer.concat(parts)}
   const payload=()=>{const value=JSON.parse(bytes.toString()||'{}');if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Expected a JSON object.');return value};
   if(customerService&&route==='/__local-testing/query'){
    if(req.method!=='POST'||req.headers['x-mahimaps-local-secret']!==secret)return send(403,{error:'Local server bridge only.'});
    return send(200,customerService.query(payload(),req.headers.cookie||''));
   }
   if(route==='/api/preview/session'&&req.method==='POST'){
    if(sessions.size>=50)sessions.clear();const token=randomBytes(32).toString('hex');sessions.set(token,Date.now()+8*3600000);res.setHeader('Set-Cookie',`${cookie}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`);return send(200,{ok:true,preview:true});
   }
   const token=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1);
   if(!token||!sessions.has(token)||sessions.get(token)<Date.now())return send(401,{error:'Enter the local preview to start a temporary session.'});
   if(route==='/api/preview/session'&&req.method==='DELETE'){sessions.delete(token);res.setHeader('Set-Cookie',`${cookie}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);return send(200,{ok:true})}
   if(route==='/api/preview/state'&&req.method==='GET')return send(200,store.snapshot(url.searchParams.get('from')||'',url.searchParams.get('to')||''));
   if(route==='/api/preview/reset'&&req.method==='POST'){if(customerService)customerService.reset();else store.reset();return send(200,{ok:true})}
   if(route==='/api/manage'&&req.method==='POST')return send(200,customerService?customerService.manage(payload()):store.manage(payload()));
   if(route==='/api/feedback'&&req.method==='GET'){if(!customerService)return send(404,{error:'Customer feedback is only available in shared Local Testing Mode.'});return send(200,customerService.adminFeedback(url.searchParams.get('status'),url.searchParams.get('page')));}
   if(route==='/api/options'&&req.method==='GET')return send(200,{options:store.options(url.searchParams.get('kind'),url.searchParams.get('q')||'',url.searchParams.get('selected')||'')});
   if(route==='/api/notifications'){
    const notices=customerService?customerService.adminNotifications():store.tables.notifications;if(req.method==='POST'){const {id}=payload();for(const n of notices)if(!id||n.id===id)n.read=true}else if(req.method!=='GET')return send(405,{error:'Unsupported method'});
    return send(200,{notifications:notices,reads:notices.filter(n=>n.read).map(n=>({notification_id:n.id})),has_more:false,unread_count:notices.filter(n=>!n.read).length});
   }
   if(route==='/api/media'&&req.method==='POST'){
    const form=await new Request('http://127.0.0.1/',{method:'POST',headers:{'content-type':req.headers['content-type']||''},body:bytes}).formData();const file=form.get('file');if(!file||!file.size||file.size>4194304)return send(400,{error:'Choose a file up to 4 MB.'});
    const data=Object.fromEntries([...form.entries()].filter(([key])=>key!=='file'));if(!['website-media','driver-documents','payment-evidence'].includes(data.bucket))return send(400,{error:'Unsupported local upload bucket.'});
    let media=Buffer.from(await file.arrayBuffer()),mime=file.type;
    if(['image/jpeg','image/png','image/webp'].includes(mime)){media=await sharp(media,{limitInputPixels:25000000}).rotate().resize(1800,1800,{fit:'inside',withoutEnlargement:true}).webp().toBuffer();mime='image/webp'}else if(mime!=='application/pdf'||data.bucket==='website-media'||media.subarray(0,5).toString()!=='%PDF-')return send(400,{error:'Choose a valid image, or a PDF for private sample evidence.'});
    return send(200,store.upload(data,media,mime));
   }
   if(route==='/api/media'&&req.method==='GET'){const path=url.searchParams.get('path');if(!store.files.has(path))return send(404,{error:'This sample evidence has no locally uploaded file.'});return send(200,{url:'/preview-file/'+path.split('/').pop()})}
   if(route.startsWith('/preview-file/')&&req.method==='GET'){const f=store.files.get('local-preview/'+route.split('/').pop());if(!f)return send(404,{error:'Local file not found'});res.setHeader('Content-Type',f.mime);if(f.mime==='application/pdf')res.setHeader('Content-Disposition','attachment; filename="local-preview-document.pdf"');res.end(f.bytes);return}
   if(route==='/api/media'&&req.method==='DELETE'){const row=store.find('media_assets',payload().id);if(store.tables.content_entries.some(r=>r.image_url===row.url))return send(409,{error:'Referenced sample image cannot be deleted.'});store.files.delete('local-preview/'+row.id);row.archived_at=new Date().toISOString();row.published=false;return send(200,{message:'Only the isolated local file was removed.'})}
   if(route==='/api/preview'&&req.method==='POST'){const {id}=payload();return send(200,{url:'/tour-packages?record='+encodeURIComponent(id)})}
   return send(404,{error:'This endpoint is not available in the isolated local preview.'});
  }catch(error){send(400,{error:error instanceof Error?error.message:'Preview action failed'})}
 })}}],
 server:{host:'127.0.0.1',port,strictPort:true,open:false,allowedHosts:['127.0.0.1','localhost'],fs:{allow:[root],deny:['**/.env','**/.env.*','**/*.{crt,pem,key}','**/.git/**']},hmr:{host:'127.0.0.1'}},css:{postcss:{plugins:[]}}
});
const {modules}=await server.ssrLoadModule(path.join(root,'packages/core/src/modules.ts'));store=createPreviewStore(modules);
if(shared){const {createLocalService}=await import('../dev/local-testing/service.mjs');const validation=await server.ssrLoadModule(path.join(root,'packages/core/src/validation.ts'));customerService=createLocalService({store,validation,secret,storageDir});}
await server.listen();console.log(shared?'\nMahiMaps Shared Local Testing admin: http://localhost:3003\nPersisted isolated local data. No live database, email or SMS.\n':'\nMahiMaps Local Preview Mode: http://127.0.0.1:3003\nFictional in-memory data only. No live database, email or SMS.\n');
const close=async()=>{sessions.clear();if(customerService)customerService.persist();await server.close()};
return {server,store,customerService,close};
}
if(process.argv[1]&&(await import('node:url')).fileURLToPath(import.meta.url)===process.argv[1]){assertPreviewRuntime(process.env,process.argv);const app=await startAdminPreview();for(const signal of ['SIGTERM','SIGINT'])process.on(signal,async()=>{await app.close();process.exit(0)})}
