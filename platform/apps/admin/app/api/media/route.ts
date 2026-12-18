import {prepareUpload,scanDocument} from '@mahimaps/core/uploads.ts';
import { z } from 'zod';
import { admin, sameOrigin, privileged, failure, AppError } from '@mahimaps/core/server.ts';
export async function POST(r: Request) { try {
    await sameOrigin(r);
    const session = await admin();
    const form = await r.formData(), bucket = z.enum(['website-media', 'driver-documents', 'payment-evidence']).parse(form.get('bucket'));
    const allowed = bucket === 'website-media' ? ['owner', 'content'] : bucket === 'driver-documents' ? ['owner', 'operations'] : ['owner', 'finance'];
    if (!allowed.includes(session.role))
        throw new AppError('Permission denied', 403);
    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0 || file.size > 4 * 1024 * 1024)
        throw new AppError('File is missing or too large');
    const title=bucket==='website-media'?z.string().trim().min(1).max(200).parse(form.get('title')):'',alt=bucket==='website-media'?z.string().trim().min(1).max(500).parse(form.get('alt')):'';
    const prepared=await prepareUpload(new Uint8Array(await file.arrayBuffer()),file.type,bucket);if(bucket!=='website-media')await scanDocument(prepared.bytes,prepared.mime);
    const mime=prepared.mime,path=`${session.user.id}/${crypto.randomUUID()}.${prepared.extension}`;
    const service = privileged();
    const { error } = await service.storage.from(bucket).upload(path, prepared.bytes, { contentType: mime, upsert: false });
    if (error)
        throw new AppError('Upload failed');
    if (bucket === 'website-media') {
        const { data: { publicUrl: url } } = service.storage.from(bucket).getPublicUrl(path);
        const { data, error } = await session.client.rpc('manage_record', { entity: 'media_assets', p: { path, url, title, alt, caption: '', category: String(form.get('category') || 'other'), bytes: prepared.bytes.length, published: false }, record_uuid: null });
        if (error) {
            await service.storage.from(bucket).remove([path]);
            throw error;
        }
        const variants:Record<string,string>={};for(const[name,buffer]of [['thumbnail',prepared.thumbnail],['medium',prepared.medium]]as const){if(!buffer)continue;const variantPath=path.replace(/\.webp$/,`-${name}.webp`);const uploaded=await service.storage.from(bucket).upload(variantPath,buffer,{contentType:'image/webp',upsert:false});if(uploaded.error)throw new AppError('Image saved, but generating storage variants failed. Please retry from Media Library.',503);variants[name]=service.storage.from(bucket).getPublicUrl(variantPath).data.publicUrl;}const{error:variantError}=await session.client.rpc('record_media_variants',{asset:data,p:variants});if(variantError)throw variantError;
        return Response.json({ id: data, path, url,variants });
    }
    return Response.json({ path, bucket });
}
catch (e) {
    return failure(e);
} }
export async function GET(r: Request) { try {
    const url = new URL(r.url);
    const bucket = z.enum(['driver-documents', 'payment-evidence']).parse(url.searchParams.get('bucket'));
    await admin(bucket === 'driver-documents' ? ['owner', 'operations'] : ['owner', 'finance']);
    const path = z.string().min(1).max(500).parse(url.searchParams.get('path'));
    const { data, error } = await privileged().storage.from(bucket).createSignedUrl(path, 60);
    if (error)
        throw error;
    return Response.json({ url: data.signedUrl },{headers:{'Cache-Control':'private, no-store'}});
}
catch (e) {
    return failure(e);
} }
export async function DELETE(r:Request){try{await sameOrigin(r);const{client}=await admin(['owner','content']);const p=z.object({id:z.uuid()}).parse(await r.json());const{data:asset}=await client.from('media_assets').select('variants').eq('id',p.id).single();const{data,error}=await client.rpc('archive_media',{asset:p.id});if(error)throw new AppError(error.message,409);if(!data.stored)return Response.json({message:'Image archived. Preserved legacy source files are retained.'});const{error:removeError}=await privileged().storage.from('website-media').remove([data.path,...Object.values(asset?.variants||{}).map(v=>{const url=new URL(String(v));return decodeURIComponent(url.pathname.split('/website-media/')[1]||'')}).filter(path=>path.startsWith(data.path.slice(0,data.path.lastIndexOf('/'))+'/'))]);if(removeError)throw new AppError('The image is archived but storage deletion failed. You can retry safely.',503);return Response.json({message:'Unused stored file removed; audit metadata retained.'})}catch(e){return failure(e)}}
