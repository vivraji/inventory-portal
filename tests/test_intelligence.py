"""Identity and evidence contracts, with provider HTTP and web retrieval mocked."""
import base64
import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import AsyncMock, patch

import httpx
from PIL import Image
import intelligence as intel


class IdentityTests(unittest.TestCase):
    def record(self,name,model='',**identity):
        return {'name':name,'model':model,'catalog_data':json.dumps({'identity':identity})}

    def test_chip_variants_never_collapse_even_with_same_generic_model(self):
        for left,right in [('ESP32-C5','ESP32-C6'),('ESP32-S2','ESP32-S3'),('RP2040','RP2350')]:
            with self.subTest(left=left,right=right):
                self.assertEqual(intel.relation_guard(self.record(left,'ESP32'),self.record(right,'ESP32'))[0],'different')
        self.assertEqual(intel.relation_guard(self.record('Board',module='ESP32-C5WROOM-1'),self.record('Board',module='ESP32-C6WROOM-1'))[0],'different')

    def test_same_chip_different_form_factor_or_memory_is_related(self):
        self.assertEqual(intel.relation_guard(self.record('ESP32-C3 DevKit'),self.record('ESP32-C3 Mini'))[0],'related')
        self.assertEqual(intel.relation_guard(self.record('ESP32-C3',flash='4 MB'),self.record('ESP32-C3',flash='8 MB'))[0],'related')
        self.assertEqual(intel.relation_guard(self.record('ESP32-C3',psram='none'),self.record('ESP32-C3',psram='8 MB'))[0],'related')
        self.assertEqual(intel.relation_guard(self.record('Capacitor',electrical_rating='100uF 16V'),self.record('Capacitor',electrical_rating='100uF 25V'))[0],'related')
        self.assertEqual(intel.relation_guard(self.record('Board',flash='4 MB',revision='v1.0'),self.record('Board',flash='4MB',revision='1.0'))[0],'')

    def test_conflicting_identity_is_uncertain_and_generic_chip_is_not_exact_anchor(self):
        self.assertEqual(intel.relation_guard(self.record('ESP32-C3 DevKit','ESP32-C3 Super Mini'),self.record('ESP32-C3 Mini'))[0],'uncertain')
        self.assertFalse(intel.exact_anchor(self.record('Board','ESP32-C3'),self.record('Board','ESP32-C3'),{}))

    def test_vision_preparation_preserves_original_bytes_and_orientation(self):
        with tempfile.TemporaryDirectory() as temp:
            folder=Path(temp);raw=io.BytesIO();image=Image.new('RGB',(80,40),'red');exif=image.getexif();exif[274]=6
            image.save(raw,format='JPEG',exif=exif);path=folder/'label.jpg';path.write_bytes(raw.getvalue());before=hashlib.sha256(path.read_bytes()).hexdigest()
            prepared=intel.vision_image(folder,'/uploads/label.jpg')
            with Image.open(io.BytesIO(base64.b64decode(prepared['data']))) as result:self.assertEqual(result.size,(40,80))
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(),before)
            with self.assertRaises(ValueError):intel.photo_file(folder,'/uploads/../secret')
            link=folder/'link.jpg';link.symlink_to(path)
            with self.assertRaises(ValueError):intel.photo_file(folder,'/uploads/link.jpg')

    def test_reference_url_rejects_private_or_executable_destinations(self):
        for url in ('javascript:alert(1)','http://github.com/a/b','https://127.0.0.1/a','https://board.local/a','https://u:p@github.com/a','https://github.com:8000/a'):
            self.assertEqual(intel.safe_source(url),'',url)
        self.assertEqual(intel.safe_source('https://github.com/vendor/project#readme'),'https://github.com/vendor/project')


class ResearchTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.env=patch.dict(intel.os.environ,{'ANTHROPIC_API_KEY':'test-only','OPENAI_API_KEY':''});self.env.start();self.addCleanup(self.env.stop)
        self.raw={'stop_reason':'end_turn','content':[{'type':'web_search_tool_result','content':[
            {'type':'web_search_result','url':'https://github.com/example/board-project','title':'Project README'},
            {'type':'web_search_result','url':'https://vendor.example/board','title':'Board documentation'}]}]}
        self.sources=intel.cited_sources(self.raw,'claude')
        self.cases=intel.UseCases(summary='Practical sourced applications.',use_cases=[intel.UseCase(title='Environmental monitor',description='Use the board to report measurements over Wi-Fi.',requirements='A compatible sensor and safe power supply.',limitations='Check the exact pinout and logic levels.',compatibility='adaptation_required',source_ids=[self.sources[0]['id']])])

    async def test_research_uses_only_retrieved_citations_and_retains_requirements(self):
        with patch.object(intel,'provider_request',new=AsyncMock(return_value=(self.raw,'Retrieved project evidence.'))) as search,patch.object(intel,'ai_json',new=AsyncMock(return_value=(self.cases,'claude'))):
            result=await intel.research_uses({'name':'ESP32-C3 Super Mini','model':'ESP32-C3'})
        self.assertTrue(search.call_args.kwargs['search'])
        self.assertEqual(result['sources'][0]['kind'],'github');self.assertIn(self.sources[0]['url'],result['use_case'])
        self.assertIn('compatible sensor',result['use_case']);self.assertEqual(result['use_cases'][0]['compatibility'],'adaptation_required')

    async def test_search_error_or_uncited_generated_reference_is_rejected(self):
        with patch.object(intel,'provider_request',new=AsyncMock(return_value=({'content':[{'type':'web_search_tool_result','content':{'type':'web_search_tool_result_error','error_code':'unavailable'}}]},'No sources'))):
            with self.assertRaises(ValueError):await intel.research_uses({'name':'Board'})
        self.cases.use_cases[0].source_ids=['invented-source']
        with patch.object(intel,'provider_request',new=AsyncMock(return_value=(self.raw,'Evidence'))),patch.object(intel,'ai_json',new=AsyncMock(return_value=(self.cases,'claude'))):
            with self.assertRaises(ValueError):await intel.research_uses({'name':'Board'})

    async def test_fabricated_urls_inside_description_are_rejected(self):
        self.cases.use_cases[0].description='See https://fabricated.example/unretrieved-project'
        with patch.object(intel,'provider_request',new=AsyncMock(return_value=(self.raw,'Evidence'))),patch.object(intel,'ai_json',new=AsyncMock(return_value=(self.cases,'claude'))):
            with self.assertRaises(ValueError):await intel.research_uses({'name':'Board'})

    async def test_independent_disagreement_disables_exact_classification(self):
        match=intel.MatchFinding(inventory_number='INV-000001',classification='exact',confidence='high',reason='Same board.',merged_description='Board description.')
        other=match.model_copy(update={'classification':'related'})
        async def reply(provider,*args,**kwargs):return {},intel.MatchFindings(matches=[match if provider=='claude' else other])
        with patch.dict(intel.os.environ,{'OPENAI_API_KEY':'test-only'}),patch.object(intel,'provider_request',new=AsyncMock(side_effect=reply)):
            result,provider,opinions=await intel.compare_json('system','{}',[])
        self.assertEqual(result.matches[0].classification,'uncertain');self.assertEqual(len(opinions['INV-000001']),2)
        self.assertEqual(provider,'claude + openai')

    async def test_fabricated_urls_in_research_summary_are_rejected(self):
        for field in ('summary', 'uncertainty'):
            with self.subTest(field=field):
                cases=self.cases.model_copy(deep=True)
                setattr(cases,field,'See https://fabricated.example/unretrieved-project')
                with patch.object(intel,'provider_request',new=AsyncMock(return_value=(self.raw,'Evidence'))),patch.object(intel,'ai_json',new=AsyncMock(return_value=(cases,'claude'))):
                    with self.assertRaises(ValueError):await intel.research_uses({'name':'Board'})

    async def test_native_search_and_structured_vision_http_contracts(self):
        original=httpx.AsyncClient;seen=[]
        def handler(request):
            body=json.loads(request.content);seen.append((str(request.url),body))
            if str(request.url).endswith('/responses'):
                self.assertEqual(body['tools'],[{'type':'web_search'}]);self.assertEqual(body['tool_choice'],'required');self.assertFalse(body['store'])
                return httpx.Response(200,json={'status':'completed','output':[{'type':'message','content':[{'type':'output_text','text':'Evidence','annotations':[{'type':'url_citation','url':self.sources[0]['url'],'title':'Project'}]}]}]})
            self.assertIn('output_config',body);self.assertEqual(body['messages'][0]['content'][1]['type'],'image')
            return httpx.Response(200,json={'stop_reason':'end_turn','content':[{'type':'text','text':self.cases.model_dump_json()}]})
        def client(**kwargs):return original(transport=httpx.MockTransport(handler),**kwargs)
        with patch.object(intel.httpx,'AsyncClient',side_effect=client),patch.dict(intel.os.environ,{'OPENAI_API_KEY':'test-only'}):
            _,structured=await intel.provider_request('claude','sys','prompt',intel.UseCases,[{'path':'/uploads/test.png','media_type':'image/png','data':'dGVzdA=='}])
            raw,text=await intel.provider_request('openai','sys','Search',search=True)
        self.assertEqual(structured.use_cases[0].title,'Environmental monitor');self.assertEqual(text,'Evidence')
        self.assertTrue(intel.cited_sources(raw,'openai'));self.assertEqual(len(seen),2)


if __name__=='__main__':unittest.main()
