// Only the guarded shared-preview server adapter uses this projection.
import {isDeepStrictEqual} from 'node:util';
import {previewCmsRows} from '../admin-preview/cms-fixtures.mjs';

const seeds=new Map(Object.entries(previewCmsRows()).map(([table,rows])=>[table,new Map(rows.map(row=>[row.id,row]))]));
const internal=new Set(['id','created_at','updated_at','public']);
const fields=row=>Object.fromEntries(Object.entries(row).filter(([key])=>!internal.has(key)));

function publicRow(table,initial,row){
 if(!row||typeof row!=='object')return row;
 const seed=initial.get(row.id);
 if(!seed)return row;
 if(table==='site_settings'){
  if(!row.value||typeof row.value!=='object'||Array.isArray(row.value))return row;
  // Saving one edited field on a pre-filled sample form must not publish all its placeholder fields.
  const value=Object.fromEntries(Object.entries(row.value).filter(([key,item])=>!isDeepStrictEqual(item,seed.value[key])));
  return Object.keys(value).length?{...row,value}:null;
 }
 return isDeepStrictEqual(fields(row),fields(seed))?null:row;
}

export function projectSharedPublicCms(table,result){
 const initial=seeds.get(table);
 if(!initial||!result||result.error)return result;
 const project=row=>publicRow(table,initial,row);
 return {...result,data:Array.isArray(result.data)?result.data.map(project).filter(row=>row!==null):project(result.data)};
}
