import {assertPreviewRuntime} from '../admin-preview/guard.mjs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export function configureLocalTesting(normalConfig){
 assertPreviewRuntime(process.env,process.argv);
 if(!process.argv[1]?.endsWith('/scripts/local-testing.mjs'))throw new Error('Use the loopback-only local testing launcher.');
 const secret=process.env.MAHIMAPS_LOCAL_TESTING_SECRET;if(!/^[a-f0-9]{64}$/.test(secret||''))throw new Error('Start Local Testing Mode only with npm run dev:local.');
 const directory=path.dirname(fileURLToPath(import.meta.url)),adapter=name=>path.join(directory,name);
 return {...normalConfig,images:{...normalConfig.images,unoptimized:true},distDir:'.next-local-testing',typescript:{...normalConfig.typescript,tsconfigPath:'../../dev/local-testing/customer-tsconfig.json'},webpack(config,{isServer,webpack}){
  config.cache={type:'memory'};
  config.plugins.push(new webpack.NormalModuleReplacementPlugin(/(?:^|\/)(server|browser|auth-form|proxy|analytics)(?:\.tsx?)?$/,resource=>{const match=resource.request.match(/(?:^|\/)(server|browser|auth-form|proxy|analytics)(?:\.tsx?)?$/);if(match&&((/^\.\/(server|browser|auth-form|proxy|analytics)(?:\.tsx?)?$/.test(resource.request)&&resource.context.includes('/packages/core'))||resource.request.startsWith('@mahimaps/core/')))resource.request=adapter(match[1]+(['auth-form','analytics'].includes(match[1])?'.tsx':'.ts'))}));
  config.plugins.push(new webpack.NormalModuleReplacementPlugin(/@supabase|^twilio$|^nodemailer$|^resend$/,()=>{throw new Error('Production integrations cannot be imported in Local Testing Mode.')}));
  if(isServer)config.plugins.push(new webpack.DefinePlugin({__MAHI_LOCAL_SECRET__:JSON.stringify(secret)}));
  config.module.rules.push({test:/apps\/customer\/app\/layout\.tsx$/,enforce:'pre',use:[adapter('layout-loader.cjs')]});return config;
 }};
}
