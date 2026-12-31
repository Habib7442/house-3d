import fs from 'node:fs';
import { defineConfig } from 'vite';
import { brand, whatsappLink } from './src/brand.js';

// Puts the brand from src/brand.js into the pages, so it shows before any script has loaded
const text = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function brandPages() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL, site = (brand.site || (host ? `https://${host}` : '')).replace(/\/$/, '');
  const pin = () => fs.readFileSync(new URL(`./public${brand.logo}`, import.meta.url), 'utf8').trim();
  const values = {
    name: text(brand.name), link: text(brand.link), logo: text(brand.logo), navy: brand.colors.navy, gradient: brand.colors.gradient.join(','), button: text(brand.button), whatsapp: text(whatsappLink),
    title: text(brand.title), description: text(brand.description), preview: text(site + brand.preview), site: text(site || '/'), phoneIcon: text(brand.phoneIcon),
  };
  return {
    name: 'brand-pages',
    transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/\{\{(\w+)\}\}/g, (all, k) => (k === 'pin' ? pin().replace('<svg ', '<svg aria-hidden="true" ') : values[k] ?? all)) },
  };
}

export default defineConfig({
  plugins: [brandPages()],
  build: {
    chunkSizeWarningLimit: 900, // three.js is one large library
    rollupOptions: { input: ['index.html', 'plan.html'] },
  },
});
