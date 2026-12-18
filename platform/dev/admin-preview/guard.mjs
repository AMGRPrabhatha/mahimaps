export function assertPreviewRuntime(env,args){
 const hosted=['VERCEL','VERCEL_ENV','NETLIFY','CONTEXT','RENDER','FLY_APP_NAME','CF_PAGES','AWS_EXECUTION_ENV','AWS_LAMBDA_FUNCTION_NAME','WEBSITE_INSTANCE_ID','RAILWAY_ENVIRONMENT','RAILWAY_ENVIRONMENT_NAME','HEROKU_APP_NAME','K_SERVICE','CI'];
 if(!args.includes('--local-preview')||(env.NODE_ENV&&env.NODE_ENV!=='development')||hosted.some(key=>env[key]&&env[key]!=='false')||['production','staging','preview'].includes(env.APP_ENV)||/build|deploy|^start$/.test(env.npm_lifecycle_event||''))throw new Error('Local admin preview is available only through the explicit local development command. Hosted environments and production builds are refused.');
}
export function isLocalRequest(request,port=3003){
 const host=request.headers.host;
 return ['127.0.0.1', '::1','::ffff:127.0.0.1'].includes(request.socket.remoteAddress)&&[`127.0.0.1:${port}`,`localhost:${port}`].includes(host)&&!Object.keys(request.headers).some(k=>k.startsWith('x-forwarded-')||k==='forwarded')&&(!request.headers.origin||request.headers.origin===`http://${host}`)&&!['cross-site'].includes(request.headers['sec-fetch-site']);
}
