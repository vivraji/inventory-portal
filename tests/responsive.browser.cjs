// Static fixtures only: no live inventory, application server, keys, or AI calls.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium, webkit} = require('playwright');
const root = path.resolve(__dirname, '..', 'static');
const sizes = [[320,568],[375,667],[390,844],[430,932],[568,320],[844,390],[768,1024],[1024,768],[1440,900]];
const component = {id:'fixture', inventory_number:'INV-000001', name:'Component'.repeat(20), category:'Category'.repeat(10),
    model:'LongPartNumber'.repeat(8), manufacturer:'Maker', notes:'Notes', project:'Project',
    location:'Storage'.repeat(16), quantity:1, min_quantity:1, image:'', image_back:''};
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGMImXCCJMQwqmFUw/DVAAAVcawQr3EqRwAAAABJRU5ErkJggg==','base64');

async function fixtureServer(onEvents, staleCompare = false) {
    const server = http.createServer(async (request,response) => {
        const url = new URL(request.url,'http://localhost'), pathname = url.pathname;
        if (staleCompare && pathname === '/static/compare.js' && url.searchParams.get('v') === '2') {
            response.writeHead(200,{'content-type':'text/javascript'});
            response.end(await fs.readFile(path.join(__dirname,'fixtures/compare-build4.js')));
            return;
        }
        if (pathname === '/api/events' && onEvents) return onEvents(response);
        const file = pathname === '/' ? path.join(root,'index.html') : pathname === '/release-notes' ? path.join(root,'release-notes.html') : path.resolve(root,'.' + pathname.replace(/^\/static/,''));
        if (!file.startsWith(root + path.sep)) { response.writeHead(404).end();return; }
        try {
            const body = await fs.readFile(file);
            const type = {'.html':'text/html','.js':'text/javascript','.css':'text/css'}[path.extname(file)] || 'application/octet-stream';
            response.writeHead(200,{'content-type':type});response.end(body);
        } catch {response.writeHead(404).end();}
    });
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    return {server,url:'http://127.0.0.1:' + server.address().port};
}

async function assertFits(page, modal = false) {
    const metrics = await page.evaluate(selector => {
        const viewport = window.visualViewport;
        const visible = {left:viewport?.offsetLeft || 0,top:viewport?.offsetTop || 0,
            width:viewport?.width || innerWidth,height:viewport?.height || innerHeight};
        const dialog = document.querySelector(selector), bounds = dialog.getBoundingClientRect();
        const toast = document.getElementById('toast').getBoundingClientRect();
        const overflow = [...dialog.querySelectorAll('input,select,textarea,button,.notice,#aiStatus')]
            .filter(el => el.getBoundingClientRect().width > 0)
            .filter(el => el.getBoundingClientRect().right > bounds.right + 1 || el.getBoundingClientRect().left < bounds.left - 1)
            .map(el => el.id || el.name || el.tagName);
        return {width:innerWidth, pageWidth:document.documentElement.scrollWidth,
            modalWidth:dialog.clientWidth, modalScrollWidth:dialog.scrollWidth,
            bounds:{left:bounds.left,right:bounds.right,top:bounds.top,bottom:bounds.bottom},visible,overflow,
            toast:{left:toast.left,right:toast.right,top:toast.top,bottom:toast.bottom,width:toast.width}};
    },modal === 'comparison' ? '.comparison-modal' : '.modal');
    assert.ok(metrics.pageWidth <= metrics.width + 1, JSON.stringify(metrics));
    if (metrics.toast.width) {
        assert.ok(metrics.toast.left >= metrics.visible.left - 1 &&
            metrics.toast.right <= metrics.visible.left + metrics.visible.width + 1 &&
            metrics.toast.top >= metrics.visible.top - 1 &&
            metrics.toast.bottom <= metrics.visible.top + metrics.visible.height + 1,JSON.stringify(metrics));
    }
    if (modal) {
        assert.ok(metrics.modalScrollWidth <= metrics.modalWidth + 1, JSON.stringify(metrics));
        assert.deepEqual(metrics.overflow,[],JSON.stringify(metrics));
        assert.ok(metrics.bounds.left >= metrics.visible.left - 1 &&
            metrics.bounds.right <= metrics.visible.left + metrics.visible.width + 1,JSON.stringify(metrics));
        assert.ok(metrics.bounds.top >= metrics.visible.top - 1 &&
            metrics.bounds.bottom <= metrics.visible.top + metrics.visible.height + 1,JSON.stringify(metrics));
    }
}

for (const [name,engine] of Object.entries({chromium,webkit})) {
    test(name + ': cached Build 4 assets cannot hide card details or Edit component', async () => {
        const fixture = await fixtureServer(undefined,true);
        const browser = await engine.launch({headless:true});
        const record = {...component,name:'Reference controller',category:'Development Boards',model:'Board-A',
            notes:'Complete retained description.',manufacturer:'Reference maker',location:'A-1A.1',
            vendor:'Reference vendor',price:12.5,project:'Workbench',quantity:7,min_quantity:2,
            use_case:'Owner-written application.',datasheet:'https://example.com/datasheet',
            created_at:'2026-01-01T12:00:00Z',updated_at:'2026-12-01T12:00:00Z',catalog_data:'{}'};
        try {
            for (const viewport of [{width:1440,height:900},{width:390,height:844}]) {
                const page=await browser.newPage({viewport}),errors=[],writes=[];
                page.on('pageerror',error=>errors.push(error.message));
                await page.route('**/api/**',route=>{
                    const request=route.request(),endpoint=new URL(request.url()).pathname;
                    if(request.method()!=='GET'){writes.push(endpoint);return route.abort()}
                    if(endpoint==='/api/events')return route.fulfill({contentType:'text/event-stream',body:'retry: 3000\n\n'});
                    const data=endpoint==='/api/components'?[record]:endpoint==='/api/stats'?
                        {types:1,units:7,low_stock:0,categories:[record.category],locations:[record.location]}:{};
                    return route.fulfill({json:data});
                });
                await page.goto(fixture.url);
                await page.locator('.component .detail-trigger').click();
                const dialog=page.locator('#componentDetails');
                await dialog.waitFor({state:'visible',timeout:3000}).catch(error=>{
                    assert.fail('Card details did not open: '+[...errors,error.message].join('; '));
                });
                assert.deepEqual(errors,[]);
                const displayed=await dialog.locator('.detail-fields').innerText();
                for(const field of ['category','manufacturer','model','quantity','min_quantity','location','project','vendor','price','datasheet','notes','created_at','updated_at'])
                    assert.ok(displayed.includes(String(record[field])),field+' is missing');
                assert.equal(await dialog.locator('#detailExample').innerText(),record.use_case);
                await dialog.getByRole('button',{name:'Edit component',exact:true}).click();
                await page.locator('#overlay.open').waitFor();
                for(const field of ['name','category','manufacturer','model','quantity','min_quantity','location','project','vendor','price','datasheet','notes','use_case'])
                    assert.equal(await page.locator('#form [name="'+field+'"]').inputValue(),String(record[field]),field+' was not loaded for editing');
                assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
                await page.close();
            }
        } finally {await browser.close();await new Promise(resolve=>fixture.server.close(resolve))}
    });
    test(name + ': dashboard, photo form and long AI responses fit all viewports', async () => {
        const fixture = await fixtureServer();
        let browser;
        try {
            browser = await engine.launch({headless:true});
            for (const [width,height] of sizes) {
                const context = await browser.newContext({viewport:{width,height},isMobile:width < 800,hasTouch:width < 800});
                const page = await context.newPage(), errors = [];
                page.on('pageerror',error => errors.push(error.message));
                await page.route('**/api/**', async route => {
                    const endpoint = new URL(route.request().url()).pathname;
                    if (endpoint === '/api/events') return route.fulfill({contentType:'text/event-stream',body:'retry: 3000\n\n'});
                    const data = endpoint === '/api/components' ? [component] : endpoint === '/api/stats' ?
                        {types:1,units:1,low_stock:1,categories:[component.category],locations:[component.location]} :
                        {name:component.name,category:component.category,manufacturer:'Maker',model:component.model,
                         notes:'N'.repeat(5000),uncertainty:'Markings unclear. '.repeat(30),confidence:'high',
                         provider:'openai',fallback_detail:'Claude returned an unusable response',diagnostic_id:'a'.repeat(32)};
                    return route.fulfill({json:data});
                });
                await page.goto(fixture.url);
                await page.locator('.component').waitFor();
                await assertFits(page);
                await page.getByRole('button',{name:/Add component/}).click();
                assert.equal(await page.locator('[name=min_quantity]').inputValue(),'1');
                await assertFits(page,true);
                for (const selector of ['#photo','#photoBack'])
                    await page.locator(selector).setInputFiles({name:'component-' + 'closeup-'.repeat(20) + '.png',mimeType:'image/png',buffer:png});
                await page.locator('#aiPhotos').setInputFiles(Array.from({length:4},(_,i) => ({name:'angle'+i+'.png',mimeType:'image/png',buffer:png})));
                await page.locator('#identifyBtn').click();
                try { await page.waitForFunction(() => document.getElementById('aiStatus').textContent.includes('Log ID:')); }
                catch (error) { throw new Error(error.message+'; status='+await page.locator('#aiStatus').innerText()+'; page errors='+errors.join(' | ')); }
                await page.evaluate(() => {showSaveError('Model validation failed: '+ 'description'.repeat(40));toast('A long toast: '+ 'notice'.repeat(50));});
                await assertFits(page,true);
                const save = page.getByRole('button',{name:'Save component'});
                await save.scrollIntoViewIfNeeded();
                assert.ok(await save.isVisible());
                if (process.env.LAYOUT_SCREENSHOTS && width === 390) {
                    await page.locator('#overlay .modal').evaluate(el => {el.scrollTop = 0;});
                    await fs.mkdir(process.env.LAYOUT_SCREENSHOTS,{recursive:true});
                    await page.screenshot({path:path.join(process.env.LAYOUT_SCREENSHOTS,name+'-phone.png')});
                }
                if (width < 800) assert.ok(Number.parseFloat(await page.locator('[name=name]').evaluate(el => getComputedStyle(el).fontSize)) >= 16);
                // Rotate the already open form; selected photos and metadata must survive.
                await page.setViewportSize({width:height,height:width});
                await page.waitForFunction(() => Math.abs(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--view-width')) - innerWidth) < 2);
                await assertFits(page,true);
                assert.equal(await page.locator('[name=name]').inputValue(),component.name);
                assert.equal(await page.locator('#aiPhotoList img').count(),4);
                assert.deepEqual(errors,[],name+' '+width+'x'+height);
                await context.close();
            }
        } finally {
            if (browser) await browser.close();
            await new Promise(resolve => fixture.server.close(resolve));
        }
    });

    test(name + ': form tracks a reduced visual viewport without losing input', async () => {
        const fixture = await fixtureServer();
        let browser;
        try {
            browser = await engine.launch({headless:true});
            const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
            await page.addInitScript(() => {
                const viewport = new EventTarget();
                Object.assign(viewport,{height:844,width:390,offsetTop:0,offsetLeft:0});
                Object.defineProperty(window,'visualViewport',{value:viewport});
            });
            await page.route('**/api/**', route => {
                if (route.request().url().endsWith('/api/events'))
                    return route.fulfill({contentType:'text/event-stream',body:'retry: 3000\n\n'});
                return route.fulfill({json:route.request().url().endsWith('/api/components') ? [] :
                    {types:0,units:0,low_stock:0,categories:[],locations:[]}});
            });
            await page.goto(fixture.url);
            await page.getByRole('button',{name:/Add component/}).click();
            await page.locator('[name=name]').fill('Unsaved mobile component');
            await page.evaluate(() => {
                Object.assign(window.visualViewport,{height:280,width:390,offsetTop:40,offsetLeft:0});
                window.visualViewport.dispatchEvent(new Event('resize'));
                toast('Keyboard notice: ' + 'Long message. '.repeat(100));
            });
            await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--view-height') === '280px');
            await assertFits(page,true);
            await page.getByRole('button',{name:'Save component'}).scrollIntoViewIfNeeded();
            const bounds = await page.getByRole('button',{name:'Save component'}).boundingBox();
            assert.ok(bounds.y >= 40 && bounds.y + bounds.height <= 320);
            assert.equal(await page.locator('[name=name]').inputValue(),'Unsaved mobile component');
            // Simulate a zoomed visible area, while retaining browser zoom support.
            await page.evaluate(() => {
                Object.assign(window.visualViewport,{height:350,width:260,offsetTop:10,offsetLeft:20});
                window.visualViewport.dispatchEvent(new Event('resize'));
            });
            await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--view-width') === '260px');
            await assertFits(page,true);
            await page.evaluate(() => {
                Object.assign(window.visualViewport,{height:844,width:390,offsetTop:0,offsetLeft:0});
                window.visualViewport.dispatchEvent(new Event('resize'));
            });
            await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--view-height') === '844px');
            await assertFits(page,true);
            await page.getByRole('button',{name:'Cancel',exact:true}).click();
            assert.equal(await page.locator('body').evaluate(el => el.classList.contains('modal-open')),false);
        } finally {
            if (browser) await browser.close();
            await new Promise(resolve => fixture.server.close(resolve));
        }
    });

    test(name + ': inventory comparison and intentional similar-save confirmation', async () => {
        const fixture = await fixtureServer();let browser;
        try {
            browser = await engine.launch({headless:true});
            for (const [width,height] of [[320,568],[390,844],[844,390],[1440,900]]) {
                const page = await browser.newPage({viewport:{width,height},isMobile:width<800,hasTouch:width<800});
                let records = [{...component,name:'ESP32 development board',model:'ESP32-S3',notes:'Existing notes'},
                    {...component,id:'second',inventory_number:'INV-000002',name:'ESP32 C3 module',model:'ESP32-C3',quantity:4}];
                let uploads = 0, writes = 0, checks = 0;
                await page.route('**/api/**',async route => {
                    const request = route.request(),url = new URL(request.url());
                    if(url.pathname==='/api/events')return route.fulfill({contentType:'text/event-stream',body:'retry: 3000\n\n'});
                    if(url.pathname==='/api/components/similar'){
                        checks++;return route.fulfill({json:{matches:[{...records[0],similarity_reason:'Same model / part number'}]}});
                    }
                    if(url.pathname==='/api/upload'){
                        uploads++;return route.fulfill({json:{image:'/uploads/new-front.png'}});
                    }
                    if(url.pathname==='/api/components'&&request.method()==='POST'){
                        writes++;assert.equal(url.searchParams.get('allow_similar'),'true');
                        records.push({...request.postDataJSON(),id:'third',inventory_number:'INV-000003'});
                        return route.fulfill({status:201,json:records.at(-1)});
                    }
                    return route.fulfill({json:url.pathname==='/api/components'?records:
                        {types:records.length,units:5,low_stock:1,categories:['Boards'],locations:['A']}});
                });
                await page.goto(fixture.url);
                await page.locator('.compare-choice input').nth(1).waitFor();
                await page.locator('.compare-choice input').nth(0).check();
                await page.locator('.compare-choice input').nth(1).check();
                await page.locator('#compareSelected').click();
                await page.locator('#comparisonOverlay').waitFor({state:'visible'});
                assert.match(await page.locator('#comparisonContent').innerText(),/INV-000001/);
                assert.match(await page.locator('#comparisonContent').innerText(),/INV-000002/);
                assert.ok(await page.locator('.comparison-different').count());
                await assertFits(page,'comparison');
                records[1].quantity=7;
                await page.evaluate(()=>refresh());
                assert.match(await page.locator('#comparisonContent').innerText(),/7/);
                await page.getByRole('button',{name:'Back',exact:true}).click();
                await page.getByRole('button',{name:/Add component/}).click();
                await page.locator('[name=name]').fill('ESP32 S3 development board');
                await page.locator('[name=model]').fill('ESP32-S3');
                await page.locator('[name=quantity]').fill('3');
                await page.locator('#photo').setInputFiles({name:'front.png',mimeType:'image/png',buffer:png});
                await page.getByRole('button',{name:'Save component',exact:true}).click();
                await page.locator('#similarWarning').waitFor({state:'visible'});
                assert.equal(uploads,0);assert.equal(writes,0);
                await page.getByRole('button',{name:'Compare with draft',exact:true}).click();
                await page.locator('#comparisonOverlay').waitFor({state:'visible'});
                assert.match(await page.locator('#comparisonContent').innerText(),/Unsaved component/);
                await assertFits(page,'comparison');
                if(process.env.LAYOUT_SCREENSHOTS&&width===390)
                    await page.screenshot({path:path.join(process.env.LAYOUT_SCREENSHOTS,name+'-compare.png')});
                await page.keyboard.press('Escape');
                assert.equal(await page.locator('[name=name]').inputValue(),'ESP32 S3 development board');
                await page.locator('[name=name]').fill('ESP32 family variant');
                await page.getByRole('button',{name:'Save separately anyway',exact:true}).click();
                await page.waitForFunction(() => !document.getElementById('saveBtn').disabled);
                assert.equal(checks,2);assert.equal(writes,0);
                await page.getByRole('button',{name:'Save separately anyway',exact:true}).click();
                await page.locator('#overlay').waitFor({state:'hidden'});
                assert.equal(writes,1);assert.equal(uploads,1);
                assert.equal(records[0].quantity,1);
                assert.equal(records.at(-1).inventory_number,'INV-000003');
                await page.close();
            }
        } finally {
            if(browser)await browser.close();
            await new Promise(resolve=>fixture.server.close(resolve));
        }
    });

    test(name + ': broad typo-tolerant search, bin lookup and reciprocal similarity links', async () => {
        const subscribers = new Set();
        const fixture = await fixtureServer(response => {
            response.writeHead(200, {'content-type':'text/event-stream', 'cache-control':'no-store'});
            response.write('retry: 3000\n\n');
            subscribers.add(response);
            response.on('close', () => subscribers.delete(response));
        });
        let browser;
        try{
            browser=await engine.launch({headless:true});
            const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
            const page=await context.newPage();
            const records=[
                {...component,id:'one',inventory_number:'INV-000001',name:'Light Detector',category:'Sensor Module',model:'LD-1',notes:'Photoresistor module',vendor:'Amazon',location:'Drawer A / Bin 03',
                    image:'/uploads/front.png', image_back:'/uploads/back.png',
                    use_case:'Measure ambient light for an automatic night light.\n\nReference\nhttps://example.test/photocell'},
                {...component,id:'two',inventory_number:'INV-000002',name:'Optical Detector',category:'Photo Sensor',model:'OD-2',notes:'Photodiode sensor',vendor:'Mouser',location:'Bin 03'},
                {...component,id:'three',inventory_number:'INV-000003',name:'Voltage Regulator',category:'Power',model:'VR-24',notes:'Switching power supply',vendor:'Digi-Key',location:'Drawer A / Bin a-1a.1'}];
            const links={one:[{id:'two',name:records[1].name,inventory_number:'INV-000002'}],
                two:[{id:'one',name:records[0].name,inventory_number:'INV-000001'}],three:[]};
            const categoryLabels=['Sensor Module','Photo Sensor','Power',
                ...Array.from({length:55},(_,index)=>'Fixture category '+(index+1))];
            await page.route('**/uploads/**',route=>route.fulfill({contentType:'image/png',body:png}));
            await context.route(url=>url.pathname.startsWith('/api/')&&url.pathname!=='/api/events',route=>{
                const request=route.request();
                const endpoint=new URL(request.url()).pathname;
                if(endpoint==='/api/components/three'&&request.method()==='PUT'){
                    const update=request.postDataJSON();
                    assert.equal(update.location,'A-1A.2');
                    records[2]={...records[2],...update};
                    for(const response of subscribers) response.write('event: inventory\ndata: {}\n\n');
                    return route.fulfill({json:records[2]});
                }
                return route.fulfill({json:endpoint==='/api/components'?records:endpoint==='/api/components/relationships'?links:
                    {types:3,units:3,low_stock:3,categories:categoryLabels,locations:records.map(record=>record.location)}});
            });
            await page.goto(fixture.url);await page.locator('.component').nth(2).waitFor();
            assert.equal(await page.locator('.similarity-links').count(),2);
            await page.locator('.similarity-links summary').nth(0).click();
            const forward=page.locator('.similarity-links a[href="#component=two"]');
            await forward.waitFor({state:'visible'});
            assert.match(await forward.innerText(),/INV-000002/);
            await forward.click();await page.locator('#componentDetails').waitFor({state:'visible'});
            assert.equal(await page.locator('#componentDetails .inventory-number').innerText(),'INV-000002');
            assert.equal(await page.locator('#detailExample').innerText(),'No example has been added yet.');
            assert.equal(await page.locator('#overlay').isVisible(),false);
            await page.getByRole('button',{name:'Close details'}).click();
            await page.locator('.similarity-links summary').nth(1).click();
            await page.locator('.similarity-links a[href="#component=one"]').click();
            await page.locator('#componentDetails').waitFor({state:'visible'});
            assert.equal(await page.locator('#componentDetails .inventory-number').innerText(),'INV-000001');
            await page.getByRole('button',{name:'Close details'}).click();
            for(const [query,count] of [['photo',2],['phoot',2],['phto',2],['Amaz',1],['Amzon',1],['photo mouser',1]]){
                await page.locator('#search').fill(query);
                assert.equal(await page.locator('.component').count(),count,query);
                await assertFits(page);
            }
            await page.locator('#search').fill('');
            const binSearch=page.getByRole('searchbox',{name:'Find by bin number'});
            await binSearch.fill('03');
            assert.deepEqual(await page.locator('.component .name').allTextContents(),['Light Detector','Optical Detector']);
            await page.locator('#categoryFilter').selectOption('Photo Sensor');
            assert.deepEqual(await page.locator('.component .name').allTextContents(),['Optical Detector']);
            await page.locator('#categoryFilter').selectOption('');
            await binSearch.fill('a1a1');
            assert.equal(await binSearch.inputValue(),'A-1A.1');
            assert.deepEqual(await page.locator('.component .name').allTextContents(),['Voltage Regulator']);
            await binSearch.fill('99');
            assert.equal(await page.locator('.component').count(),0);
            await binSearch.fill('');
            assert.equal(await page.locator('.component').count(),3);
            await page.getByText('Open bins (49)',{exact:true}).click();
            const openSlots=page.locator('#openBinList li');
            assert.equal(await openSlots.count(),49);
            assert.equal(await openSlots.first().innerText(),'A-1A.2');
            assert.equal(await openSlots.last().innerText(),'A-5E.2');
            const observer=await context.newPage();
            await observer.goto(fixture.url);
            await observer.getByText('Open bins (49)',{exact:true}).click();
            await observer.getByText('Live updates connected',{exact:true}).waitFor();
            await observer.locator('#openBinList li').filter({hasText:/^A-1A\.2$/}).waitFor();
            await page.bringToFront();
            await page.getByRole('button',{name:'Voltage Regulator',exact:true}).click();
            await page.getByRole('dialog',{name:'Voltage Regulator'}).getByRole('button',{name:'Edit component'}).click();
            const location=page.getByLabel('Storage location');
            await location.fill('a1a2');
            assert.equal(await location.inputValue(),'A-1A.2');
            await page.getByRole('button',{name:'Save component',exact:true}).click();
            await openSlots.filter({hasText:/^A-1A\.1$/}).waitFor();
            assert.equal(await openSlots.count(),49);
            assert.equal(await openSlots.first().innerText(),'A-1A.1');
            assert.equal(await openSlots.filter({hasText:/^A-1A\.2$/}).count(),0);
            const observerSlots=observer.locator('#openBinList li');
            await observerSlots.filter({hasText:/^A-1A\.1$/}).waitFor();
            assert.equal(await observerSlots.filter({hasText:/^A-1A\.2$/}).count(),0);
            await observer.close();
            await assertFits(page);
            await page.getByRole('button',{name:'Light Detector',exact:true}).click();
            const detail = page.getByRole('dialog',{name:'Light Detector'});
            await detail.waitFor();
            assert.equal(await detail.locator('.detail-photos img').count(),2);
            assert.match(await detail.locator('#detailExample').innerText(),/automatic night light/);
            assert.equal(await detail.getByRole('link',{name:'https://example.test/photocell'}).getAttribute('href'),'https://example.test/photocell');
            await detail.getByRole('button',{name:'Back',exact:true}).click();
            await page.waitForFunction(() => document.querySelector('.detail-photos').scrollLeft > 0);
            let fileChoosers=0;
            page.on('filechooser',()=>{fileChoosers++});
            await detail.getByRole('button',{name:'View back photo'}).click();
            const viewer=page.getByRole('dialog',{name:'Light Detector — back'});
            await viewer.waitFor();
            assert.equal(await viewer.locator('img').getAttribute('src'),fixture.url+'/uploads/back.png');
            await viewer.getByRole('button',{name:'Original size'}).click();
            assert.equal(await viewer.getByRole('button',{name:'Fit to screen'}).getAttribute('aria-pressed'),'true');
            await page.keyboard.press('Escape');
            await viewer.waitFor({state:'hidden'});
            assert.equal(await detail.isVisible(),true);
            assert.equal(await page.locator('#overlay').isVisible(),false);
            await detail.getByRole('button',{name:'Edit component',exact:true}).click();
            assert.equal(await page.getByRole('textbox',{name:'Use case / example',exact:true}).inputValue(),records[0].use_case);
            await page.getByRole('button',{name:'View front photo'}).click();
            await page.getByRole('dialog',{name:'Front photo preview'}).waitFor();
            await page.getByRole('button',{name:'Close photo'}).click();
            assert.equal(fileChoosers,0);
            await page.getByRole('button',{name:'Cancel',exact:true}).click();
            await page.setViewportSize({width:1024,height:768});
            const categories=page.getByRole('navigation',{name:'Inventory categories'});
            const categorySummary=page.getByText('Categories (58)',{exact:true});
            assert.equal(await categories.isVisible(),false);
            await categorySummary.click();
            const categoryHeight=await categories.evaluate(nav=>({visible:nav.clientHeight,total:nav.scrollHeight}));
            assert.ok(categoryHeight.visible <= 336 && categoryHeight.total > categoryHeight.visible,JSON.stringify(categoryHeight));
            const categorySearch=page.getByRole('searchbox',{name:'Find a category'});
            await categorySearch.fill('unknown');
            assert.equal(await page.getByText('No matching categories.',{exact:true}).isVisible(),true);
            await categorySearch.fill('photo');
            assert.equal(await categories.getByRole('button').count(),1);
            const sensor=categories.getByRole('button',{name:'Photo Sensor 1'});
            await sensor.click();
            assert.equal(await sensor.getAttribute('aria-pressed'),'true');
            assert.deepEqual(await page.locator('.component .name').allTextContents(),['Optical Detector']);
            await categorySummary.click();
            assert.equal(await categories.isVisible(),false);
            assert.equal(await page.locator('#categoryFilter').inputValue(),'Photo Sensor');
            await page.getByRole('link',{name:/All inventory/}).click();
            assert.equal(await page.locator('.component').count(),3);
            await page.goto(fixture.url+'/#component=two');
            await page.locator('#componentDetails').waitFor({state:'visible'});
            assert.equal(await page.locator('#componentDetails .inventory-number').innerText(),'INV-000002');
            assert.equal(await page.locator('#overlay').isVisible(),false);
            await assertFits(page);
        }finally{
            if(browser)await browser.close();
            for(const response of subscribers) response.end();
            await new Promise(resolve=>fixture.server.close(resolve));
        }
    });
}

for(const [name,engine] of Object.entries({chromium,webkit})){
    test(name+': selected AI reviews require explicit approval and fit phone screens',async()=>{
        const fixture=await fixtureServer();let browser;
        try{
            browser=await engine.launch({headless:true});const page=await browser.newPage({viewport:{width:390,height:844}});
            const errors=[];page.on('pageerror',e=>errors.push(e.message));
            const records=Array.from({length:9},(_,i)=>({...component,id:'review-'+i,inventory_number:'INV-'+String(i+1).padStart(6,'0'),
                name:i===0?'<img src=x onerror="window.injection=true">':'Fixture sensor '+i}));
            let review,requests=0,applies=0;
            await page.route('**/api/**',async route=>{
                const request=route.request(),path=new URL(request.url()).pathname;
                if(path==='/api/events')return route.fulfill({contentType:'text/event-stream',body:'retry: 3000\n\n'});
                if(path==='/api/similarity-reviews'&&request.method()==='POST'){
                    requests++;const body=request.postDataJSON();assert.equal(body.component_ids.length,2);assert.equal(body.provider,'both');
                    assert.deepEqual(Object.keys(body).sort(),['component_ids','provider']);
                    review={id:'saved-fixture',created_at:'2026-11-11T20:00:00Z',components:records.slice(0,2),
                        pairs:[{pair_id:'P01',left:records[0],right:records[1]}],providers:[
                            {provider:'claude',model:'fixture-claude',status:'success',results:[{pair_id:'P01',verdict:'different_components',confidence:'high',
                                reason:'Different sensing functions. '.repeat(40),differences:'Tilt versus magnetic',evidence_needed:'Check markings'}]},
                            {provider:'openai',model:'fixture-openai',status:'error',error:'Provider returned HTTP 429',results:[]}]};
                    return route.fulfill({json:review});
                }
                if(path.endsWith('/apply')){
                    applies++;assert.deepEqual(request.postDataJSON(),{choices:[{pair_id:'P01',verdict:'different_components'}]});
                    if(applies===1)return route.fulfill({status:409,json:{detail:'Component metadata changed. Run a fresh review before applying decisions.'}});
                    return route.fulfill({json:{applied:1}});
                }
                if(path==='/api/similarity-reviews')return route.fulfill({json:review?[{id:review.id,created_at:review.created_at,component_count:2}]:[]});
                if(path==='/api/similarity-reviews/saved-fixture')return route.fulfill({json:review});
                return route.fulfill({json:path==='/api/components'?records:path==='/api/components/relationships'?{}:
                    {types:9,units:9,low_stock:9,categories:[component.category],locations:[]}});
            });
            await page.goto(fixture.url);await page.locator('.component').nth(8).waitFor();
            await page.locator('#openReviewButton').click();await page.locator('#reviewOverlay').waitFor({state:'visible'});
            assert.equal(requests,0);assert.equal(await page.locator('#runReview').isDisabled(),true);
            for(let i=0;i<8;i++)await page.locator('#reviewComponents input').nth(i).check();
            await page.locator('#reviewComponents input').nth(8).click();
            assert.equal(await page.locator('#reviewComponents input:checked').count(),8);
            assert.match(await page.locator('#reviewStatus').innerText(),/at most 8/);
            for(let i=2;i<8;i++)await page.locator('#reviewComponents input').nth(i).uncheck();
            await page.locator('#reviewSearch').fill('Fixture');await page.locator('#reviewSearch').fill('');
            assert.equal(await page.locator('#reviewComponents input:checked').count(),2);
            await page.locator('#runReview').click();await page.locator('.review-pair').waitFor();
            assert.equal(requests,1);assert.equal(applies,0);assert.equal(await page.evaluate(()=>window.injection),undefined);
            assert.match(await page.locator('#reviewResults').innerText(),/HTTP 429/);
            assert.equal(await page.locator('input[data-apply-pair]:checked').count(),0);
            await page.locator('#applyReview').click();assert.equal(applies,0);
            await page.locator('input[data-apply-pair]').check();await page.locator('#applyReview').click();assert.equal(applies,0);
            await page.locator('select[data-pair]').selectOption('different_components');await page.locator('#applyReview').click();
            await page.waitForFunction(()=>document.getElementById('reviewStatus').textContent.includes('fresh review'));
            assert.equal(applies,1);
            await page.locator('#applyReview').click();await page.waitForFunction(()=>document.getElementById('reviewStatus').textContent.includes('Applied 1'));
            assert.equal(applies,2);
            assert.match(await page.getByRole('link',{name:'Download HTML review report'}).getAttribute('href'),/saved-fixture\/report$/);
            for(const width of [320,390,844]){
                await page.setViewportSize({width,height:844});
                const fits=await page.locator('.review-modal').evaluate(e=>({client:e.clientWidth,scroll:e.scrollWidth,page:document.documentElement.scrollWidth,width:innerWidth}));
                assert.ok(fits.scroll<=fits.client+1&&fits.page<=fits.width+1,JSON.stringify(fits));
            }
            await page.keyboard.press('Escape');assert.equal(await page.locator('#reviewOverlay').isVisible(),false);
            assert.deepEqual(errors,[]);
        }finally{if(browser)await browser.close();await new Promise(resolve=>fixture.server.close(resolve))}
    });
}

for(const [name,engine] of Object.entries({chromium,webkit})){
    test(name+': varying card content keeps stock and comparison controls aligned',async()=>{
        const fixture=await fixtureServer();let browser;
        try{
            browser=await engine.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}});
            const rows=Array.from({length:4},(_,i)=>({...component,id:'aligned-'+i,inventory_number:'INV-00000'+(i+1),
                name:i===1?'Long descriptive sensor module with several identifying features '.repeat(3):'Short sensor',
                category:i===2?'Sensor / Motion Detection (Passive Infrared)':'Sensor Module',model:'Model',location:'A',quantity:i+1}));
            await page.route('**/api/**',route=>{
                const path=new URL(route.request().url()).pathname;
                if(path==='/api/events')return route.fulfill({contentType:'text/event-stream',body:'retry: 3000\n\n'});
                return route.fulfill({json:path==='/api/components'?rows:path==='/api/components/relationships'?{
                    'aligned-0':[{id:'aligned-2',inventory_number:'INV-000003',name:rows[2].name,reason:'Reviewed: Related but distinct'}]}:
                    {types:4,units:10,low_stock:1,categories:['Sensor Module'],locations:['A']}});
            });
            await page.goto(fixture.url);await page.locator('.component').nth(3).waitFor();
            for(const width of [1440,1024,768,390]){
                await page.setViewportSize({width,height:1000});
                for(const expanded of [false,true]){
                    await page.locator('.similarity-links').evaluate((e,open)=>{e.open=open},expanded);
                    const metrics=await page.locator('.component').evaluateAll(cards=>cards.map(c=>({
                        top:c.getBoundingClientRect().top,height:c.getBoundingClientRect().height,
                        stock:c.querySelector('.bottom').getBoundingClientRect().top,
                        compare:c.querySelector('.compare-choice').getBoundingClientRect().top
                    })));
                    for(const left of metrics)for(const right of metrics)if(Math.abs(left.top-right.top)<1){
                        assert.ok(Math.abs(left.height-right.height)<1,JSON.stringify(metrics));
                        assert.ok(Math.abs(left.stock-right.stock)<1,JSON.stringify(metrics));
                        assert.ok(Math.abs(left.compare-right.compare)<1,JSON.stringify(metrics));
                    }
                    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
                }
            }
        }finally{if(browser)await browser.close();await new Promise(resolve=>fixture.server.close(resolve))}
    });
}

for(const [name,engine] of Object.entries({chromium,webkit})){
    test(name+': build footer and release history work on phones and fail independently of inventory',async()=>{
        const fixture=await fixtureServer();let browser;
        try{
            browser=await engine.launch({headless:true});const page=await browser.newPage({viewport:{width:390,height:844}});
            const errors=[];page.on('pageerror',e=>errors.push(e.message));
            const releases=JSON.parse(await fs.readFile(path.join(root,'release-notes.json'),'utf8'));
            releases[0].changes.push('<script>window.releaseInjection=true</script>');
            const number=releases[0].build_number;let buildFails=false,historyFails=false;
            await page.route('**/api/**',route=>{
                const path=new URL(route.request().url()).pathname;
                if(path==='/api/build')return buildFails?route.fulfill({status:503,json:{detail:'unavailable'}}):
                    route.fulfill({json:{build_number:number,label:'Build '+number,release_notes_url:'/release-notes'}});
                if(path==='/api/releases')return historyFails?route.fulfill({status:503,json:{detail:'unavailable'}}):route.fulfill({json:releases});
                if(path==='/api/events')return route.fulfill({contentType:'text/event-stream',body:'retry: 3000\n\n'});
                return route.fulfill({json:path==='/api/components'?[component]:path==='/api/components/relationships'?{}:
                    {types:1,units:1,low_stock:1,categories:[component.category],locations:[]}});
            });
            await page.goto(fixture.url);await page.locator('.component').waitFor();
            await page.waitForFunction(n=>document.getElementById('buildInfo').textContent==='Build '+n+' · Release notes',number);
            for(const width of [320,390,1440]){
                await page.setViewportSize({width,height:844});await page.locator('#buildInfo').scrollIntoViewIfNeeded();
                assert.ok(await page.locator('#buildInfo').isVisible());
                assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
            }
            await page.locator('#buildInfo').click();await page.locator('.release-entry').nth(releases.length-1).waitFor();
            assert.match(await page.locator('.release-entry h2').first().innerText(),new RegExp('Build '+number));
            assert.match(await page.locator('#releases').innerText(),/Legacy build 721e296/);
            assert.equal(await page.evaluate(()=>window.releaseInjection),undefined);
            await page.setViewportSize({width:320,height:844});
            assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
            historyFails=true;await page.reload();await page.waitForFunction(()=>document.getElementById('releaseStatus').textContent.includes('unavailable'));
            assert.ok(await page.getByRole('link',{name:'Back to inventory'}).isVisible());
            buildFails=true;await page.goto(fixture.url);await page.locator('.component').waitFor();
            await page.waitForFunction(()=>document.getElementById('buildInfo').textContent.includes('unavailable'));
            assert.equal(await page.locator('#types').innerText(),'1');assert.deepEqual(errors,[]);
        }finally{if(browser)await browser.close();await new Promise(resolve=>fixture.server.close(resolve))}
    });
}
