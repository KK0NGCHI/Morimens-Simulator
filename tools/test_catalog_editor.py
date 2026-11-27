import copy, tempfile, unittest, shutil
from pathlib import Path
import catalog_editor as c

class CatalogTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls): cls.g,cls.t=c.load(c.ROOT)
    def bundle(self,uid):
        b=c.export_item(self.g,self.t,uid);b['sourceNote']='test fixture only';return b
    def test_existing_edit_and_id_protection(self):
        for uid in ['c1','w1','k1']:
            b=self.bundle(uid);b['item']['name']='TEST';g,t=c.apply_bundle(self.g,self.t,b,uid);self.assertEqual(c.find_item(g,uid)['name'],'TEST');self.assertNotEqual(c.find_item(self.g,uid)['name'],'TEST')
            b['item']['id']='different';self.assertRaises(ValueError,c.apply_bundle,self.g,self.t,b,uid)
    def test_new_three_kinds(self):
        for uid in ['c1','w1','k1']:
            b=self.bundle(uid);kind=b['item']['kind'];new=c.new_item(self.g,kind)['item']['id'];b['item']['id']=new
            if kind!='key':
                old=b['item']['sourceId'];sid=old+'-test-fixture';b['item']['sourceId']=sid;b['sourceIndex']['id']=sid
                def replace(s):
                    for old_id in b['records']:s=s.replace(old_id,old_id+'-test-fixture')
                    if kind=='character':s=s.replace(old,sid)
                    return s
                rows={}
                for rid,r in b['records'].items():
                    r=copy.deepcopy(r);r['id']=rid+'-test-fixture'
                    if kind=='character':r['ownerAwakenerId']=sid
                    for u in r.get('upgrades',[]):u['upgraderId']=replace(u['upgraderId'])
                    rows[r['id']]=r
                b['records']=rows;b['translations']={}
            g,t=c.apply_bundle(self.g,self.t,b);self.assertEqual(len(c.items(g)),len(c.items(self.g))+1);self.assertEqual(c.find_item(g,new)['kind'],kind)
    def test_no_effect_deletion(self):
        b=self.bundle('c1');b['records'].pop(next(iter(b['records'])));self.assertRaises(ValueError,c.apply_bundle,self.g,self.t,b,'c1')
    def test_invalid_wheel_option(self):
        b=self.bundle('w1');b['sourceIndex']['mainstatKey']='FAKE';self.assertRaises(ValueError,c.apply_bundle,self.g,self.t,b,'w1')
    def test_apply_and_restore_on_isolated_project(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            for folder in ['data-source','public/planner','scripts','lib']:shutil.copytree(c.ROOT/folder,root/folder)
            shutil.copy2(c.ROOT/'package.json',root/'package.json')
            b=self.bundle('k1');orig_name=b['item']['name'];b['item']['name']='TEST';old=(root/c.GAME).read_bytes()
            r=c.process(root,b,'k1',apply=False);self.assertEqual((root/c.GAME).read_bytes(),old);self.assertEqual(r['status'],'validated')
            r=c.process(root,b,'k1',apply=True);self.assertEqual(r['status'],'applied');self.assertEqual((Path(r['backup'])/c.GAME).read_bytes(),old);self.assertEqual(c.find_item(c.load(root)[0],'k1')['name'],'TEST')
            backups=c.list_backups(root);self.assertEqual(len(backups),1)
            restored=c.restore_backup(root,backups[0]['name']);self.assertEqual(restored['status'],'restored')
            self.assertEqual(c.find_item(c.load(root)[0],'k1')['name'],orig_name)
    def test_bundle_diff_and_invalid_restore(self):
        a=self.bundle('k1');b=copy.deepcopy(a);b['item']['name']='RENAMED'
        diff=c.bundle_diff(a,b);self.assertIn('RENAMED',diff)
        self.assertRaises(ValueError,c.restore_backup,c.ROOT,'../etc')
if __name__=='__main__':unittest.main()
