import {test,expect} from '@playwright/test';
test('local preview cookies and endpoints never authorize the real admin application',async({request})=>{
 const response=await request.post('http://localhost:3001/api/manage',{headers:{Origin:'http://localhost:3001',Cookie:'mahimaps_local_preview=fictional-local-session'},data:{action:'setting',data:{key:'contact',value:{email:'never-written@example.invalid'}}}});
 expect([401,403,503]).toContain(response.status());
 const unavailable=await request.get('http://localhost:3001/api/preview/state');expect(unavailable.headers()['content-type']).not.toContain('application/json');const body=await unavailable.text();expect(body).toMatch(/404|not found|NEXT_HTTP_ERROR_FALLBACK/i);expect(body).not.toContain('DEMO-REQ-001');
});
