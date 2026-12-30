// Browser workflows against static fixtures; inventory and paid AI are mocked.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,webkit}=require('playwright');
const root=path.resolve(__dirname,'..','static');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGMImXCCJMQwqmFUw/DVAAAVcawQr3EqRwAAAABJRU5ErkJggg==','base64');

async function fixture(engine,classification='exact'){
 const server=http.createServer(async(req,res)=>{const uri=new URL(req.url,'http://localhost').pathname;const file=uri==='/'?path.join(root,'index.html'):path.resolve(root,'.'+uri.replace(/^\/static/,''));if(!file.startsWith(root+path.sep)){res.writeHead(404).end();return}try{res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[path.extname(file)]||'application/octet-stream'});res.end(await fs.readFile(file))}catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await engine.launch({headless:true});const page=await browser.newPage({viewport:{width:390,height:844}});
 const identity={chip:'ESP32-C3',board:'ESP32-C3 Super Mini',form_factor:'Super Mini'};
 let saved={id:'old',inventory_number:'INV-000001',name:'ESP32-C3 Super Mini',category:'Microcontroller Boards',manufacturer:'Maker',model:'ESP32-C3 Super Mini',notes:'Original description.',quantity:3,min_quantity:1,location:'A-1A.1',image:'/uploads/old.png',image_back:'',use_case:'Owner-written use case.',catalog_data:JSON.stringify({identity,photos:['/uploads/old.png'],labels:[{text:'ORIGINAL LABEL',photo:'/uploads/old.png'}]})};
 let records=[saved],reviews={},upload=0,mergeCalls=0,researchCalls=0,identifyEnrichment=null;
 if(classification==='different')saved=records[0]={...saved,name:'TFT LCD display module',model:'DISPLAY-A',catalog_data:JSON.stringify({identity:{function:'color LCD display',interfaces:'SPI'}})};
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/uploads/**',route=>route.fulfill({contentType:'image/png',body:png}));
 await page.route('**/api/**',async route=>{
  const request=route.request(),url=new URL(request.url()),uri=url.pathname,method=request.method();
  const body=method!=='GET'&&(request.headers()['content-type']||'').includes('application/json')?request.postDataJSON():{};
  const send=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  if(uri==='/api/events')return route.fulfill({contentType:'text/event-stream',body:'retry: 3000\n\n'});
  if(uri==='/api/upload')return send({image:'/uploads/identified.png'});
  if(uri==='/api/identify')return send({provider:'gemini',confidence:'high',auto_enrich_eligible:true,
   independent_review:{provider:'claude',confidence:'medium',corroborates:true},name:'Different suggested name',category:'Other',
   manufacturer:'Different maker',model:'Different model',notes:'Fresh visible markings.',identity:{chip:'ESP32-C3',function:'temperature sensing'},
   labels:[{text:'NEW EXACT LABEL',kind:'manufacturer',photo_index:0}],uncertainty:'',diagnostic_id:'identify-test'});
  if(uri.endsWith('/identify-enrichment')){identifyEnrichment=body;return send(saved)}
  if(uri==='/api/build')return send({build_number:5});
  if(uri==='/api/stats')return send({types:records.length,units:records.reduce((s,c)=>s+c.quantity,0),low_stock:0,categories:['Microcontroller Boards'],locations:records.map(c=>c.location)});
  if(uri==='/api/components/relationships')return send({});
  if(uri==='/api/intake/reviews/latest')return send(Object.values(reviews).at(-1)||{detail:'No saved review'},Object.keys(reviews).length?200:404);
  if(uri.startsWith('/api/intake/reviews/')&&method==='GET')return send(reviews[uri.split('/').at(-1)]||{});
  if(uri==='/api/upload')return send({image:'/uploads/incoming-'+(++upload)+'.png'});
  if(uri==='/api/components/similar')return send({matches:[]});
  if(uri==='/api/components'&&method==='GET')return send(records);
  if(uri==='/api/components'&&method==='POST'){
   const added={...body,id:'new',inventory_number:'INV-000002'};records.push(added);return send(added,201);
  }
  if(uri==='/api/intake/reviews'){
   const draft={...body.draft,name:'ESP32-C3 Super Mini',category:'Microcontroller Boards',manufacturer:'Maker',model:'ESP32-C3 Super Mini',notes:'Incoming description.'};
   if(classification==='different'){draft.name='Robot vacuum LiDAR assembly';draft.category='Distance Sensors';draft.model=''}
   const metadata=JSON.parse(draft.catalog_data);metadata.identity=identity;metadata.labels=[{text:'NEW LABEL <img src=x onerror=window.pwn=1>',photo:body.photos[0],source:'ai_transcription'}];metadata.photos=body.photos;draft.catalog_data=JSON.stringify(metadata);
   const incomplete=['different','uncertain'].includes(classification);
   const finding={classification,confidence:incomplete?'unknown':'high',can_merge:classification==='exact',reason:classification==='exact'?'Same board and visible labels.':classification==='different'?'A LiDAR distance sensor and an LCD display have different functions.':classification==='uncertain'?'A reviewer failed; no relationship has been confirmed.':'Same C3 chip, different form factor.',differences:classification==='related'?['Mini versus DevKit: keep quantities separate.']:[],missing_evidence:[],provider_findings:incomplete?[{provider:'claude',status:'ok',classification:classification==='different'?'different':'related',confidence:'high',reason:'Photo review finding.'},{provider:'openai',status:'error',error:'ValidationError',message:'Invalid comparison response; review incomplete.'}]:[],component:saved};
   const review={review_id:body.review_id,status:'complete',draft,catalog_scanned:records.length,visually_reviewed:1,excluded:[],provider:'claude',confidence:'high',uncertainty:'',findings:[finding],matches:incomplete?[]:[finding],rejected:classification==='different'?[finding]:[],unresolved:classification==='uncertain'?[finding]:[]};reviews[body.review_id]=review;return send(review);
  }
  if(uri.endsWith('/merge-preview')){
   const review=reviews[uri.split('/')[4]],merged={...saved,quantity:saved.quantity+body.incoming.quantity,notes:'Polished combined description.'};
   return send({target:saved,incoming:body.incoming,merged,before:saved.quantity,added:body.incoming.quantity,after:merged.quantity,location:saved.location,move_required:body.incoming.location!==saved.location,target_fingerprint:'a'.repeat(64),description:merged.notes,labels:[{text:'ORIGINAL LABEL'},{text:'NEW LABEL'}]});
  }
  if(uri.endsWith('/merge')){
   mergeCalls++;assert.equal(body.approved,true);assert.equal(body.destination_confirmed,true);assert.equal(body.expected_target_fingerprint,'a'.repeat(64));
   const before=saved.quantity;saved={...saved,quantity:before+body.incoming.quantity,notes:'Polished combined description.'};records=[saved];reviews[uri.split('/')[4]].status='merged';
   return send({component:saved,receipt:{inventory_number:saved.inventory_number,before,added:body.incoming.quantity,after:saved.quantity,location:saved.location}});
  }
  if(uri==='/api/use-case-research'){
   researchCalls++;return send({summary:'Sourced applications.',use_case:'Environmental monitor\nUse a compatible sensor.\nhttps://github.com/example/monitor',use_cases:[{title:'Environmental monitor',description:'Collect and publish measurements.',requirements:'Compatible sensor.',limitations:'Confirm pinout.',compatibility:'adaptation_required',source_ids:['R1']}],sources:[{id:'R1',title:'Project README',url:'https://github.com/example/monitor',kind:'github'}],provider:'claude',summarizer:'claude',researched_at:'2026-12-29T00:00:00Z',uncertainty:'Check exact-board support.'});
  }
  return send({});
 });
 return {page,browser,server,url:'http://127.0.0.1:'+server.address().port,errors,
  stats:()=>({records,mergeCalls,researchCalls,reviewCalls:Object.keys(reviews).length,identifyEnrichment}),close:async()=>{await browser.close();await new Promise(r=>server.close(r))}};
}

for(const [name,engine] of Object.entries({chromium,webkit})){
 test(name+': high-confidence Gemini Identify enriches the saved item without a stock merge',async()=>{
  const f=await fixture(engine);try{
   const {page}=f;await page.goto(f.url);await page.waitForFunction(()=>document.getElementById('types').textContent==='1');
   await page.evaluate(()=>openForm('old'));
   await page.locator('#photo').setInputFiles({name:'new-label.png',mimeType:'image/png',buffer:png});
   await page.locator('#identifyBtn').click();
   await page.waitForFunction(()=>document.getElementById('toast').textContent.includes('High-confidence Gemini identification merged'));
   const request=f.stats().identifyEnrichment;assert.ok(request);assert.equal(request.provider,'gemini');assert.equal(request.confidence,'high');
   assert.deepEqual(request.labels.map(label=>label.text),['NEW EXACT LABEL']);
   assert.ok(request.photos.includes('/uploads/identified.png'));assert.equal(f.stats().mergeCalls,0);
   assert.deepEqual(f.errors,[]);
  }finally{await f.close()}
 });
 test(name+': excluded and incomplete comparisons never appear as confident similar items; saved draft recovers without AI',async()=>{
  for(const classification of ['different','uncertain']){
   const f=await fixture(engine,classification);try{
    const {page}=f;await page.goto(f.url);await page.waitForFunction(()=>document.getElementById('types').textContent==='1');
    await page.getByRole('button',{name:'＋ Add component'}).click();
    await page.locator('#photo').setInputFiles({name:'front.png',mimeType:'image/png',buffer:png});
    await page.locator('#intakeBtn').click();await page.locator('#intakeResults').waitFor();
    assert.equal(await page.locator('#intakeResults .exact,#intakeResults .related').count(),0);
    assert.equal(await page.getByRole('button',{name:/Preview merge/}).count(),0);
    const text=await page.locator('#intakeResults').innerText();assert.match(text,/No confirmed exact or related match/);
    if(classification==='different'){
     assert.equal(await page.locator('.rejected-comparisons').evaluate(el=>el.open),false);
     await page.locator('.rejected-comparisons > summary').click();
     assert.match(await page.locator('.rejected-comparisons').innerText(),/LiDAR distance sensor and an LCD display have different functions/);
     assert.match(await page.locator('.rejected-comparisons').innerText(),/Invalid comparison response/);
    }else{
     assert.match(text,/Unresolved comparisons · not confirmed matches/);
     assert.equal(await page.locator('.unresolved-comparisons').evaluate(el=>el.open),false);
     await page.locator('.unresolved-comparisons > summary').click();
     const unresolved=await page.locator('.unresolved-comparisons').innerText();
     assert.match(unresolved,/Confidence not established/);assert.match(unresolved,/Invalid comparison response/);
    }
    const before=await page.locator('#form [name=name]').inputValue();
    await page.evaluate(()=>closeForm());await page.getByRole('button',{name:'＋ Add component'}).click();
    await page.getByRole('button',{name:'Recover last comparison · no AI charge'}).click();
    await page.waitForFunction(()=>document.getElementById('intakeStatus').textContent.includes('Saved comparison recovered'));
    assert.equal(await page.locator('#form [name=name]').inputValue(),before);
    assert.equal(f.stats().reviewCalls,1);assert.equal(f.stats().mergeCalls,0);assert.equal(f.stats().records[0].quantity,3);
    assert.deepEqual(f.errors,[]);
   }finally{await f.close()}
  }
 });
 test(name+': exact intake previews labels, destination and quantity before merging',async()=>{
  const f=await fixture(engine);try{
   const {page}=f;await page.goto(f.url);await page.waitForFunction(()=>document.getElementById('types').textContent==='1');
   await page.waitForFunction(()=>document.getElementById('buildInfoTop').textContent.includes('Build 5'));
   assert.equal(await page.locator('#buildInfoTop').getAttribute('href'),'/release-notes');
   await page.getByRole('button',{name:'＋ Add component'}).click();
   assert.equal(await page.locator('#optionalFields').evaluate(el=>el.open),false);
   const order=await page.evaluate(()=>['name','quantity','location','vendor'].map(name=>document.querySelector('[name="'+name+'"]').getBoundingClientRect().top));
   assert.ok(order[0]<order[1]&&order[1]<order[2]);
   await page.locator('[name=quantity]').fill('2');await page.locator('[name=location]').fill('B-2');
   await page.locator('#photo').setInputFiles({name:'front.png',mimeType:'image/png',buffer:png});
   await page.locator('#intakeBtn').click();await page.locator('#intakeResults .exact').waitFor();
   await page.evaluate(()=>closeForm());await page.getByRole('button',{name:'＋ Add component'}).click();
   await page.getByRole('button',{name:'Recover last comparison · no AI charge'}).click();
   await page.waitForFunction(()=>document.getElementById('intakeStatus').textContent.includes('Saved comparison recovered'));
   assert.equal(f.stats().reviewCalls,1);
   assert.match(await page.locator('#intakeResults').innerText(),/Storage recorded in this review: A-1A.1 · 3 units/);
   await page.getByRole('button',{name:/Preview merge/}).click();await page.locator('#mergePreview[open]').waitFor();
   assert.match(await page.locator('#mergePreviewContent').innerText(),/3 existing \+ 2 incoming = 5 units/);
   assert.equal(await page.locator('#confirmMerge').isDisabled(),true);await page.locator('#mergeMove').check();
   assert.equal(await page.evaluate(()=>window.pwn),undefined);
   await page.locator('#confirmMerge').click();await page.waitForFunction(()=>document.getElementById('units').textContent==='5');
   assert.equal(f.stats().mergeCalls,1);assert.equal(f.stats().records.length,1);assert.equal(f.stats().records[0].quantity,5);
   await page.getByRole('button',{name:'＋ Add component'}).click();await page.getByRole('button',{name:'Recover last comparison · no AI charge'}).click();
   await page.waitForFunction(()=>document.getElementById('intakeStatus').textContent.includes('already merged'));
   assert.equal(await page.getByRole('button',{name:/Preview merge/}).count(),0);assert.equal(f.stats().mergeCalls,1);
   assert.deepEqual(f.errors,[]);
  }finally{await f.close()}
 });
 test(name+': related variants save separately and sourced uses append without erasing owner text',async()=>{
  const f=await fixture(engine,'related');try{
   const {page}=f;await page.goto(f.url);await page.waitForFunction(()=>document.getElementById('types').textContent==='1');
   await page.getByRole('button',{name:'＋ Add component'}).click();await page.locator('[name=quantity]').fill('2');
   await page.locator('#photo').setInputFiles({name:'front.png',mimeType:'image/png',buffer:png});
   await page.locator('#intakeBtn').click();await page.locator('#intakeResults .related').waitFor();
   assert.equal(await page.getByRole('button',{name:/Preview merge/}).count(),0);
   await page.locator('[name=use_case]').fill('Owner-written use case.');await page.locator('#researchBtn').click();
   await page.getByRole('button',{name:'Append these use cases and references'}).waitFor();
   assert.match(await page.locator('#researchPreview').innerText(),/Provider: claude/);
   assert.equal(await page.locator('[name=use_case]').inputValue(),'Owner-written use case.');
   await page.getByRole('button',{name:'Append these use cases and references'}).click();
   assert.match(await page.locator('[name=use_case]').inputValue(),/Owner-written use case\.[\s\S]*github.com/);
   await page.getByRole('button',{name:'Save as a separate entry'}).click();await page.waitForFunction(()=>document.getElementById('types').textContent==='2');
   assert.equal(f.stats().mergeCalls,0);assert.equal(f.stats().records[0].quantity,3);assert.equal(f.stats().researchCalls,1);
   const saved=f.stats().records[1];assert.ok(JSON.parse(saved.catalog_data).sources[0].url.startsWith('https://github.com/'));
   assert.equal(saved.quantity,2);assert.deepEqual(f.errors,[]);
  }finally{await f.close()}
 });
}
