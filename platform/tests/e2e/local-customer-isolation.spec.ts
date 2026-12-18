import {test,expect} from '@playwright/test';
test('local customer cookies and OTP endpoints never authorize ordinary applications',async({request})=>{
 const cookie='mahimaps_local_customer=fictional-local-session';
 const profile=await request.patch('http://localhost:3000/api/account',{headers:{Origin:'http://localhost:3000',Cookie:cookie},data:{full_name:'Must not be saved',whatsapp:'',country:'Test',notification_method:'email'}});expect([401,403,503]).toContain(profile.status());
 const admin=await request.post('http://localhost:3001/api/manage',{headers:{Origin:'http://localhost:3001',Cookie:cookie},data:{action:'setting',data:{key:'contact',value:{email:'never-written@example.invalid'}}}});expect([401,403,503]).toContain(admin.status());
 const otp=await request.post('http://localhost:3000/api/local-auth/challenge',{headers:{Origin:'http://localhost:3000',Cookie:cookie},data:{contact:'nobody@example.test',mode:'login'}});expect([404,405]).toContain(otp.status());expect(await otp.text()).not.toContain('development_code');
});
