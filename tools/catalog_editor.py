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
KIND_LABELS = {'character': '각성체', 'wheel': '명륜', 'key': '은열쇠'}
LABEL_TO_KIND = {v: k for k, v in KIND_LABELS.items()}
STAT_KEYS = {'CRIT_RATE':'crit','CRIT_DMG':'critDmg','REALM_MASTERY':'mastery','DMG_AMP':'amp','ALIEMUS_REGEN':'aliemus','KEYFLARE_REGEN':'keyflare','SIGIL_YIELD':'sigil','DEATH_RESISTANCE':'resist'}
ID = re.compile(r'^[A-Za-z0-9_-]+$')
EFFECT_KINDS = {'talent','skill','enlighten'}
GAME = Path('data-source/game.json')
TRANS = Path('data-source/translations.json')
PROVENANCE = Path('data-source/local-catalog-edits.json')
OVERRIDES = Path('data-source/public-name-overrides.json')
BACKUPS_DIR = Path('.catalog-backups')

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
    item=find_item(g,uid);require(item and item['kind'] in KINDS,'존재하지 않는 ID입니다.')
    sid=item.get('sourceId'); group=KINDS[item['kind']][1]; ids=record_ids(g,item)
    index=next((r for r in g['sourceIndex'][group] if r['id']==sid),None) if group else None
    translations={k:v for k,v in t['entries'].items() if any(k.startswith('/'+rid+'/') for rid in ids|({sid} if sid else set()))}
    return copy.deepcopy({'item':item,'englishName':(index or {}).get('name') or g['englishNames'].get(uid,''), 'sourceIndex':index,'records':{k:g['records'][k] for k in sorted(ids)},'translations':translations,'keyDetails':g['catalog'].get('keyDetails',{}).get(uid) if not group else None,'sourceNote':''})

def new_item(g,kind):
    prefix,group=KINDS[kind]; used={i['id'] for i in items(g)}; n=max([int(i[1:]) for i in used if re.fullmatch(prefix+r'\d+',i)]+[0])+1
    return {'item':{'id':prefix+str(n),'kind':kind,'name':'','img':'',**({'sourceId':''} if group else {})},'englishName':'','sourceIndex':{} if group else None,'records':{},'translations':{},'keyDetails':{'description':'','tags':[]} if not group else None,'sourceNote':''}

def apply_bundle(g,t,b,old_id=None):
    """Pure in-memory upsert; identifiers and existing record/translation keys cannot disappear."""
    g,t=copy.deepcopy(g),copy.deepcopy(t); item=copy.deepcopy(b['item']);uid=item['id'];kind=item['kind'];require(kind in KINDS and ID.fullmatch(uid),'종류 또는 ID 형식이 올바르지 않습니다.')
    require(isinstance(item.get('name'),str) and item['name'].strip(),'한국어 이름을 입력해 주세요.');require(isinstance(b.get('englishName'),str) and b['englishName'].strip(),'영문 이름을 입력해 주세요.')
    require(isinstance(b.get('sourceNote'),str) and b['sourceNote'].strip(),'출처 또는 수정 사유를 입력해 주세요.')
    existing=find_item(g,uid)
    if old_id is not None: require(old_id==uid and existing,'기존 항목의 ID는 변경할 수 없습니다.')
    else: require(not existing,'이미 존재하는 ID입니다. 수정 모드를 사용해 주세요.')
    if existing: require(existing['kind']==kind and existing.get('sourceId')==item.get('sourceId'),'기존 항목의 종류와 원본 ID는 변경할 수 없습니다.')
    group=KINDS[kind][1]; sid=item.get('sourceId'); idx=copy.deepcopy(b.get('sourceIndex')); rows=copy.deepcopy(b.get('records',{})); trs=b.get('translations',{})
    require(isinstance(rows,dict) and isinstance(trs,dict),'효과 및 번역 데이터는 JSON 객체여야 합니다.')
    allowed_old=record_ids(g,existing) if existing else set();require(allowed_old<=rows.keys(),'기존 효과 ID는 삭제할 수 없습니다.')
    if group:
        require(isinstance(sid,str) and ID.fullmatch(sid) and isinstance(idx,dict) and idx.get('id')==sid and idx.get('name')==b['englishName'],'원본 ID 및 영문 이름은 sourceIndex와 일치해야 합니다.')
        require(not any(i['id']!=uid and i.get('sourceId')==sid for i in items(g)),'이미 다른 항목에서 사용 중인 원본 ID입니다.')
        indexed=g['sourceIndex'][group]; opposite=g['sourceIndex']['wheels' if group=='awakeners' else 'awakeners'];require(not any(r['id']==sid for r in opposite),'원본 ID의 항목 종류가 충돌합니다.')
        if not existing: require(not any(r['id']==sid for r in indexed),'이미 존재하는 원본 ID입니다.')
        if kind=='character':
            require(idx.get('kind')=='awakener' and idx.get('realm') in ['CHAOS','AEQUOR','CARO','ULTRA'] and idx.get('type') in ['ASSAULT','WARDEN','CHORUS'] and idx.get('rarity') in ['SSR','SR','Genesis'],'각성체 계역·유형·등급 값이 올바르지 않습니다.')
            item['realm']=idx['realm'].lower()
            require(all(isinstance(idx.get(k),dict) and idx[k] for k in ['baseStatsLv1','statScaling','substatsLv1','substatScaling']),'기초·세부 스탯 및 성장 계수가 필요합니다. 검증된 원본 데이터를 입력해 주세요.')
            require(isinstance(idx.get('releaseDate'),str),'출시일(YYYY-MM-DD)이 필요합니다.');dt.date.fromisoformat(idx['releaseDate'])
            require(all(r.get('kind') in EFFECT_KINDS and r.get('ownerAwakenerId')==sid for r in rows.values()),'각성체 효과의 소유자 ID가 일치하지 않습니다.')
            require({r.get('family') for r in rows.values() if r.get('kind')=='talent'} >= {'madness_omen','soulforge_aptitude','gnostic_potential'},'공통 특성 3종이 모두 필요합니다.')
            require(any(r.get('kind')=='skill' for r in rows.values()),'스킬 데이터가 필요합니다.')
        else:
            require(idx.get('kind')=='wheel' and idx.get('rarity') in ['SSR','SR','R','N'] and idx.get('mainstatKey') in STAT_KEYS,'명륜 등급 또는 주 옵션 값이 올바르지 않습니다.')
            require(set(rows)=={sid} and rows[sid].get('kind')=='wheel','명륜 효과 레코드가 필요합니다.')
            for k in ['name','rarity','mainstatKey']:
                require(rows[sid].get(k)==idx[k],f'명륜 효과와 sourceIndex의 {k} 값이 일치하지 않습니다.')
            require(any(s['seriesKey']==idx['rarity']+':'+idx['mainstatKey'] for s in g['sourceIndex']['math']['series']),'해당 등급·주 옵션의 성장식 데이터가 없습니다.')
            item['rarity']=idx['rarity'];item['mainStatType']=next(s['name'] for s in g['catalog']['stats'] if s['id']==STAT_KEYS[idx['mainstatKey']])
        if existing: require(any(r['id']==sid for r in indexed),'기존 원본 인덱스 항목을 찾을 수 없습니다.')
        g['sourceIndex'][group]=[idx if r['id']==sid else r for r in indexed] if existing else indexed+[idx]
    else:
        require(not sid and idx is None and not rows,'은열쇠는 sourceIndex/records 대신 keyDetails를 사용합니다.')
        detail=b.get('keyDetails');require(isinstance(detail,dict) and isinstance(detail.get('description'),str) and detail['description'].strip(),'은열쇠 효과 설명을 입력해 주세요.')
        require(isinstance(detail.get('tags',[]),list) and all(isinstance(v,str) for v in detail.get('tags',[])),'태그 목록 형식이 올바르지 않습니다.')
        g['catalog'].setdefault('keyDetails',{})[uid]=detail
    for rid,r in rows.items():
        require(r.get('id')==rid and isinstance(r.get('name'),str) and r['name'].strip(),'효과 ID 또는 이름이 올바르지 않습니다.')
        require(rid not in g['records'] or rid in allowed_old,'다른 항목의 효과 ID와 충돌합니다.')
        g['records'][rid]=r
    related=set(rows)|({sid} if sid else set())
    for path,entry in trs.items():
        require(any(path.startswith('/'+rid+'/') for rid in related) and isinstance(entry,dict) and isinstance(entry.get('english'),str) and isinstance(entry.get('korean'),str),'번역 경로 또는 형식이 올바르지 않습니다.')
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
    root=root.resolve();g,t=load(root); b=copy.deepcopy(b);uid=b['item']['id'];require(ID.fullmatch(uid),'잘못된 ID 형식입니다.')
    if image:
        image=Path(image);require(image.suffix.lower() in ['.webp','.png','.jpg','.jpeg'],'이미지는 WebP, PNG, JPEG 형식만 지원합니다.');require(image.is_file(),'선택한 이미지 파일을 찾을 수 없습니다.')
        data=image.read_bytes();require(len(data)<=20*1024*1024,'이미지 크기는 20MiB를 초과할 수 없습니다.')
        ext=image.suffix.lower();require((ext=='.webp' and data[:4]==b'RIFF' and data[8:12]==b'WEBP') or (ext=='.png' and data[:8]==b'\x89PNG\r\n\x1a\n') or (ext in ['.jpg','.jpeg'] and data[:3]==b'\xff\xd8\xff'),'이미지 파일 시그니처가 확장자와 일치하지 않습니다.')
        b['item']['img']='assets/local-catalog/'+uid+'-'+hashlib.sha256(data).hexdigest()[:12]+ext
    g2,t2=apply_bundle(g,t,b,old_id)
    require(shutil.which('node'),'데이터 빌드 및 검증을 위해 Node.js 22 이상이 필요합니다.')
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
        if img: require(img.startswith('assets/') and '..' not in Path(img).parts and (stage/'public/planner'/img).is_file(),'원본 이미지 경로가 올바르지 않습니다.')
        elif b['item']['kind']!='key': raise ValueError('각성체와 명륜은 이미지가 필요합니다.')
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
        require(load(root)==(g,t),'검증 도중 원본 파일이 변경되었습니다. 다시 시도해 주세요.')
        backup=root/BACKUPS_DIR/dt.datetime.now().strftime('%Y%m%d-%H%M%S-%f');backup.mkdir(parents=True)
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

def list_backups(root):
    root=root.resolve(); base=root/BACKUPS_DIR
    if not base.is_dir(): return []
    entries=[]
    for d in sorted(base.iterdir(), reverse=True):
        meta_file=d/'changes.json'
        if d.is_dir() and meta_file.is_file():
            meta=read(meta_file)
            entries.append({'name':d.name,'changed':len(meta.get('changed',[])),'created':len(meta.get('created',[])),'path':str(d)})
    return entries

def restore_backup(root, backup_name):
    root=root.resolve()
    require(bool(backup_name) and '/' not in backup_name and '\\' not in backup_name and '..' not in backup_name,'잘못된 백업 이름입니다.')
    backup=(root/BACKUPS_DIR/backup_name).resolve()
    require(backup.parent==(root/BACKUPS_DIR).resolve() and (backup/'changes.json').is_file(),'지정한 백업을 찾을 수 없습니다.')
    meta=read(backup/'changes.json')
    restored=[]; removed=[]
    for rel in meta.get('changed',[]):
        rel_path=Path(rel)
        require(not rel_path.is_absolute() and '..' not in rel_path.parts,'백업 메타데이터 경로가 올바르지 않습니다.')
        dest=(root/rel_path).resolve()
        require(root in dest.parents,'허용되지 않은 복구 경로입니다.')
        src=backup/rel_path
        if src.is_file():
            dest.parent.mkdir(parents=True,exist_ok=True)
            temp=dest.with_name(dest.name+'.catalog-tmp');shutil.copy2(src,temp);os.replace(temp,dest)
            restored.append(rel)
    for rel in meta.get('created',[]):
        rel_path=Path(rel)
        require(not rel_path.is_absolute() and '..' not in rel_path.parts,'백업 메타데이터 경로가 올바르지 않습니다.')
        dest=(root/rel_path).resolve()
        require(root in dest.parents,'허용되지 않은 삭제 경로입니다.')
        if dest.exists(): dest.unlink(); removed.append(rel)
    return {'status':'restored','backup':backup_name,'restored':restored,'removed':removed}

def git_status(root):
    require(shutil.which('git'),'Git이 설치되어 있지 않습니다.')
    r=subprocess.run(['git','status','--short','--branch'],cwd=root,capture_output=True,text=True,encoding='utf-8',errors='replace',timeout=15)
    require(r.returncode==0,'Git 작업 폴더가 아닙니다: '+r.stderr.strip())
    return r.stdout.strip()

def git_diff(root):
    require(shutil.which('git'),'Git이 설치되어 있지 않습니다.')
    r=subprocess.run(['git','diff','--stat'],cwd=root,capture_output=True,text=True,encoding='utf-8',errors='replace',timeout=15)
    require(r.returncode==0,'Git 작업 폴더가 아닙니다: '+r.stderr.strip())
    return r.stdout.strip() or '(작업 트리 변경 사항 없음)'

def bundle_diff(old,new):
    def lines(x):return json.dumps(x,ensure_ascii=False,indent=2,sort_keys=True).splitlines(keepends=True)
    return ''.join(difflib.unified_diff(lines(old),lines(new),fromfile='before',tofile='after'))

def gui(root):
    import tkinter as tk
    from tkinter import ttk,filedialog,messagebox
    win=tk.Tk();win.title('Morimens 로컬 카탈로그 편집기');win.geometry('1180x800');win.minsize(920,640)
    g,t=load(root)
    active={'id':None,'image':None,'photo':None}
    kind_label=tk.StringVar(value=KIND_LABELS['character'])
    q=tk.StringVar();count_var=tk.StringVar()
    id_var=tk.StringVar();kr=tk.StringVar();en=tk.StringVar();source=tk.StringVar()
    realm_var=tk.StringVar();type_var=tk.StringVar();rarity_var=tk.StringVar();release_var=tk.StringVar();mainstat_var=tk.StringVar()
    key_desc_var=tk.StringVar();key_tags_var=tk.StringVar()
    img_var=tk.StringVar(value='이미지 변경 없음')
    status=tk.StringVar(value='왼쪽 목록에서 항목을 선택하거나 [신규 항목]을 눌러 시작해 주세요.')

    def cur_kind(): return LABEL_TO_KIND[kind_label.get()]

    paned=ttk.PanedWindow(win,orient='horizontal');paned.pack(fill='both',expand=True,padx=10,pady=10)
    left=ttk.Frame(paned,padding=(0,0,8,0));right=ttk.Frame(paned,padding=(8,0,0,0))
    paned.add(left,weight=1);paned.add(right,weight=4)

    # Left: Kind filter, search, item count, scrollable listbox
    ttk.Label(left,text='항목 종류').pack(anchor='w')
    ttk.Combobox(left,textvariable=kind_label,values=list(KIND_LABELS.values()),state='readonly').pack(fill='x',pady=(2,6))
    ttk.Label(left,text='검색 (ID · 한국어 · 영문)').pack(anchor='w')
    search_entry=ttk.Entry(left,textvariable=q);search_entry.pack(fill='x',pady=(2,4))
    ttk.Label(left,textvariable=count_var,foreground='#596574').pack(anchor='w',pady=(0,4))

    list_frame=ttk.Frame(left);list_frame.pack(fill='both',expand=True)
    list_scroll=ttk.Scrollbar(list_frame,orient='vertical')
    lst=tk.Listbox(list_frame,width=30,exportselection=False,yscrollcommand=list_scroll.set)
    list_scroll.config(command=lst.yview);list_scroll.pack(side='right',fill='y');lst.pack(side='left',fill='both',expand=True)

    ids=[]
    def refresh(*_):
        ids.clear();lst.delete(0,'end');k=cur_kind();needle=q.get().strip().lower()
        for i in items(g):
            if i['kind']!=k: continue
            en_name=g.get('englishNames',{}).get(i['id'],'')
            if needle in (i['id']+' '+i['name']+' '+en_name).lower():
                ids.append(i['id']);lst.insert('end',f"{i['id']} · {i['name']}")
        count_var.set(f'표시 {len(ids)}개')
    kind_label.trace_add('write',refresh);q.trace_add('write',refresh)

    # Right top: Basic fields + Image preview
    top_box=ttk.Frame(right);top_box.pack(fill='x')
    fields_box=ttk.Frame(top_box);fields_box.pack(side='left',fill='x',expand=True)
    preview_box=ttk.LabelFrame(top_box,text='이미지 미리보기',padding=6);preview_box.pack(side='right',padx=(10,0),anchor='n')
    preview_label=ttk.Label(preview_box,text='미리보기 없음',width=16,anchor='center');preview_label.pack()

    def add_row(parent,label,var,readonly=False,values=None):
        row=ttk.Frame(parent);row.pack(fill='x',pady=2)
        ttk.Label(row,text=label,width=16).pack(side='left')
        if values is not None:
            w=ttk.Combobox(row,textvariable=var,values=values,state='readonly')
        else:
            w=ttk.Entry(row,textvariable=var,state='readonly' if readonly else 'normal')
        w.pack(side='left',fill='x',expand=True);return w

    add_row(fields_box,'항목 ID',id_var,readonly=True)
    add_row(fields_box,'한국어 이름',kr)
    add_row(fields_box,'영문 이름',en)
    add_row(fields_box,'출처 / 수정 사유',source)

    # Structured kind-specific fields
    meta_frame=ttk.LabelFrame(right,text='구조화 기본 속성 (JSON 자동 동기화)',padding=6);meta_frame.pack(fill='x',pady=(6,4))
    def rebuild_meta(k):
        for w in meta_frame.winfo_children(): w.destroy()
        if k=='character':
            r1=ttk.Frame(meta_frame);r1.pack(fill='x',pady=2)
            for lbl,v,vals in [('계역',realm_var,['CHAOS','AEQUOR','CARO','ULTRA']),('유형',type_var,['ASSAULT','WARDEN','CHORUS']),('등급',rarity_var,['SSR','SR','Genesis'])]:
                ttk.Label(r1,text=lbl).pack(side='left',padx=(0,4));ttk.Combobox(r1,textvariable=v,values=vals,state='readonly',width=10).pack(side='left',padx=(0,10))
            ttk.Label(r1,text='출시일').pack(side='left',padx=(0,4));ttk.Entry(r1,textvariable=release_var,width=13).pack(side='left')
        elif k=='wheel':
            r1=ttk.Frame(meta_frame);r1.pack(fill='x',pady=2)
            ttk.Label(r1,text='등급').pack(side='left',padx=(0,4));ttk.Combobox(r1,textvariable=rarity_var,values=['SSR','SR','R','N'],state='readonly',width=8).pack(side='left',padx=(0,12))
            ttk.Label(r1,text='주 옵션').pack(side='left',padx=(0,4));ttk.Combobox(r1,textvariable=mainstat_var,values=list(STAT_KEYS.keys()),state='readonly',width=20).pack(side='left')
        else:
            add_row(meta_frame,'은열쇠 설명',key_desc_var)
            add_row(meta_frame,'태그 (쉼표 구분)',key_tags_var)

    def update_preview(path_obj):
        active['photo']=None
        if not path_obj or not Path(path_obj).is_file():
            preview_label.config(image='',text='미리보기 없음');return
        try:
            from PIL import Image,ImageTk
            im=Image.open(path_obj);im.thumbnail((110,110))
            ph=ImageTk.PhotoImage(im);active['photo']=ph;preview_label.config(image=ph,text='')
        except Exception:
            try:
                if Path(path_obj).suffix.lower()=='.png':
                    ph=tk.PhotoImage(file=str(path_obj));active['photo']=ph;preview_label.config(image=ph,text='');return
            except Exception:
                pass
            preview_label.config(image='',text=Path(path_obj).name)

    img_row=ttk.Frame(right);img_row.pack(fill='x',pady=(2,4))
    def choose_image():
        p=filedialog.askopenfilename(filetypes=[('이미지 파일','*.webp *.png *.jpg *.jpeg')])
        if p: active['image']=p;img_var.set(Path(p).name);update_preview(Path(p))
    ttk.Button(img_row,text='이미지 선택',command=choose_image).pack(side='left')
    ttk.Label(img_row,textvariable=img_var).pack(side='left',padx=8)

    # JSON Editor with scrollbars
    ttk.Label(right,text='상세 JSON (원본 스탯·스킬·효과·번역 / 기존 ID 수정 금지)').pack(anchor='w',pady=(4,2))
    json_frame=ttk.Frame(right);json_frame.pack(fill='both',expand=True)
    y_sc=ttk.Scrollbar(json_frame,orient='vertical');x_sc=ttk.Scrollbar(json_frame,orient='horizontal')
    text=tk.Text(json_frame,wrap='none',undo=True,yscrollcommand=y_sc.set,xscrollcommand=x_sc.set)
    y_sc.config(command=text.yview);x_sc.config(command=text.xview)
    y_sc.pack(side='right',fill='y');x_sc.pack(side='bottom',fill='x');text.pack(side='left',fill='both',expand=True)

    def show(b,uid):
        k=b['item']['kind']
        active.update(id=uid,image=None);id_var.set(b['item']['id']);kr.set(b['item']['name']);en.set(b['englishName']);source.set(b.get('sourceNote',''))
        rebuild_meta(k)
        idx=b.get('sourceIndex') or {}
        if k=='character':
            realm_var.set(idx.get('realm','CHAOS'));type_var.set(idx.get('type','ASSAULT'));rarity_var.set(idx.get('rarity','SSR'));release_var.set(idx.get('releaseDate',''))
        elif k=='wheel':
            rarity_var.set(idx.get('rarity','SSR'));mainstat_var.set(idx.get('mainstatKey','CRIT_RATE'))
        else:
            kd=b.get('keyDetails') or {};key_desc_var.set(kd.get('description',''));key_tags_var.set(', '.join(kd.get('tags',[])))
        rel_img=b['item'].get('img','')
        img_var.set(rel_img or '이미지 변경 없음')
        update_preview((root/'public/planner'/rel_img) if rel_img else None)
        text.delete('1.0','end');text.insert('1.0',json.dumps(b,ensure_ascii=False,indent=2))
        status.set((f'수정 중: {uid} ({b["item"]["name"]})') if uid else f'신규 {KIND_LABELS[k]} 등록 초안 ({b["item"]["id"]})')

    def pick(_=None):
        if lst.curselection():uid=ids[lst.curselection()[0]];show(export_item(g,t,uid),uid)
    lst.bind('<<ListboxSelect>>',pick)
    ttk.Button(left,text='＋ 신규 항목',command=lambda:show(new_item(g,cur_kind()),None)).pack(fill='x',pady=(6,0))

    def bundle():
        b=json.loads(text.get('1.0','end'))
        b['item']['name']=kr.get().strip();b['englishName']=en.get().strip();b['sourceNote']=source.get().strip()
        k=b['item']['kind'];idx=b.get('sourceIndex')
        if idx is not None: idx['name']=b['englishName']
        if k=='character' and isinstance(idx,dict):
            if realm_var.get(): idx['realm']=realm_var.get()
            if type_var.get(): idx['type']=type_var.get()
            if rarity_var.get(): idx['rarity']=rarity_var.get()
            if release_var.get().strip(): idx['releaseDate']=release_var.get().strip()
        elif k=='wheel' and isinstance(idx,dict):
            if rarity_var.get(): idx['rarity']=rarity_var.get()
            if mainstat_var.get(): idx['mainstatKey']=mainstat_var.get()
            sid=b['item'].get('sourceId')
            if sid and b.get('records',{}).get(sid):
                b['records'][sid]['name']=b['englishName']
                if rarity_var.get(): b['records'][sid]['rarity']=rarity_var.get()
                if mainstat_var.get(): b['records'][sid]['mainstatKey']=mainstat_var.get()
        elif k=='key':
            b['keyDetails']={'description':key_desc_var.get().strip(),'tags':[x.strip() for x in key_tags_var.get().split(',') if x.strip()]}
        return b

    def format_json():
        try:
            b=bundle();text.delete('1.0','end');text.insert('1.0',json.dumps(b,ensure_ascii=False,indent=2));status.set('JSON 문법 확인 및 정렬 완료')
        except Exception as e: messagebox.showerror('JSON 오류',str(e))

    def import_json():
        p=filedialog.askopenfilename(filetypes=[('JSON','*.json')])
        if p:
            try:
                b=read(Path(p));uid=b['item']['id'];existing=find_item(g,uid);show(b,uid if existing else None)
            except Exception as e:messagebox.showerror('오류',str(e))

    def export_json():
        try:
            b=bundle();p=filedialog.asksaveasfilename(defaultextension='.json',initialfile=b['item']['id']+'.json')
            if p:write(Path(p),b);status.set('JSON 내보내기 완료: '+Path(p).name)
        except Exception as e:messagebox.showerror('오류',str(e))

    def run(apply):
        nonlocal g,t
        try:
            b=bundle()
            if apply and not messagebox.askyesno('반영 확인','로컬 검증을 통과하면 데이터 파일과 생성 자산을 갱신합니다.\n기존 파일은 .catalog-backups 폴더에 자동 백업됩니다. 계속할까요?'):return
            status.set('로컬 검증 실행 중...');win.update_idletasks()
            r=process(root,b,active['id'],active['image'],apply)
            status.set(f"{'반영 완료' if apply else '검증 통과'} · 변경 파일 {len(r['changes'])}개")
            messagebox.showinfo('결과',json.dumps(r,ensure_ascii=False,indent=2)[:5000])
            if apply:g,t=load(root);refresh();show(export_item(g,t,b['item']['id']),b['item']['id'])
        except Exception as e:
            status.set('검증 실패 (원본 파일은 변경되지 않았습니다)')
            messagebox.showerror('오류',str(e))

    def show_diff():
        try:
            b=bundle();old=export_item(g,t,active['id']) if active['id'] else {}
            diff_text=bundle_diff(old,b) or '변경 사항이 없습니다.'
            dialog=tk.Toplevel(win);dialog.title('변경 비교 (Diff)');dialog.geometry('900x620')
            out=tk.Text(dialog,wrap='none');sc=ttk.Scrollbar(dialog,command=out.yview);out.config(yscrollcommand=sc.set)
            sc.pack(side='right',fill='y');out.pack(side='left',fill='both',expand=True)
            out.tag_config('add',foreground='#2a6b48',background='#edf7f1')
            out.tag_config('del',foreground='#a63745',background='#fdf0f2')
            out.tag_config('hdr',foreground='#344c64',font=('TkFixedFont',10,'bold'))
            for line in diff_text.splitlines(keepends=True):
                tag='add' if line.startswith('+') and not line.startswith('+++') else 'del' if line.startswith('-') and not line.startswith('---') else 'hdr' if line.startswith('@@') else None
                out.insert('end',line,tag) if tag else out.insert('end',line)
            out.config(state='disabled')
        except Exception as e:messagebox.showerror('오류',str(e))

    def show_git():
        try:
            dialog=tk.Toplevel(win);dialog.title('Git 상태 및 변경 요약');dialog.geometry('780x520')
            out=tk.Text(dialog,wrap='word');out.pack(fill='both',expand=True,padx=8,pady=8)
            out.insert('1.0',f"[git status]\n{git_status(root)}\n\n[git diff --stat]\n{git_diff(root)}")
            out.config(state='disabled')
        except Exception as e:messagebox.showerror('Git 상태',str(e))

    def show_backups():
        nonlocal g,t
        entries=list_backups(root)
        if not entries: messagebox.showinfo('백업 복구','저장된 로컬 백업이 없습니다.');return
        dialog=tk.Toplevel(win);dialog.title('백업 이력 및 복구');dialog.geometry('620x400')
        lb=tk.Listbox(dialog);lb.pack(fill='both',expand=True,padx=10,pady=10)
        for e in entries: lb.insert('end',f"{e['name']}  (변경 {e['changed']}개 · 신규 {e['created']}개)")
        def do_restore():
            nonlocal g,t
            if not lb.curselection(): return
            chosen=entries[lb.curselection()[0]]['name']
            if not messagebox.askyesno('복구 확인',f"백업 '{chosen}' 시점으로 로컬 파일을 되돌릴까요?"): return
            try:
                res=restore_backup(root,chosen);g,t=load(root);refresh()
                messagebox.showinfo('복구 완료',f"복구 파일 {len(res['restored'])}개, 신규 파일 정리 {len(res['removed'])}개")
                dialog.destroy()
            except Exception as ex: messagebox.showerror('복구 오류',str(ex))
        ttk.Button(dialog,text='선택한 백업으로 복구',command=do_restore).pack(pady=(0,10))

    bar=ttk.Frame(right);bar.pack(fill='x',pady=6)
    for label,fn in [('JSON 정리',format_json),('가져오기',import_json),('내보내기',export_json),('변경 비교',show_diff),('백업 복구',show_backups),('Git 상태',show_git),('검증만',lambda:run(False)),('검증 및 반영',lambda:run(True))]:
        ttk.Button(bar,text=label,command=fn).pack(side='left',padx=2)
    ttk.Label(right,textvariable=status,foreground='#344c64').pack(anchor='w',pady=(2,0))

    win.bind('<Control-f>',lambda _:(search_entry.focus_set(),search_entry.select_range(0,'end')))
    win.bind('<Command-f>',lambda _:(search_entry.focus_set(),search_entry.select_range(0,'end')))
    win.bind('<Control-s>',lambda _:run(False))
    win.bind('<Command-s>',lambda _:run(False))
    refresh();win.mainloop()

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--root',type=Path,default=ROOT);sub=p.add_subparsers(dest='action')
    sub.add_parser('gui')
    l=sub.add_parser('list');l.add_argument('kind',choices=KINDS)
    e=sub.add_parser('export');e.add_argument('id');e.add_argument('output',type=Path)
    n=sub.add_parser('new');n.add_argument('kind',choices=KINDS);n.add_argument('output',type=Path)
    a=sub.add_parser('import');a.add_argument('bundle',type=Path);a.add_argument('--edit');a.add_argument('--image',type=Path);a.add_argument('--apply',action='store_true')
    sub.add_parser('backups')
    r=sub.add_parser('restore');r.add_argument('backup_name')
    args=p.parse_args();root=args.root.resolve()
    if args.action in [None,'gui']:gui(root);return
    if args.action=='backups':print(json.dumps(list_backups(root),ensure_ascii=False,indent=2));return
    if args.action=='restore':print(json.dumps(restore_backup(root,args.backup_name),ensure_ascii=False,indent=2));return
    g,t=load(root)
    if args.action=='list':print('\n'.join(i['id']+' '+i['name'] for i in items(g) if i['kind']==args.kind))
    elif args.action=='export':write(args.output,export_item(g,t,args.id))
    elif args.action=='new':write(args.output,new_item(g,args.kind))
    else:print(json.dumps(process(root,read(args.bundle),args.edit,args.image,args.apply),ensure_ascii=False,indent=2))
if __name__=='__main__':main()
