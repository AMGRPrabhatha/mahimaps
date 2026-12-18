'use client';
export function Export({ rows, name }: {
    rows: Record<string, unknown>[];
    name: string;
}) { function csv() { if (!rows.length)
    return; const columns = Object.keys(rows[0]); const escape = (v: unknown) => { const raw = typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''); return '"' + (/^[=+@\-\t\r]/.test(raw) ? "'" : '') + raw.replaceAll('"', '""') + '"'; }; const blob = new Blob([[columns.map(escape).join(','), ...rows.map(r => columns.map(k => escape(r[k])).join(','))].join('\r\n')], { type: 'text/csv;charset=utf-8' }); const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name + '.csv'; a.click(); URL.revokeObjectURL(url); } return <button className="button secondary small" onClick={csv}>Export this page</button>; }
export function PrintManifest() { return <button className="button secondary small" onClick={() => window.print()}>Print private manifest</button>; }
