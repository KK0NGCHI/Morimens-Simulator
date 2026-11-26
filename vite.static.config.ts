import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {resolve} from 'node:path';
export default defineConfig({root:resolve('static'),base:process.env.PAGES_BASE||'/',plugins:[react()],publicDir:resolve('.static-public'),build:{outDir:resolve('dist-static'),emptyOutDir:true},server:{fs:{allow:[resolve('.')]}}});
