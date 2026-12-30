"""Visual intake and stock transactions against disposable storage; no real AI."""
import importlib.util
import io
import json
from pathlib import Path
import shutil
import tempfile
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]


class IntakeTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)
        for name in ('app.py','intelligence.py'):shutil.copy(ROOT/name,self.root/name)
        shutil.copytree(ROOT/'static',self.root/'static')
        spec=importlib.util.spec_from_file_location('isolated_intake_'+uuid.uuid4().hex,self.root/'app.py')
        self.module=importlib.util.module_from_spec(spec);spec.loader.exec_module(self.module)
        self.client=TestClient(self.module.app);self.addCleanup(self.client.close)
        self.env=patch.dict(self.module.os.environ,{'GEMINI_API_KEY':'','ANTHROPIC_API_KEY':'test-only','OPENAI_API_KEY':''});self.env.start();self.addCleanup(self.env.stop)
        data=io.BytesIO();Image.new('RGB',(32,24),'green').save(data,format='PNG');self.photo_bytes=data.getvalue()
        self.old_photo=self.upload();self.new_photo=self.upload()
        self.identity={'chip':'ESP32-C3','board':'ESP32-C3 Super Mini','form_factor':'Super Mini','revision':'1','flash':'4 MB'}
        self.saved=self.create({'name':'ESP32-C3 Super Mini','manufacturer':'Maker','model':'ESP32-C3 Super Mini',
            'notes':'Original complete description and warning.','quantity':3,'location':'A-1A.1','image':self.old_photo,
            'catalog_data':json.dumps({'identity':self.identity,'labels':[{'text':'OLD PRINTED LABEL','kind':'manufacturer','photo':self.old_photo}], 'photos':[self.old_photo]})})
        self.ai=patch.object(self.module.intel,'ai_json',new=AsyncMock(side_effect=self.fake_ai));self.mock_ai=self.ai.start();self.addCleanup(self.ai.stop)

    def upload(self):
        response=self.client.post('/api/upload',files={'file':('label.png',self.photo_bytes,'image/png')})
        self.assertEqual(response.status_code,200,response.text);return response.json()['image']

    def create(self,values):
        response=self.client.post('/api/components?allow_similar=true',json=values)
        self.assertEqual(response.status_code,201,response.text);return response.json()

    async def fake_ai(self,system,prompt,model,images=(),audit=None):
        intel=self.module.intel
        if model is intel.IntakeIdentification:
            return intel.IntakeIdentification(name='ESP32-C3 Super Mini',category='Microcontroller Boards',manufacturer='Maker',model='ESP32-C3 Super Mini',
                notes='New visible details and warning.',identity=intel.Identity(**self.identity),
                labels=[intel.PrintedLabel(text='NEW PRINTED LABEL',photo_index=0)],candidates=[self.saved['inventory_number']],confidence='high'), 'claude'
        candidates=json.loads(prompt)['candidates']
        return intel.MatchFindings(matches=[intel.MatchFinding(inventory_number=c['inventory_number'],classification='exact',confidence='high',
            reason='Matching board layout, package and visible model markings.',existing_identity=intel.Identity(**json.loads(c['catalog_data']).get('identity',self.identity)),
            existing_labels=[intel.PrintedLabel(text='OLD VISIBLE BOARD LABEL',photo_index=0)] if c['image'] else [],
            merged_description='A clear combined description. Original complete description and warning. New visible details and warning.') for c in candidates]),'claude'

    def review(self,**changes):
        draft={'name':'ESP32-C3 Super Mini','model':'ESP32-C3 Super Mini','manufacturer':'Maker','notes':'Incoming original wording.','quantity':2,'location':'A-1A.1','image':self.new_photo}
        draft.update(changes)
        body={'review_id':uuid.uuid4().hex,'draft':draft,'photos':[self.new_photo]}
        response=self.client.post('/api/intake/reviews',json=body)
        self.assertEqual(response.status_code,200,response.text)
        return response.json(),body

    def merge_body(self,review):
        body={'target_id':self.saved['id'],'incoming':review['draft']}
        response=self.client.post('/api/intake/reviews/'+review['review_id']+'/merge-preview',json=body)
        self.assertEqual(response.status_code,200,response.text)
        return {**body,'expected_target_fingerprint':response.json()['target_fingerprint'],'approved':True},response.json()

    def current(self):
        return next(c for c in self.client.get('/api/components').json() if c['id']==self.saved['id'])

    def test_high_confidence_gemini_identification_enriches_saved_item_without_changing_stock(self):
        payload={'provider':'gemini','confidence':'high','auto_enrich_eligible':True,
            'independent_review':{'provider':'claude','confidence':'medium','corroborates':True},
            'name':'Replacement name','category':'Other',
            'manufacturer':'Replacement maker','model':'Replacement model',
            'notes':'New visible details and warning.',
            'identity':{**self.identity,'function':'temperature sensing','board':'Replacement board'},
            'labels':[{'text':'OLD PRINTED LABEL','photo_index':0,'kind':'manufacturer'},
                      {'text':'NEW PRINTED LABEL','photo_index':0,'kind':'board'}],
            'photos':[self.new_photo]}
        response=self.client.post('/api/components/'+self.saved['id']+'/identify-enrichment',json=payload)
        self.assertEqual(response.status_code,200,response.text)
        result=response.json();metadata=json.loads(result['catalog_data'])
        self.assertEqual(result['name'],self.saved['name'])
        self.assertEqual(result['manufacturer'],self.saved['manufacturer'])
        self.assertEqual(result['model'],self.saved['model'])
        self.assertEqual(result['quantity'],self.saved['quantity'])
        self.assertEqual(result['image'],self.saved['image'])
        self.assertIn('Original complete description and warning.',result['notes'])
        self.assertIn('New visible details and warning.',result['notes'])
        self.assertEqual(metadata['identity']['board'],self.identity['board'])
        self.assertEqual(metadata['identity']['function'],'temperature sensing')
        self.assertEqual([label['text'] for label in metadata['labels']],['OLD PRINTED LABEL','NEW PRINTED LABEL'])
        self.assertEqual(metadata['photos'],[self.old_photo,self.new_photo])

    def test_non_gemini_or_non_high_identification_cannot_auto_enrich(self):
        for provider,confidence in [('gemini','medium'),('claude','high'),('gemini','high')]:
            response=self.client.post('/api/components/'+self.saved['id']+'/identify-enrichment',json={
                'provider':provider,'confidence':confidence,'auto_enrich_eligible':False,
                'independent_review':{'provider':'claude','confidence':'high','corroborates':True},
                'name':'Replacement','labels':[]})
            self.assertEqual(response.status_code,422 if provider=='claude' else 409)
            self.assertEqual(self.current()['notes'],self.saved['notes'])

    def test_exact_preview_adds_quantity_once_and_preserves_all_originals(self):
        review,_=self.review();self.assertTrue(review['matches'][0]['can_merge'])
        body,preview=self.merge_body(review)
        self.assertEqual((preview['before'],preview['added'],preview['after']),(3,2,5))
        url='/api/intake/reviews/'+review['review_id']+'/merge'
        response=self.client.post(url,json=body);self.assertEqual(response.status_code,200,response.text)
        current=response.json()['component'];meta=json.loads(current['catalog_data'])
        self.assertEqual(current['quantity'],5);self.assertEqual(current['inventory_number'],self.saved['inventory_number'])
        self.assertEqual(current['created_at'],self.saved['created_at']);self.assertEqual(current['image'],self.old_photo)
        self.assertIn(self.old_photo,meta['photos']);self.assertIn(self.new_photo,meta['photos'])
        self.assertTrue({'OLD PRINTED LABEL','NEW PRINTED LABEL','OLD VISIBLE BOARD LABEL'}.issubset({l['text'] for l in meta['labels']}))
        self.assertIn('combined description',current['notes'])
        history=self.client.get('/api/components/'+current['id']+'/merge-history').json()
        self.assertEqual(history[0]['before']['notes'],self.saved['notes'])
        self.assertEqual(history[0]['incoming']['notes'],'Incoming original wording.')
        retry=self.client.post(url,json=body);self.assertEqual(retry.status_code,200,retry.text)
        self.assertTrue(retry.json()['already_applied']);self.assertEqual(self.current()['quantity'],5)
        self.assertEqual(len(self.client.get('/api/components').json()),1)
        with self.module.db() as con:
            self.assertEqual(con.execute('SELECT COUNT(*) FROM inventory_numbers').fetchone()[0],1)
            self.assertEqual(con.execute('SELECT COUNT(*) FROM merge_events').fetchone()[0],1)
        for path in (self.old_photo,self.new_photo):self.assertEqual(self.client.get(path).content,self.photo_bytes)

    def test_concurrent_merge_confirmations_add_one_arrival(self):
        review,_=self.review();body,_=self.merge_body(review);url='/api/intake/reviews/'+review['review_id']+'/merge'
        with ThreadPoolExecutor(max_workers=2) as pool:responses=list(pool.map(lambda _:self.client.post(url,json=body),range(2)))
        self.assertEqual([r.status_code for r in responses],[200,200])
        self.assertEqual(self.current()['quantity'],5)

    def test_related_c3_form_factor_never_merges_even_if_ai_says_exact(self):
        self.client.put('/api/components/'+self.saved['id'],params={'allow_similar':True},json={**self.saved,'name':'ESP32-C3 DevKit','model':'ESP32-C3 DevKitM-1','catalog_data':json.dumps({'identity':{**self.identity,'board':'ESP32-C3 DevKitM-1','form_factor':'DevKit'}})})
        review,_=self.review();finding=review['matches'][0]
        self.assertEqual(finding['classification'],'related');self.assertFalse(finding['can_merge'])
        response=self.client.post('/api/intake/reviews/'+review['review_id']+'/merge-preview',json={'target_id':self.saved['id'],'incoming':review['draft']})
        self.assertEqual(response.status_code,409);self.assertEqual(self.current()['quantity'],3)

    def test_c5_and_c6_are_excluded_before_visual_matching(self):
        self.identity={'chip':'ESP32-C5','board':'ESP32-C5 DevKit','form_factor':'DevKit'}
        self.client.put('/api/components/'+self.saved['id'],params={'allow_similar':True},json={**self.saved,'name':'ESP32-C6 DevKit','model':'ESP32-C6','catalog_data':json.dumps({'identity':{'chip':'ESP32-C6','form_factor':'DevKit'}})})
        review,_=self.review(name='ESP32-C5 DevKit',model='ESP32-C5')
        self.assertEqual(review['matches'],[]);self.assertEqual(len(review['excluded']),1)
        self.assertEqual(self.mock_ai.await_count,1)
        self.assertFalse(self.module.component_similarity({'name':'ESP32-C5 DevKit','model':'ESP32'}, {'name':'ESP32-C6 DevKit','model':'ESP32'})[0])

    def test_stale_target_and_changed_incoming_identity_are_rejected(self):
        review,_=self.review();body,_=self.merge_body(review)
        changed={**body,'incoming':{**body['incoming'],'model':'ESP32-C6'}}
        self.assertEqual(self.client.post('/api/intake/reviews/'+review['review_id']+'/merge',json=changed).status_code,409)
        self.client.put('/api/components/'+self.saved['id'],json={**self.saved,'quantity':8})
        self.assertEqual(self.client.post('/api/intake/reviews/'+review['review_id']+'/merge',json=body).status_code,409)
        self.assertEqual(self.current()['quantity'],8)

    def test_different_bin_requires_explicit_destination_confirmation(self):
        review,_=self.review(location='B-2');body,preview=self.merge_body(review)
        self.assertTrue(preview['move_required']);self.assertEqual(preview['location'],'A-1A.1')
        url='/api/intake/reviews/'+review['review_id']+'/merge'
        self.assertEqual(self.client.post(url,json=body).status_code,409)
        response=self.client.post(url,json={**body,'destination_confirmed':True})
        self.assertEqual(response.status_code,200,response.text);self.assertEqual(response.json()['component']['location'],'A-1A.1')
        history=self.client.get('/api/components/'+self.saved['id']+'/merge-history').json()
        self.assertEqual(history[0]['incoming']['location'],'B-2')

    def test_review_idempotency_does_not_repeat_paid_analysis(self):
        review,body=self.review();count=self.mock_ai.await_count
        retry=self.client.post('/api/intake/reviews',json=body)
        self.assertEqual(retry.status_code,200);self.assertEqual(self.mock_ai.await_count,count)
        self.assertEqual(self.client.get('/api/intake/reviews/'+review['review_id']).json()['status'],'complete')
        body['draft']['model']='Changed';self.assertEqual(self.client.post('/api/intake/reviews',json=body).status_code,409)

    def test_failed_ai_does_not_mutate_inventory_or_discard_photos(self):
        self.mock_ai.side_effect=ValueError('Mocked provider failure')
        response=self.client.post('/api/intake/reviews',json={'review_id':uuid.uuid4().hex,'draft':{'name':'Board'},'photos':[self.new_photo]})
        self.assertEqual(response.status_code,502);self.assertEqual(self.current(),self.saved)
        self.assertEqual(self.client.get(self.new_photo).content,self.photo_bytes)

    def test_merge_requires_approval_and_cannot_add_zero_units(self):
        review,_=self.review();body,_=self.merge_body(review);url='/api/intake/reviews/'+review['review_id']+'/merge'
        self.assertEqual(self.client.post(url,json={**body,'approved':False}).status_code,422)
        self.assertEqual(self.client.post(url,json={**body,'incoming':{**body['incoming'],'quantity':0}}).status_code,422)
        self.assertEqual(self.current()['quantity'],3)

    def test_reference_data_survives_older_client_edit(self):
        response=self.client.put('/api/components/'+self.saved['id'],json={'name':self.saved['name'],'model':self.saved['model'],'manufacturer':'Maker','quantity':4})
        self.assertEqual(response.status_code,200,response.text)
        self.assertEqual(json.loads(response.json()['catalog_data']),json.loads(self.saved['catalog_data']))

    def test_lidar_display_is_excluded_before_paid_visual_comparison(self):
        self.client.put('/api/components/'+self.saved['id'],params={'allow_similar':True},json={**self.saved,
            'name':'TFT LCD display module ST7735','model':'DISPLAY-A','catalog_data':json.dumps({'identity':{'chip':'ST7789','function':'color LCD display','interfaces':'SPI'}})})
        self.identity={'function':'LiDAR distance sensing','form_factor':'cylindrical rotating head','interfaces':'5-wire cable'}
        original=self.fake_ai
        async def identify(system,prompt,model,images=(),audit=None):
            if model is self.module.intel.IntakeIdentification:
                return self.module.intel.IntakeIdentification(name='Robot vacuum LiDAR assembly',identity=self.module.intel.Identity(**self.identity),candidates=[]),'claude'
            return await original(system,prompt,model,images,audit)
        self.mock_ai.side_effect=identify
        review,_=self.review(name='Robot vacuum LiDAR assembly',model='',manufacturer='',notes='')
        self.assertEqual(review['matches'],[]);self.assertEqual(review['visually_reviewed'],0)
        self.assertEqual(self.mock_ai.await_count,1);self.assertEqual(self.current()['quantity'],3)

    def test_saved_bad_verdict_is_corrected_read_only_and_cannot_merge(self):
        self.client.put('/api/components/'+self.saved['id'],params={'allow_similar':True},json={**self.saved,'name':'TFT LCD display ST7735','model':'DISPLAY-A',
            'catalog_data':json.dumps({'identity':{'chip':'ST7789','function':'color LCD display','interfaces':'SPI'}})})
        target=self.current();review_id=uuid.uuid4().hex
        result={'draft':{'name':'Robot vacuum LiDAR assembly','model':'','quantity':1,'image':self.new_photo,
            'catalog_data':json.dumps({'identity':{'function':'LiDAR distance sensor','interfaces':'five wires'}})},
            'matches':[{'inventory_number':target['inventory_number'],'classification':'related','confidence':'high','reason':'Different components.',
                'differences':[],'missing_evidence':[],'existing_identity':{},'can_merge':True,'component':target,
                'provider_findings':[{'provider':'claude','status':'ok','classification':'different','confidence':'high','reason':'A distance sensor and a display are different.'},
                                     {'provider':'openai','status':'error','error':'ValidationError'}]}],
            'catalog_scanned':1,'visually_reviewed':1,'source_component_id':''}
        encoded=json.dumps(result)
        with self.module.db() as con:con.execute('INSERT INTO intake_reviews (id,created_at,status,request_json,result_json) VALUES (?,?,?,?,?)',(review_id,self.module.now(),'complete','{}',encoded))
        count=self.mock_ai.await_count
        view=self.client.get('/api/intake/reviews/'+review_id).json()
        self.assertEqual(view['matches'],[]);self.assertEqual(view['rejected'][0]['classification'],'different')
        self.assertEqual(view['rejected'][0]['confidence'],'unknown');self.assertFalse(view['rejected'][0]['can_merge'])
        latest=self.client.get('/api/intake/reviews/latest').json();self.assertEqual(latest['review_id'],review_id)
        self.assertEqual(latest['matches'],[]);self.assertEqual(self.mock_ai.await_count,count)
        for action in ('merge-preview','merge'):
            response=self.client.post('/api/intake/reviews/'+review_id+'/'+action,json={'target_id':target['id'],'incoming':result['draft'],'approved':True})
            self.assertEqual(response.status_code,409,response.text)
        with self.module.db() as con:self.assertEqual(con.execute('SELECT result_json FROM intake_reviews WHERE id=?',(review_id,)).fetchone()[0],encoded)
        self.assertEqual(self.current(),target)

    def test_failed_peer_cannot_be_upgraded_by_form_factor_rule(self):
        self.client.put('/api/components/'+self.saved['id'],params={'allow_similar':True},json={**self.saved,'name':'ESP32-C3 DevKit','model':'C3-DEVKIT',
            'catalog_data':json.dumps({'identity':{**self.identity,'board':'C3-DEVKIT','form_factor':'DevKit'}})})
        intel=self.module.intel
        async def reply(provider,system,prompt,model,images=(),**kwargs):
            if provider=='openai':return {},intel.MatchFindings.model_validate({'private_input':'MUST-NOT-APPEAR-IN-DIAGNOSTICS'})
            return {},intel.MatchFindings(matches=[intel.MatchFinding(inventory_number=self.saved['inventory_number'],classification='related',confidence='high',reason='Same C3 chip, different boards.')])
        with patch.dict(self.module.os.environ,{'OPENAI_API_KEY':'test-only'}),patch.object(intel,'provider_request',new=AsyncMock(side_effect=reply)):
            review,_=self.review()
        self.assertEqual(review['matches'],[]);self.assertEqual(len(review['unresolved']),1)
        finding=review['unresolved'][0]
        self.assertEqual(finding['confidence'],'unknown');self.assertFalse(finding['can_merge']);self.assertFalse(finding['review_complete'])
        failure=next(p for p in finding['provider_findings'] if p['provider']=='openai')
        self.assertIn('invalid comparison response',failure['message']);self.assertEqual(failure['validation_fields'][0]['field'],'matches')
        logs=(self.root/'data/logs/ai-identification.jsonl').read_text()
        self.assertNotIn('MUST-NOT-APPEAR-IN-DIAGNOSTICS',logs);self.assertEqual(self.current()['quantity'],3)

    def test_provider_different_verdict_is_not_promoted_to_related(self):
        original=self.fake_ai
        async def reply(system,prompt,model,images=(),audit=None):
            value,provider=await original(system,prompt,model,images,audit)
            if model is self.module.intel.MatchFindings:
                for match in value.matches:match.classification='different'
            return value,provider
        self.mock_ai.side_effect=reply
        review,_=self.review()
        self.assertEqual(review['matches'],[]);self.assertEqual(review['rejected'][0]['classification'],'different')
        self.assertFalse(review['rejected'][0]['can_merge']);self.assertEqual(self.current()['quantity'],3)

    def test_medium_confidence_related_result_is_not_listed_as_a_match(self):
        original=self.fake_ai
        async def reply(system,prompt,model,images=(),audit=None):
            value,provider=await original(system,prompt,model,images,audit)
            if model is self.module.intel.MatchFindings:
                for match in value.matches:match.classification='related';match.confidence='medium'
            return value,provider
        self.mock_ai.side_effect=reply
        review,_=self.review()
        self.assertEqual(review['matches'],[]);self.assertEqual(len(review['unresolved']),1)
        self.assertEqual(review['unresolved'][0]['confidence'],'unknown');self.assertFalse(review['unresolved'][0]['can_merge'])
        self.assertEqual(self.current()['quantity'],3)

    def test_relationship_cache_keeps_category_evidence_and_invalidates_on_change(self):
        first=self.create({'name':'Unidentified module','category':'Display Modules'})
        second=self.create({'name':'Unidentified module','category':'Distance Sensors'})
        links=self.client.get('/api/components/relationships').json()
        self.assertNotIn(second['id'],[c['id'] for c in links[first['id']]])
        self.client.put('/api/components/'+second['id'],params={'allow_similar':True},json={**second,'category':'Display Modules'})
        links=self.client.get('/api/components/relationships').json()
        self.assertIn(second['id'],[c['id'] for c in links[first['id']]])

    def test_arrival_saved_separately_cannot_later_be_merged_or_recovered_as_new(self):
        review,_=self.review()
        with self.module.db() as con:original=con.execute('SELECT result_json FROM intake_reviews WHERE id=?',(review['review_id'],)).fetchone()[0]
        created=self.create(review['draft'])
        recovered=self.client.get('/api/intake/reviews/latest').json()
        self.assertEqual(recovered['status'],'saved');self.assertEqual(recovered['saved_component_id'],created['id'])
        self.assertTrue(all(not finding['can_merge'] for finding in recovered['findings']))
        for action in ('merge-preview','merge'):
            response=self.client.post('/api/intake/reviews/'+review['review_id']+'/'+action,json={'target_id':self.saved['id'],'incoming':review['draft'],'approved':True})
            self.assertEqual(response.status_code,409,response.text)
        self.assertEqual(self.current()['quantity'],3)
        with self.module.db() as con:self.assertEqual(con.execute('SELECT result_json FROM intake_reviews WHERE id=?',(review['review_id'],)).fetchone()[0],original)
        self.assertEqual(self.client.post('/api/components?allow_similar=true',json=review['draft']).status_code,409)
        new_review,_=self.review()
        self.assertNotEqual(new_review['review_id'],review['review_id'])
        self.assertEqual(self.client.get('/api/intake/reviews/'+new_review['review_id']).json()['status'],'complete')
        self.assertTrue(any(f['can_merge'] for f in new_review['matches']))

    def test_concurrent_separate_save_and_merge_count_the_arrival_once(self):
        review,_=self.review();body,_=self.merge_body(review)
        with ThreadPoolExecutor(max_workers=2) as pool:
            separate=pool.submit(lambda:self.client.post('/api/components?allow_similar=true',json=review['draft']))
            merged=pool.submit(lambda:self.client.post('/api/intake/reviews/'+review['review_id']+'/merge',json=body))
            responses=[separate.result(),merged.result()]
        self.assertIn([r.status_code for r in responses],([201,409],[409,200]))
        self.assertEqual(sum(c['quantity'] for c in self.client.get('/api/components').json()),5)
        self.assertEqual(self.client.post('/api/components?allow_similar=true',json=review['draft']).status_code,409)


if __name__=='__main__':unittest.main()
