import {describe,expect,it} from 'vitest';
import {createPreviewStore} from '../dev/admin-preview/store.mjs';
import {projectSharedPublicCms} from '../dev/local-testing/public-cms.mjs';
import {modules} from '../packages/core/src/modules';

describe('shared preview public CMS defaults',()=>{
 it('keeps untouched teaching content, media and settings out of the customer response without changing the store',()=>{
  const store=createPreviewStore(modules);
  for(const table of ['content_entries','media_assets','site_settings']){
   const rows=store.tables[table],original=structuredClone(rows);
   expect(rows.length).toBeGreaterThan(0);
   expect(projectSharedPublicCms(table,{data:rows,error:null}).data).toEqual([]);
   expect(store.tables[table]).toEqual(original);
  }
 });
 it('keeps explicitly edited sample content and new authored content in the shared publisher',()=>{
  const store=createPreviewStore(modules);
  const sample=store.tables.content_entries.find((row:{kind:string})=>row.kind==='destination');
  const edited={...sample,title:'An intentionally edited destination'};
  const authored={...sample,id:'6b3ca539-3e98-4ab5-809a-4a2ad66835b0',slug:'new-travel-page'};
  expect(projectSharedPublicCms('content_entries',{data:[sample,edited,authored],error:null}).data).toEqual([edited,authored]);
 });
 it('keeps only intentional changes from pre-filled homepage and contact settings',()=>{
  const store=createPreviewStore(modules);
  const home=store.tables.site_settings.find((row:{key:string})=>row.key==='homepage');
  expect(projectSharedPublicCms('site_settings',{data:{...home,public:true},error:null}).data).toBeNull();
  expect(projectSharedPublicCms('site_settings',{data:{...home,value:{...home.value,title:'My authored homepage'}},error:null}).data.value).toEqual({title:'My authored homepage'});
  expect(home.value.title).toBe('Sample preview homepage');
 });
 it('does not transform account or booking responses',()=>{
  const result={data:[{id:'local-customer'}],error:null};
  expect(projectSharedPublicCms('profiles',result)).toBe(result);
  expect(projectSharedPublicCms('ride_requests',result)).toBe(result);
 });
});
