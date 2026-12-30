// Actual HTTP/API/database workflow in temporary storage; only providers are mocked.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const net=require('node:net');
const {spawn}=require('node:child_process');
const {chromium,webkit}=require('playwright');
const source=path.resolve(__dirname,'..');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGMImXCCJMQwqmFUw/DVAAAVcawQr3EqRwAAAABJRU5ErkJggg==','base64');

async function fixture(){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'inventory-http-intake-'));
 for(const file of ['app.py','intelligence.py'])await fs.copyFile(path.join(source,file),path.join(root,file));
 await fs.cp(path.join(source,'static'),path.join(root,'static'),{recursive:true});
 const socket=net.createServer();await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));
 const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
 const child=spawn(path.join(source,'.venv/bin/python'),['-B',path.join(__dirname,'intake_http_fixture.py'),root,String(port)],
  {cwd:root,env:{...process.env,GEMINI_API_KEY:'',ANTHROPIC_API_KEY:'test-only',OPENAI_API_KEY:'test-only'},stdio:['ignore','ignore','pipe']});
 let stderr='';child.stderr.on('data',chunk=>stderr+=chunk);
 const url='http://127.0.0.1:'+port;
 for(let n=0;n<100;n++){
  if(child.exitCode!==null)throw Error('Temporary server failed: '+stderr);
  try{
   const response=await fetch(url+'/api/build');
   if(response.ok)return {url,close:async()=>{
    child.kill('SIGTERM');await new Promise(resolve=>child.once('exit',resolve));
    await fs.rm(root,{recursive:true,force:true});
   }};
  }catch{}
  await new Promise(resolve=>setTimeout(resolve,50));
 }
 child.kill('SIGTERM');throw Error('Temporary portal did not start: '+stderr);
}

for(const [name,engine] of Object.entries({chromium,webkit}))test(name+': actual HTTP rejects unrelated/failed reviews, recovers drafts and merges an exact arrival once',async()=>{
 const f=await fixture(),browser=await engine.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(f.url);await page.waitForFunction(()=>document.getElementById('types').textContent==='2');
  async function analyze(name,notes='',quantity='1',location=''){
   await page.getByRole('button',{name:'＋ Add component'}).click();
   for(const [field,value] of Object.entries({name,notes,quantity,location}))await page.locator('#form [name="'+field+'"]').fill(value);
   await page.locator('#photo').setInputFiles({name:'arrival.png',mimeType:'image/png',buffer:png});
   await page.locator('#intakeBtn').click();await page.waitForFunction(()=>document.getElementById('intakeStatus').textContent.includes('Review ready'));
  }
  await analyze('Robot vacuum LiDAR assembly');
  assert.equal(await page.locator('#intakeResults .exact,#intakeResults .related').count(),0);
  assert.match(await page.locator('#intakeResults').innerText(),/No confirmed exact or related match/);
  assert.equal(await page.getByRole('button',{name:/Preview merge/}).count(),0);
  await page.evaluate(()=>closeForm());
  await analyze('ESP32-C3 DevKitM-1','NEGATIVE FAIL');
  assert.equal(await page.locator('#intakeResults .exact,#intakeResults .related').count(),0);
  await page.locator('.rejected-comparisons > summary').click();
  assert.match(await page.locator('.rejected-comparisons').innerText(),/invalid comparison response/);
  const before=await (await fetch(f.url+'/__fixture/calls')).json();
  await page.evaluate(()=>closeForm());await page.getByRole('button',{name:'＋ Add component'}).click();
  await page.getByRole('button',{name:'Recover last comparison · no AI charge'}).click();
  await page.waitForFunction(()=>document.getElementById('intakeStatus').textContent.includes('Saved comparison recovered'));
  assert.deepEqual(await (await fetch(f.url+'/__fixture/calls')).json(),before);
  await page.evaluate(()=>closeForm());
  await analyze('ESP32-C3 DevKitM-1');
  assert.equal(await page.locator('#intakeResults .related').count(),1);
  assert.equal(await page.getByRole('button',{name:/Preview merge/}).count(),0);
  await page.evaluate(()=>closeForm());
  await analyze('ESP32-C3 Super Mini','New arrival.','2','B-2');
  await page.locator('#intakeResults .exact').waitFor();
  await page.evaluate(()=>closeForm());await page.getByRole('button',{name:'＋ Add component'}).click();
  await page.getByRole('button',{name:'Recover last comparison · no AI charge'}).click();
  await page.waitForFunction(()=>document.getElementById('intakeStatus').textContent.includes('Saved comparison recovered'));
  await page.getByRole('button',{name:/Preview merge/}).click();
  await page.locator('#mergePreview[open]').waitFor();
  assert.match(await page.locator('#mergePreviewContent').innerText(),/3 existing \+ 2 incoming = 5 units/);
  assert.equal(await page.locator('#confirmMerge').isDisabled(),true);await page.locator('#mergeMove').check();
  await page.locator('#confirmMerge').click();await page.waitForFunction(()=>document.getElementById('units').textContent==='7');
  const rows=await (await fetch(f.url+'/api/components')).json(),mini=rows.find(c=>c.name==='ESP32-C3 Super Mini');
  assert.equal(rows.length,2);assert.equal(mini.quantity,5);assert.equal(mini.location,'A-1A.1');
  const history=await (await fetch(f.url+'/api/components/'+mini.id+'/merge-history')).json();assert.equal(history.length,1);
  assert.equal(history[0].before.notes,'Original retained description.');assert.equal(history[0].incoming.notes,'New arrival.');
  await page.getByRole('button',{name:'＋ Add component'}).click();await page.getByRole('button',{name:'Recover last comparison · no AI charge'}).click();
  await page.waitForFunction(()=>document.getElementById('intakeStatus').textContent.includes('already merged'));
  assert.equal(await page.getByRole('button',{name:/Preview merge/}).count(),0);assert.deepEqual(errors,[]);
  await page.evaluate(()=>closeForm());
  await analyze('ESP32-C3 Super Mini','Separate arrival.','1','B-3');
  await page.getByRole('button',{name:'Save as a separate entry'}).click();
  await page.waitForFunction(()=>document.getElementById('types').textContent==='3');
  const applied=await (await fetch(f.url+'/api/intake/reviews/latest')).json();
  assert.equal(applied.status,'saved');assert.ok(applied.saved_component_id);
  const denied=await fetch(f.url+'/api/intake/reviews/'+applied.review_id+'/merge-preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({target_id:mini.id,incoming:applied.draft})});
  assert.equal(denied.status,409);
  const calls=await (await fetch(f.url+'/__fixture/calls')).json();
  await page.getByRole('button',{name:'＋ Add component'}).click();await page.getByRole('button',{name:'Recover last comparison · no AI charge'}).click();
  await page.waitForFunction(()=>document.getElementById('intakeStatus').textContent.includes('already saved'));
  assert.deepEqual(await (await fetch(f.url+'/__fixture/calls')).json(),calls);
  assert.equal((await (await fetch(f.url+'/api/stats')).json()).units,8);assert.deepEqual(errors,[]);
 }finally{await browser.close();await f.close()}
});
