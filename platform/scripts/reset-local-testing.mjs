import {assertPreviewRuntime} from '../dev/admin-preview/guard.mjs';
assertPreviewRuntime(process.env,process.argv);
const origin='http://127.0.0.1:3003';
const session=await fetch(origin+'/api/preview/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
if(!session.ok)throw new Error('Start npm run dev:local first.');
const cookie=session.headers.get('set-cookie')?.split(';')[0];
const state=await fetch(origin+'/api/preview/state',{headers:{Cookie:cookie}});if(!(await state.json()).shared_local_testing)throw new Error('The standalone admin preview is running. Start npm run dev:local before resetting shared data.');
const reset=await fetch(origin+'/api/preview/reset',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:'{}'});
if(!reset.ok)throw new Error('Local reset failed.');console.log('Shared local data reset. Customer sessions were invalidated. Sign in with a fresh simulated OTP.');
