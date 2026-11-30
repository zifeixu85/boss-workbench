import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
const repo = fileURLToPath(new URL('../../', import.meta.url))
export function runCards(t, code) {
  const app = mkdtempSync(join(tmpdir(), 'wb-home-cards-'))
  t.after(() => rmSync(app, {recursive:true,force:true}))
  for (const file of ['src','shared','tsconfig.app.json','package.json']) cpSync(join(repo,'template',file),join(app,file),{recursive:true})
  for (const id of ['pa','xhs']) cpSync(join(repo,'modules',id,'files/src/features',id),join(app,'src/features',id),{recursive:true})
  symlinkSync(join(repo,'template/node_modules'),join(app,'node_modules'),'junction')
  cpSync(join(repo,'tests/fixtures/home-cards-data.mjs'),join(app,'data.mjs'))
  cpSync(join(repo,'references/check-home-cards.js'),join(app,'check-home-cards.js'))
  const r = spawnSync(process.execPath,['--import','tsx','--input-type=module','-e',code],{cwd:app,encoding:'utf8',timeout:30000,env:{...process.env,TSX_TSCONFIG_PATH:'tsconfig.app.json'}})
  assert.equal(r.status,0,r.stdout+r.stderr+(r.error?.message ?? '')+(r.signal ?? ''))
}
export const prelude = `
import React from 'react';
import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {Panel,HomeCards} from './src/components/page.tsx';
import {overview,changes,long,cardData,xhs} from './data.mjs';
const client=new QueryClient({defaultOptions:{queries:{retry:false,staleTime:Infinity,gcTime:Infinity}}});
const h=React.createElement;
const render=(component,home=true)=>renderToStaticMarkup(h(QueryClientProvider,{client},h(MemoryRouter,{initialEntries:['/?embed=1']},home?h(HomeCards,null,component):component)));
const occurrences=(html,text)=>html.split(text).length-1;
const safe=(html)=>{assert.match(html,/data-slot="panel"[^>]*overflow-hidden/);assert.match(html,/data-slot="panel-body"[^>]*tabindex="0"[^>]*min-h-0[^>]*overflow-auto/);assert.match(html,/data-slot="panel-header"[^>]*shrink-0/);};
`
export const fixture = (file) => readFileSync(new URL(file, import.meta.url),'utf8')
