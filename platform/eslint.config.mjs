import next from 'eslint-config-next/core-web-vitals';
import ts from 'eslint-config-next/typescript';
const config=[...next,...ts,{ignores:['**/.next-local-testing/**','**/.next/**','**/node_modules/**','**/next-env.d.ts']},{settings:{next:{rootDir:['apps/customer/','apps/admin/']}},rules:{'@next/next/no-img-element':'off','@next/next/no-html-link-for-pages':'off','react-hooks/set-state-in-effect':'off','@next/next/no-location-assign-relative-destination':'off'}}];
export default config;
