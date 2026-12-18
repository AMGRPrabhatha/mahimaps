'use client';
import { useState } from 'react';
import { manage } from './editor';
export function Documents({ id, vehicle = false, documents }: {
    id: string;
    vehicle?: boolean;
    documents: Record<string, unknown>[];
}) { const [message, setMessage] = useState(''); return <section className="admin-form"><h2>Private verification documents</h2>{documents.map(doc => <p key={String(doc.id)}>{String(doc.document_type)} · expires {String(doc.expires_on || 'not specified')} <button className="text-button" onClick={async () => { const r = await fetch('/api/media?' + new URLSearchParams({ bucket: 'driver-documents', path: String(doc.path) })); const p = await r.json(); if (r.ok)
    window.open(p.url, '_blank', 'noopener,noreferrer');
else
    setMessage(p.error); }}>Open secure document</button></p>)}<form onSubmit={async (e) => { e.preventDefault(); try {
    const data = new FormData(e.currentTarget);
    data.set('bucket', 'driver-documents');
    const r = await fetch('/api/media', { method: 'POST', body: data }), p = await r.json();
    if (!r.ok)
        throw new Error(p.error);
    await manage('document', { path: p.path, document_type: String(data.get('document_type')), expires_on: String(data.get('expires_on')) || null, vehicle }, { id });
    location.reload();
}
catch (e) {
    setMessage(e instanceof Error ? e.message : 'Upload failed');
} }}><label>Document type<input name="document_type" required/></label><label>Expiry date<input name="expires_on" type="date"/></label><label>PDF or image, up to 4 MB<input name="file" type="file" required accept="application/pdf,image/jpeg,image/png"/></label><button className="button secondary">Upload private document</button></form><p role="status">{message}</p></section>; }
