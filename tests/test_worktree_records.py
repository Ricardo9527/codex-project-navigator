from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import sqlite3
import unittest

from content_pages import resource_path
import project_records as records
import test_full_workflow


class WorktreeRecordsTests(unittest.TestCase):
    def setUp(self):
        self.flow=test_full_workflow.FullWorkflowTests()
        self.flow.setUp()
        self.addCleanup(self.flow.tearDown)
        self.flow.seed()
        self.fixture=self.flow.fixture
        self.hub=self.flow.hub
        self.project=self.flow.p
        (Path(self.project['path'])/'preview.txt').write_text('primary')
        records.git(self.project,'add','.')
        records.git(self.project,'commit','-m','initial')
        self.flow.complete(records.prepare_batch(self.hub.data_dir,self.project,self.hub.all_threads()))
        self.trees={}
        for branch in ['feature-a','feature-b']:
            path=self.fixture.root/branch
            records.git(self.project,'worktree','add','-b',branch,str(path))
            self.trees[branch]=path
            with sqlite3.connect(self.fixture.source) as db:
                db.execute('INSERT INTO threads SELECT ?,name,title,?,updated_at,archived,?,preview,NULL,agent_role,agent_path,thread_source,rollout_path FROM threads WHERE id=?',(branch,str(path),branch,'t'))
        self.fixture.original=self.fixture.source.read_bytes()

    def test_two_checkouts_same_card_and_filename_survive_removal(self):
        sha=None
        forms={}
        primary=records.git(self.project,'branch','--show-current').stdout.strip()
        scope=self.hub.dispatch('prepareDailyRecord',{'projectId':'a','threadId':'t','cardId':'camera'})
        self.hub.dispatch('saveDailyRecord',{'projectId':'a','scopeId':scope['scopeId'],'threadCoverage':'unchanged',
                           'updates':[{'cardId':'camera','files':[{'path':'preview.txt','sourceReason':'primary version'}]}]})
        for branch,path in self.trees.items():
            out=path/'preview.txt'
            out.write_text(branch)
            if branch=='feature-a':
                git_project={'path':str(path)}
                records.git(git_project,'add','preview.txt')
                records.git(git_project,'commit','-m','work only on feature a')
                sha=records.git(git_project,'rev-parse','HEAD').stdout.strip()
            self.assertEqual(self.hub.owner(path),self.project['id'])
            form=self.hub.dispatch('prepareDailyRecord',{'projectId':'a','threadId':branch,'cardId':'camera'})
            self.assertEqual(form['worktreePath'],str(path.resolve()))
            forms[branch]={'projectId':'a','scopeId':form['scopeId'],'threadCoverage':'unchanged',
                           'commits':[sha] if branch=='feature-a' else [],
                           'updates':[{'cardId':'camera','files':[{'path':'preview.txt','sourceReason':'selected'}]}]}
        with ThreadPoolExecutor(2) as pool:
            results=list(pool.map(lambda f:self.hub.dispatch('saveDailyRecord',f),forms.values()))
        self.assertTrue(all(r['saved'] for r in results))
        r=self.flow.record()
        self.assertEqual(r['reviewedCommits'][sha],['camera'])
        self.assertEqual(r['cards'][0]['commitSources'],[{'sha':sha,'branch':'feature-a','root':str(self.trees['feature-a'].resolve())}])
        self.assertTrue(self.hub.dispatch('saveDailyRecord',forms['feature-a'])['replayed'])
        files=[f for f in r['cards'][0]['resources'] if f['label']=='preview']
        self.assertEqual(len(files),3)
        pending=records.changes(self.hub.data_dir,self.project,[])['worktrees']
        self.assertNotIn(sha,str(pending))
        self.assertEqual(pending,[])
        for branch,path in self.trees.items():
            self.assertFalse(any(r['label']=='preview' for r in json.loads((path/'.project-library/record.json').read_text())['cards'][0]['resources']))
            records.git(self.project,'worktree','remove','--force',str(path))
        records.git(self.project,'merge','--ff-only','feature-a')
        self.assertNotIn(sha,records.changes(self.hub.data_dir,self.project,[])['commits'])
        for f in files:
            source=f['origin']['worktree']
            if source['branch']==primary:
                self.assertEqual(resource_path(self.project,f,r).read_text(),'primary')
                continue
            self.assertEqual(resource_path(self.project,f,r).read_text(),source['branch'])
            self.assertEqual(source.get('commit'),sha if source['branch']=='feature-a' else None)
            self.assertEqual(source['status'],'committed' if source['branch']=='feature-a' else 'uncommitted')

    def test_manual_batch_freezes_branch_delta_and_legacy_record(self):
        tree=self.trees['feature-a']
        other={'path':str(tree)}
        (tree/'new.txt').write_text('before')
        records.git(other,'add','new.txt');records.git(other,'commit','-m','feature only')
        path=tree/'.project-library/record.json'
        old=json.loads(path.read_text());old['cards'][0]['summary']='legacy branch description'
        path.write_text(json.dumps(old))
        batch=records.prepare_batch(self.hub.data_dir,self.project,[])
        item=batch['worktrees'][0]
        self.assertIn('feature only',str(item['commits']))
        self.assertIn('summary',str(item['legacyRecord']['changes']))
        (tree/'new.txt').write_text('after prepare')
        rev=records.revision(records.record_path(self.project))
        def finish(revision,reviews):
            return records.checkpoint(self.hub.data_dir,self.project,revision,'review linked trees',batch['head'],
                                      batch_id=batch['batchId'],complete=True,legacy_reviews=reviews)
        with self.assertRaisesRegex(ValueError,'legacyReviews'):
            finish(rev,{})
        merged=self.flow.record();merged['cards'][0]['summary']=old['cards'][0]['summary']
        saved=records.save(self.project,merged,rev)
        finish(saved['revision'],{item['legacyRecord']['digest']:'已合并支线说明'})
        next_batch=records.prepare_batch(self.hub.data_dir,self.project,[])
        self.assertEqual(next_batch['worktrees'][0]['commits'],[])
        self.assertIn('new.txt',next_batch['worktrees'][0]['workingTree'])
        self.assertIsNone(next_batch['worktrees'][0]['legacyRecord'])
