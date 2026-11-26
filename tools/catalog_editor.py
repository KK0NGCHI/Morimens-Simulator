#!/usr/bin/env python3
"""Local catalog editor. No network, DB, account or user save access."""
import argparse
import copy
import datetime as dt
import difflib
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
KINDS = {'character': ('c', 'awakeners'), 'wheel': ('w', 'wheels'), 'key': ('k', None)}
STAT_KEYS = {'CRIT_RATE':'crit','CRIT_DMG':'critDmg','REALM_MASTERY':'mastery','DMG_AMP':'amp','ALIEMUS_REGEN':'aliemus','KEYFLARE_REGEN':'keyflare','SIGIL_YIELD':'sigil','DEATH_RESISTANCE':'resist'}
ID = re.compile(r'^[A-Za-z0-9_-]+$')
EFFECT_KINDS = {'talent','skill','enlighten'}
GAME = Path('data-source/game.json')
TRANS = Path('data-source/translations.json')
PROVENANCE = Path('data-source/local-catalog-edits.json')
OVERRIDES = Path('data-source/public-name-overrides.json')

def read(path):
    return json.loads(path.read_text(encoding='utf-8'))

def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False)+'\n', encoding='utf-8')

def require(ok, msg):
    if not ok: raise ValueError(msg)

def load(root):
    return read(root/GAME), read(root/TRANS)

def items(g): return g['core']+g['masterAdditions']

def find_item(g, uid): return next((i for i in items(g) if i['id']==uid), None)

def record_ids(g, item):
    sid = item.get('sourceId')
    if item['kind']=='character': return {k for k,r in g['records'].items() if r.get('ownerAwakenerId')==sid and r.get('kind') in EFFECT_KINDS}
    if item['kind']=='wheel': return {sid} if sid in g['records'] else set()
    return set()

def export_item(g,t,uid):
    item=find_item(g,uid);require(item and item['kind'] in KINDS,'존재하지 않는 ID')
    sid=item.get('sourceId'); group=KINDS[item['kind']][1]; ids=record_ids(g,item)
    index=next((r for r in g['sourceIndex'][group] if r['id']==sid),None) if group else None
    translations={k:v for k,v in t['entries'].items() if any(k.startswith('/'+rid+'/') for rid in ids|({sid} if sid else set()))}
    return copy.deepcopy({'item':item,'englishName':(index or {}).get('name') or g['englishNames'].get(uid,''), 'sourceIndex':index,'records':{k:g['records'][k] for k in sorted(ids)},'translations':translations,'keyDetails':g['catalog'].get('keyDetails',{}).get(uid) if not group else None,'sourceNote':''})

def new_item(g,kind):
    prefix,group=KINDS[kind]; used={i['id'] for i in items(g)}; n=max([int(i[1:]) for i in used if re.fullmatch(prefix+r'\d+',i)]+[0])+1
    return {'item':{'id':prefix+str(n),'kind':kind,'name':'','img':'',**({'sourceId':''} if group else {})},'englishName':'','sourceIndex':{} if group else None,'records':{},'translations':{},'keyDetails':{'description':'','tags':[]} if not group else None,'sourceNote':''}

def apply_bundle(g,t,b,old_id=None):
    """Pure in-memory upsert; identifiers and existing record/translation keys cannot disappear."""
    g,t=copy.deepcopy(g),copy.deepcopy(t); item=copy.deepcopy(b['item']);uid=item['id'];kind=item['kind'];require(kind in KINDS and ID.fullmatch(uid),'종류 또는 ID 오류')
    require(isinstance(item.get('name'),str) and item['name'].strip(),'한국어 이름 필요');require(isinstance(b.get('englishName'),str) and b['englishName'].strip(),'영문 이름 필요')
    require(isinstance(b.get('sourceNote'),str) and b['sourceNote'].strip(),'수정 출처 또는 사유를 입력하십시오.')
    existing=find_item(g,uid)
    if old_id is not None: require(old_id==uid and existing,'기존 ID 변경 금지')
    else: require(not existing,'신규 ID가 이미 존재합니다. 수정 모드를 사용하십시오.')
    if existing: require(existing['kind']==kind and existing.get('sourceId')==item.get('sourceId'),'종류 및 원본 ID 변경 금지')
    group=KINDS[kind][1]; sid=item.get('sourceId'); idx=copy.deepcopy(b.get('sourceIndex')); rows=copy.deepcopy(b.get('records',{})); trs=b.get('translations',{})
    require(isinstance(rows,dict) and isinstance(trs,dict),'효과 및 번역은 JSON 객체여야 합니다.')
    allowed_old=record_ids(g,existing) if existing else set();require(allowed_old<=rows.keys(),'기존 효과 ID 삭제 금지')
    if group:
        require(isinstance(sid,str) and ID.fullmatch(sid) and isinstance(idx,dict) and idx.get('id')==sid and idx.get('name')==b['englishName'],'원본 ID 및 영문 이름은 sourceIndex와 일치해야 합니다.')
        require(not any(i['id']!=uid and i.get('sourceId')==sid for i in items(g)),'이미 사용 중인 원본 ID')
        indexed=g['sourceIndex'][group]; opposite=g['sourceIndex']['wheels' if group=='awakeners' else 'awakeners'];require(not any(r['id']==sid for r in opposite),'원본 ID 종류 충돌')
        if not existing: require(not any(r['id']==sid for r in indexed),'원본 ID 이미 존재')
        if kind=='character':
            require(idx.get('kind')=='awakener' and idx.get('realm') in ['CHAOS','AEQUOR','CARO','ULTRA'] and idx.get('type') in ['ASSAULT','WARDEN','CHORUS'] and idx.get('rarity') in ['SSR','SR','Genesis'],'각성체 계역/유형/등급 오류')
            item['realm']=idx['realm'].lower()
            require(all(isinstance(idx.get(k),dict) and idx[k] for k in ['baseStatsLv1','statScaling','substatsLv1','substatScaling']),'기초/세부 스탯 및 성장 계수 필요 (확인된 원본 사용)')
            require(isinstance(idx.get('releaseDate'),str),'출시일 필요');dt.date.fromisoformat(idx['releaseDate'])
            require(all(r.get('kind') in EFFECT_KINDS and r.get('ownerAwakenerId')==sid for r in rows.values()),'각성체 효과의 소유자 오류')
            require({r.get('family') for r in rows.values() if r.get('kind')=='talent'} >= {'madness_omen','soulforge_aptitude','gnostic_potential'},'공통 특성 3종 필요')
            require(any(r.get('kind')=='skill' for r in rows.values()),'스킬 자료 필요')
        else:
            require(idx.get('kind')=='wheel' and idx.get('rarity') in ['SSR','SR','R','N'] and idx.get('mainstatKey') in STAT_KEYS,'명륜 등급/주 옵션 오류')
            require(set(rows)=={sid} and rows[sid].get('kind')=='wheel','명륜 효과 레코드 필요')
            for k in ['name','rarity','mainstatKey']:
                require(rows[sid].get(k)==idx[k],f'명륜 효과와 sourceIndex의 {k} 불일치')
            require(any(s['seriesKey']==idx['rarity']+':'+idx['mainstatKey'] for s in g['sourceIndex']['math']['series']),'주 옵션 성장식 없음')
            item['rarity']=idx['rarity'];item['mainStatType']=next(s['name'] for s in g['catalog']['stats'] if s['id']==STAT_KEYS[idx['mainstatKey']])
        if existing: require(any(r['id']==sid for r in indexed),'기존 원본 인덱스 누락')
        g['sourceIndex'][group]=[idx if r['id']==sid else r for r in indexed] if existing else indexed+[idx]
    else:
        require(not sid and idx is None and not rows,'은열쇠는 keyDetails를 사용합니다.')
        detail=b.get('keyDetails');require(isinstance(detail,dict) and isinstance(detail.get('description'),str) and detail['description'].strip(),'은열쇠 효과 설명 필요')
        require(isinstance(detail.get('tags',[]),list) and all(isinstance(v,str) for v in detail.get('tags',[])),'태그 배열 오류')
        g['catalog'].setdefault('keyDetails',{})[uid]=detail
    for rid,r in rows.items():
        require(r.get('id')==rid and isinstance(r.get('name'),str) and r['name'].strip(),'효과 ID 또는 이름 오류')
        require(rid not in g['records'] or rid in allowed_old,'다른 항목의 효과 ID와 충돌')
        g['records'][rid]=r
    related=set(rows)|({sid} if sid else set())
    for path,entry in trs.items():
        require(any(path.startswith('/'+rid+'/') for rid in related) and isinstance(entry,dict) and isinstance(entry.get('english'),str) and isinstance(entry.get('korean'),str),'번역 경로/형식 오류')
        t['entries'][path]=entry
    if sid and '/'+sid+'/name' in t['entries']:
        t['entries']['/'+sid+'/name'].update(english=b['englishName'], korean=item['name'])
    if existing:
        for key in ['core','masterAdditions']:g[key]=[item if i['id']==uid else i for i in g[key]]
    else:g['core'].append(item)
    g['englishNames'][uid]=b['englishName']
    if sid and item.get('img'):g['sourceIcons'][sid]=item['img']
    # Increment only the local catalog version. Original upstream revision remains provenance.
    g['catalog']['version']='local-'+hashlib.sha256(json.dumps([g,t],ensure_ascii=False,sort_keys=True).encode()).hexdigest()[:16]
    return g,t

VALIDATE_JS="""import {readFileSync} from 'node:fs';import {loadPlannerData} from './public/planner/live/data-model.js';const b=await loadPlannerData({base:new URL('https://local.invalid/'),fetcher:async u=>new Response(readFileSync('public/planner/data/'+u.pathname.slice(1)))});console.log('validated '+b.version);"""

def process(root,b,old_id=None,image=None,apply=False):
    root=root.resolve();g,t=load(root); b=copy.deepcopy(b);uid=b['item']['id'];require(ID.fullmatch(uid),'잘못된 ID')
    if image:
        image=Path(image);require(image.suffix.lower() in ['.webp','.png','.jpg','.jpeg'],'이미지는 WebP/PNG/JPEG만 지원');require(image.is_file(),'이미지 파일 없음')
        data=image.read_bytes();require(len(data)<=20*1024*1024,'이미지 20MiB 초과')
        ext=image.suffix.lower();require((ext=='.webp' and data[:4]==b'RIFF' and data[8:12]==b'WEBP') or (ext=='.png' and data[:8]==b'\x89PNG\r\n\x1a\n') or (ext in ['.jpg','.jpeg'] and data[:3]==b'\xff\xd8\xff'),'이미지 형식 불일치')
        b['item']['img']='assets/local-catalog/'+uid+'-'+hashlib.sha256(data).hexdigest()[:12]+ext
    g2,t2=apply_bundle(g,t,b,old_id)
    require(shutil.which('node'),'Node.js 22 이상이 필요합니다 (기존 데이터 빌드/검증용).')
    # Validate in an isolated copy first. No operating assets, DB or private save involved.
    with tempfile.TemporaryDirectory(prefix='morimens-catalog-') as tmp:
        stage=Path(tmp)
        for directory in ['data-source','public/planner','scripts']:
            shutil.copytree(root/directory,stage/directory)
        (stage/'lib').mkdir();shutil.copy2(root/'package.json',stage/'package.json')
        write(stage/GAME,g2);write(stage/TRANS,t2)
        # Explicit name changes retire the older public override, not other overrides.
        old=find_item(g,uid); override_path=stage/OVERRIDES
        if old and old['name']!=b['item']['name'] and override_path.exists():
            snapshot=read(override_path);key=old.get('sourceId') or 'core:'+uid
            if key in snapshot['overrides']:
                del snapshot['overrides'][key];snapshot['revision']+=1;write(override_path,snapshot)
        if image:
            dest=stage/'public/planner'/b['item']['img'];dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(data)
        img=b['item'].get('img')
        if img: require(img.startswith('assets/') and '..' not in Path(img).parts and (stage/'public/planner'/img).is_file(),'원본 이미지 경로 오류')
        elif b['item']['kind']!='key': raise ValueError('각성체/명륜 이미지 필요')
        for cmd in [['node','scripts/build-data.mjs'],['node','scripts/build-catalog-images.mjs'],['node','--input-type=module','-e',VALIDATE_JS]]:
            result=subprocess.run(cmd,cwd=stage,capture_output=True,text=True,encoding='utf-8',timeout=120)
            require(result.returncode==0,'데이터 검증 실패: '+result.stderr[-2500:]);print(result.stdout.strip())
        ledger=read(stage/PROVENANCE) if (stage/PROVENANCE).exists() else []
        ledger.append({'id':uid,'operation':'edit' if old_id else 'add','sourceNote':b['sourceNote'],'at':dt.datetime.now(dt.timezone.utc).isoformat(),'upstreamRevision':g['revision']});write(stage/PROVENANCE,ledger)
        targets=[GAME,TRANS,PROVENANCE,Path('lib/name-catalog.json')]
        if (stage/OVERRIDES).exists():targets.append(OVERRIDES)
        for folder in ['public/planner/data','public/planner/assets/catalog','public/planner/assets/local-catalog']:
            if (stage/folder).exists():targets.extend(p.relative_to(stage) for p in (stage/folder).rglob('*') if p.is_file())
        targets=[p for p in targets if not (root/p).exists() or (root/p).read_bytes()!=(stage/p).read_bytes()]
        manifest=Path('public/planner/data/manifest.json'); targets.sort(key=lambda p:(p==manifest,str(p)))
        if not apply:return {'status':'validated','changes':[str(p) for p in targets]}
        require(load(root)==(g,t),'검증 도중 원본이 바뀌었습니다. 다시 실행하십시오.')
        backup=root/'.catalog-backups'/dt.datetime.now().strftime('%Y%m%d-%H%M%S-%f');backup.mkdir(parents=True)
        created=[]
        for p in targets:
            if (root/p).exists():dest=backup/p;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(root/p,dest)
            else:created.append(str(p))
        write(backup/'changes.json',{'changed':[str(p) for p in targets],'created':created})
        done=[]
        try:
            for p in targets:
                dest=root/p;dest.parent.mkdir(parents=True,exist_ok=True)
                temp=dest.with_name(dest.name+'.catalog-tmp');shutil.copy2(stage/p,temp);os.replace(temp,dest);done.append(p)
        except Exception:
            for p in reversed(done):
                if (backup/p).exists():shutil.copy2(backup/p,root/p)
                else:(root/p).unlink(missing_ok=True)
            raise
        return {'status':'applied','backup':str(backup),'changes':[str(p) for p in targets]}

def git_status(root):
    require(shutil.which('git'),'Git이 설치되어 있지 않습니다.')
    r=subprocess.run(['git','status','--short','--branch'],cwd=root,capture_output=True,text=True,encoding='utf-8',errors='replace',timeout=15)
    require(r.returncode==0,'Git 작업 폴더가 아닙니다: '+r.stderr.strip())
    return r.stdout.strip()

def bundle_diff(old,new):
    def lines(x):return json.dumps(x,ensure_ascii=False,indent=2,sort_keys=True).splitlines(keepends=True)
    return ''.join(difflib.unified_diff(lines(old),lines(new),fromfile='before',tofile='after'))

def gui(root):
    import tkinter as tk
    from tkinter import ttk,filedialog,messagebox
    win=tk.Tk();win.title('Morimens 카탈로그 편집기');win.geometry('1050x740')
    g,t=load(root);active={'id':None,'image':None};kind=tk.StringVar(value='character');q=tk.StringVar();kr=tk.StringVar();en=tk.StringVar();source=tk.StringVar();img=tk.StringVar(value='이미지 변경 없음');status=tk.StringVar(value='항목을 선택하거나 신규 항목을 만드십시오.')
    left=ttk.Frame(win,padding=10);left.pack(side='left',fill='y');right=ttk.Frame(win,padding=10);right.pack(side='right',fill='both',expand=True)
    ttk.Combobox(left,textvariable=kind,values=list(KINDS),state='readonly').pack(fill='x');ttk.Entry(left,textvariable=q).pack(fill='x',pady=5);lst=tk.Listbox(left,width=30,exportselection=False);lst.pack(fill='both',expand=True)
    ids=[]
    def refresh(*_):
        ids.clear();lst.delete(0,'end')
        for i in items(g):
            if i['kind']==kind.get() and q.get().lower() in (i['id']+' '+i['name']).lower():ids.append(i['id']);lst.insert('end',i['id']+' · '+i['name'])
    kind.trace_add('write',refresh);q.trace_add('write',refresh)
    for label,var in [('한국어 이름',kr),('영문 이름',en),('출처 / 수정 사유',source)]:
        row=ttk.Frame(right);row.pack(fill='x',pady=3);ttk.Label(row,text=label,width=17).pack(side='left');ttk.Entry(row,textvariable=var).pack(side='left',fill='x',expand=True)
    def choose_image():
        p=filedialog.askopenfilename(filetypes=[('Image','*.webp *.png *.jpg *.jpeg')]);
        if p:active['image']=p;img.set(Path(p).name)
    ttk.Button(right,text='이미지 선택',command=choose_image).pack(anchor='w');ttk.Label(right,textvariable=img).pack(anchor='w');ttk.Label(right,text='상세 JSON (원본 스탯·스킬·효과·번역 / 기존 ID 수정 금지)').pack(anchor='w',pady=5)
    text=tk.Text(right,wrap='none',undo=True);text.pack(fill='both',expand=True)
    def show(b,uid):
        active.update(id=uid,image=None);img.set('이미지 변경 없음');kr.set(b['item']['name']);en.set(b['englishName']);source.set(b.get('sourceNote',''));text.delete('1.0','end');text.insert('1.0',json.dumps(b,ensure_ascii=False,indent=2));status.set(('수정: '+uid) if uid else '신규 등록 초안')
    def pick(_=None):
        if lst.curselection():uid=ids[lst.curselection()[0]];show(export_item(g,t,uid),uid)
    lst.bind('<<ListboxSelect>>',pick)
    ttk.Button(left,text='신규 항목',command=lambda:show(new_item(g,kind.get()),None)).pack(fill='x',pady=5)
    def bundle():
        b=json.loads(text.get('1.0','end'));b['item']['name']=kr.get();b['englishName']=en.get();b['sourceNote']=source.get();idx=b.get('sourceIndex')
        if idx:idx['name']=en.get()
        if b['item']['kind']=='wheel' and b.get('records',{}).get(b['item'].get('sourceId')):b['records'][b['item']['sourceId']]['name']=en.get()
        return b
    def import_json():
        p=filedialog.askopenfilename(filetypes=[('JSON','*.json')]);
        if p:
            try:
                b=read(Path(p));uid=b['item']['id'];existing=find_item(g,uid);show(b,uid if existing else None)
            except Exception as e:messagebox.showerror('오류',str(e))
    def export_json():
        try:
            b=bundle();p=filedialog.asksaveasfilename(defaultextension='.json',initialfile=b['item']['id']+'.json');
            if p:write(Path(p),b)
        except Exception as e:messagebox.showerror('오류',str(e))
    def run(apply):
        nonlocal g,t
        try:
            b=bundle()
            if apply and not messagebox.askyesno('반영 확인','검증 후 로컬 소스 및 생성 데이터만 갱신합니다. 기존 파일은 백업합니다.'):return
            status.set('로컬 검증 실행 중');win.update_idletasks();r=process(root,b,active['id'],active['image'],apply);status.set(r['status']+' · '+str(len(r['changes']))+'개 파일');messagebox.showinfo('결과',json.dumps(r,ensure_ascii=False,indent=2)[:5000]);
            if apply:g,t=load(root);refresh();show(export_item(g,t,b['item']['id']),b['item']['id'])
        except Exception as e:status.set('실패 (반영되지 않음 또는 복구 확인 필요)');messagebox.showerror('오류',str(e))
    def show_diff():
        try:
            b=bundle();old=export_item(g,t,active['id']) if active['id'] else {}
            dialog=tk.Toplevel(win);dialog.title('변경 비교');dialog.geometry('850x600');out=tk.Text(dialog,wrap='none');out.pack(fill='both',expand=True);out.insert('1.0',bundle_diff(old,b) or '변경 없음');out.config(state='disabled')
        except Exception as e:messagebox.showerror('오류',str(e))
    def show_git():
        try:messagebox.showinfo('Git 상태',git_status(root))
        except Exception as e:messagebox.showerror('Git 상태',str(e))
    bar=ttk.Frame(right);bar.pack(fill='x',pady=6)
    for label,fn in [('JSON 가져오기',import_json),('JSON 내보내기',export_json),('변경 비교',show_diff),('Git 상태',show_git),('검증만',lambda:run(False)),('검증 및 반영',lambda:run(True))]:ttk.Button(bar,text=label,command=fn).pack(side='left',padx=3)
    ttk.Label(right,textvariable=status).pack(anchor='w');refresh();win.mainloop()

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,default=ROOT);sub=p.add_subparsers(dest='action');sub.add_parser('gui');l=sub.add_parser('list');l.add_argument('kind',choices=KINDS);e=sub.add_parser('export');e.add_argument('id');e.add_argument('output',type=Path);n=sub.add_parser('new');n.add_argument('kind',choices=KINDS);n.add_argument('output',type=Path);a=sub.add_parser('import');a.add_argument('bundle',type=Path);a.add_argument('--edit');a.add_argument('--image',type=Path);a.add_argument('--apply',action='store_true');args=p.parse_args();root=args.root.resolve()
    if args.action in [None,'gui']:gui(root);return
    g,t=load(root)
    if args.action=='list':print('\n'.join(i['id']+' '+i['name'] for i in items(g) if i['kind']==args.kind))
    elif args.action=='export':write(args.output,export_item(g,t,args.id))
    elif args.action=='new':write(args.output,new_item(g,args.kind))
    else:print(json.dumps(process(root,read(args.bundle),args.edit,args.image,args.apply),ensure_ascii=False,indent=2))
if __name__=='__main__':main()
