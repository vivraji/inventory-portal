/* Explicit AI intake, immutable evidence and a separately confirmed stock merge. */
window.intake = (() => {
    let metadata = {}, review = null, reviewKey = '', separateKey = '', busy = false, research = null, plan = null;
    const identityFields = ['chip','board','form_factor','revision','module','flash','psram','antenna','electrical_rating','interfaces','function'];
    const byId = id => document.getElementById(id);
    const parse = value => {try{return JSON.parse(value||'{}')}catch{return {}}};
    const unique = values => [...new Map(values.map(v=>[JSON.stringify(v),v])).values()];
    function node(tag,text,className){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el}
    function setBusy(value){busy=value;for(const id of ['intakeBtn','identifyBtn','researchBtn','saveBtn']){const el=byId(id);if(el)el.disabled=value}}
    function photoKey(){return [...photoEditor.slots(),...photoEditor.references()].map(p=>p.file?[p.file.name,p.file.size,p.file.type]:p.path||'')}
    function collect(){
        const value=JSON.parse(JSON.stringify(metadata));value.identity={...value.identity};
        for(const key of identityFields){const input=byId('form').elements.namedItem('identity_'+key);if(input)value.identity[key]=input.value.trim()}
        const labels=byId('form').elements.namedItem('label_text')?.value||'';
        const known=new Set((value.labels||[]).map(l=>l.text));
        value.labels=[...(value.labels||[]),...labels.split('\n').map(s=>s.trim()).filter(s=>s&&!known.has(s)).map(text=>({text,kind:'manufacturer',source:'manual'}))];
        return value;
    }
    function key(draft){const data=parse(draft.catalog_data);return JSON.stringify({
        fields:['name','category','manufacturer','model','notes'].map(k=>draft[k]||''),
        identity:data.identity||{},labels:data.labels||[],photos:photoKey(),observed:data.identification?.notes||''})}
    function current(draft){return review&&review.status==='complete'&&reviewKey===key(draft)}
    function status(text){byId('intakeStatus').textContent=text}
    function reset(component){
        metadata=parse(component?.catalog_data);review=null;reviewKey='';separateKey='';research=null;plan=null;
        for(const field of identityFields)byId('form').elements.namedItem('identity_'+field).value=metadata.identity?.[field]||'';
        byId('form').elements.namedItem('label_text').value=(metadata.labels||[]).map(l=>l.text).join('\n');
        for(const id of ['intakeResults','researchPreview']){byId(id).replaceChildren();byId(id).hidden=true}
        for(const section of byId('form').querySelectorAll('.optional-section'))section.open=false;
        status('');setBusy(false);
        const dialog=byId('mergePreview');if(dialog.open)dialog.close();
    }
    async function persist(draft){
        const photos=await photoEditor.save(uploadPhoto,{includeReferences:true});
        metadata=collect();metadata.photos=[...new Set([...(metadata.photos||[]),photos.image,photos.image_back,...photos.reference_photos].filter(Boolean))];
        draft.image=photos.image;draft.image_back=photos.image_back;draft.catalog_data=JSON.stringify(metadata);
        return draft;
    }
    function render(){
        const box=byId('intakeResults');box.replaceChildren();box.hidden=!review;if(!review)return;
        box.append(node('h3','Existing inventory matches'));
        box.append(node('p',review.catalog_scanned+' catalog identities searched · '+review.visually_reviewed+' candidates compared with photos.'));
        if(review.uncertainty)box.append(node('p',review.uncertainty,'evidence-warning'));
        const stale=!current(componentDraft());
        if(stale)box.append(node('p','Identifying details or photos changed. Run Identify & compare again before merging.','evidence-warning'));
        for(const finding of review.matches){
            const saved=finding.component,card=node('article',undefined,'intake-match '+finding.classification);
            const title={exact:'Exact model match',related:'Related · different variant',different:'Different component',uncertain:'Needs more evidence'}[finding.classification];
            card.append(node('strong',title+' · '+finding.confidence+' confidence'),node('h4',saved.inventory_number+' · '+saved.name));
            card.append(node('p','Stored at '+(saved.location||'Unassigned')+' · '+saved.quantity+' units currently on hand.'));
            card.append(node('p',finding.reason));
            for(const opinion of finding.provider_findings||[])card.append(node('p',opinion.provider+': '+(opinion.status==='ok'?opinion.classification+' · '+opinion.confidence+' · '+opinion.reason:'Review unavailable'),'field-help'));
            for(const text of [...finding.differences,...finding.missing_evidence])card.append(node('p',text,'evidence-warning'));
            const actions=node('div',undefined,'actions');
            const compare=node('button','Compare details','btn');compare.type='button';compare.onclick=()=>showComparison({...componentDraft(),inventory_number:'Incoming component',image:photoEditor.slots()[0].preview,image_back:photoEditor.slots()[1].preview},saved);actions.append(compare);
            const details=node('button','View saved entry','btn');details.type='button';details.onclick=()=>showComponentDetails(saved);actions.append(details);
            if(finding.can_merge){const merge=node('button','Preview merge · add '+componentDraft().quantity+' units','btn primary');merge.type='button';merge.disabled=stale||busy;merge.onclick=()=>previewMerge(saved.id);actions.append(merge)}
            card.append(actions);box.append(card);
        }
        if(!review.matches.length)box.append(node('p','No likely match was found. Review the identification and save a new entry.'));
        if(review.excluded?.length)box.append(node('p',review.excluded.length+' candidates excluded because identifying variants differ.'));
        const separate=node('button','Save as a separate entry','btn');separate.type='button';separate.onclick=event=>{separateKey=key(componentDraft());save(event,true)};box.append(separate);
    }
    function applyReview(value,version){
        if(version!==formVersion){status('The review finished, but the form changed. Your edits were kept. Run a new review to compare the updated evidence.');return}
        if(value.status!=='complete'){status(value.error||'This review is still processing. Use Check review status to recover its result.');return}
        metadata=parse(value.draft.catalog_data);prefillComponentMetadata(byId('form'),value.draft);
        for(const field of identityFields)byId('form').elements.namedItem('identity_'+field).value=metadata.identity?.[field]||'';
        byId('form').elements.namedItem('label_text').value=(metadata.labels||[]).map(l=>l.text).join('\n');
        review=value;reviewKey=key(componentDraft());separateKey='';render();
        status('Review ready · '+value.catalog_scanned+' catalog entries searched. Review labels, differences and storage before saving.');
    }
    let pendingReview=null;
    async function analyze(){
        if(busy)return;setBusy(true);status('Saving original reference photos, then identifying and comparing catalog candidates…');
        try{
            await photoEditor.identificationFiles();
            const draft=await persist(componentDraft());
            const photos=[...new Set([...photoEditor.slots().map(p=>p.path),...photoEditor.references().map(p=>p.path)].filter(Boolean))];
            if(photos.length>6)throw Error('Choose up to six photos for this review. All previously saved originals remain in the reference gallery.');
            const id=globalThis.crypto?.randomUUID?.()||[Date.now().toString(16).padStart(16,'0'),Math.floor(Math.random()*Number.MAX_SAFE_INTEGER).toString(16).padStart(16,'0')].join('');
            pendingReview={id,version:formVersion};
            const result=await api('/api/intake/reviews',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({review_id:id,draft,photos,exclude_id:editing||'',independent:byId('independentReview').checked})});
            applyReview(result,pendingReview.version);
        }catch(error){status(error.message+' Use Check review status if the request timed out; it does not start another paid review.');toast(error.message)}
        finally{setBusy(false);if(review)render()}
    }
    async function checkPending(){
        if(!pendingReview){status('No pending review. Choose photos and run Identify & compare.');return}
        try{applyReview(await api('/api/intake/reviews/'+pendingReview.id),pendingReview.version)}catch(error){status(error.message)}
    }
    async function previewMerge(id){
        if(!current(componentDraft())){status('Run a fresh review after changing identity or photos.');return}
        try{
            const incoming=await persist(componentDraft());
            plan=await api('/api/intake/reviews/'+review.review_id+'/merge-preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({target_id:id,incoming})});
            const box=byId('mergePreviewContent');box.replaceChildren();
            box.append(node('h3',plan.target.inventory_number+' · '+plan.target.name),node('p',plan.before+' existing + '+plan.added+' incoming = '+plan.after+' units'),
                node('p','Store the added units at '+(plan.location||'Unassigned')+'.'),node('h4','Proposed combined description'),node('p',plan.description,'preserved-text'),
                node('h4','Manufacturer labels retained'));
            for(const label of plan.labels)box.append(node('p',label.text,'preserved-text'));
            box.append(node('p','Original descriptions, labels, photos and arrival details will remain in merge history.'));
            byId('mergeMoveRow').hidden=!plan.move_required;byId('mergeMove').checked=false;
            byId('mergeMoveText').textContent='I will store these new units at '+plan.location+' with the existing stock, rather than '+incoming.location+'.';
            byId('confirmMerge').disabled=plan.move_required;
            byId('mergePreview').showModal();
        }catch(error){status(error.message);toast(error.message)}
    }
    async function confirmMerge(){
        if(!plan||!current(componentDraft()))return;
        const button=byId('confirmMerge');button.disabled=true;
        try{
            const result=await api('/api/intake/reviews/'+review.review_id+'/merge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
                target_id:plan.target.id,incoming:componentDraftWithPhotos(),expected_target_fingerprint:plan.target_fingerprint,
                approved:true,destination_confirmed:byId('mergeMove').checked})});
            byId('mergePreview').close();closeForm();await refresh();
            toast(result.receipt.inventory_number+': '+result.receipt.before+' + '+result.receipt.added+' = '+result.receipt.after+' units · '+(result.receipt.location||'Unassigned'));
        }catch(error){status(error.message);toast(error.message);button.disabled=false}
    }
    function componentDraftWithPhotos(){const draft=componentDraft(),slots=photoEditor.slots();return {...draft,image:slots[0].path,image_back:slots[1].path}}
    async function researchUses(){
        if(busy)return;const draft=componentDraft();if(!draft.name){toast('Enter or identify the component first.');return}
        setBusy(true);const version=formVersion;status('Researching this component on the web and GitHub with source citations…');
        try{
            const result=await api('/api/use-case-research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)});
            if(version!==formVersion){status('Research finished, but the identifying details changed. Your existing use cases were kept.');return}
            research=result;const box=byId('researchPreview');box.replaceChildren();box.hidden=false;
            box.append(node('h4','Researched uses · review before adding'),node('p',result.summary));
            for(const use of result.use_cases){box.append(node('h4',use.title+' · '+use.compatibility.replaceAll('_',' ')),node('p',use.description));if(use.requirements)box.append(node('p','Needs: '+use.requirements));if(use.limitations)box.append(node('p','Limits: '+use.limitations))}
            const refs=node('ul');for(const source of result.sources){const li=node('li'),link=node('a',source.title);if(safeReferenceURL(source.url)){link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';li.append(link);refs.append(li)}}box.append(refs);
            if(result.uncertainty)box.append(node('p',result.uncertainty,'evidence-warning'));
            const use=node('button','Append these use cases and references','btn');use.type='button';use.onclick=()=>{
                const field=byId('form').elements.namedItem('use_case');const text=[field.value.trim(),research.use_case].filter(Boolean).join('\n\n');
                if(text.length>30000){toast('Combined use cases exceed 30000 characters. Review the existing text before appending.');return}
                field.value=text;metadata.sources=unique([...(metadata.sources||[]),...research.sources]);metadata.use_cases=unique([...(metadata.use_cases||[]),...research.use_cases]);
                metadata.research={provider:research.provider,researched_at:research.researched_at,uncertainty:research.uncertainty};
                use.disabled=true;status('Researched use cases added to this draft. Save or confirm the exact-match merge to retain them.');
            };box.append(use);status('Research ready. Check board compatibility and references before adding it to the draft.');
        }catch(error){status(error.message);toast(error.message)}finally{setBusy(false)}
    }
    function safeReferenceURL(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}}
    byId('form').addEventListener('input',event=>{
        const name=event.target.name||'';
        if(['name','category','manufacturer','model','notes','label_text'].includes(name)||name.startsWith('identity_')){formVersion++;if(review)render()}
        else if(name==='quantity'||name==='location'){if(review)render()}
    });
    byId('mergeMove').addEventListener('change',()=>{byId('confirmMerge').disabled=plan?.move_required&&!byId('mergeMove').checked});
    return {reset,collect,persist,analyze,checkPending,previewMerge,confirmMerge,researchUses,render,
        get busy(){return busy},current,
        invalidatePhotos(){reviewKey='';if(review)render()},
        separateApproved(draft){return separateKey===key(draft)},
        hasExact(draft){return current(draft)&&review.matches.some(m=>m.classification==='exact')},
        nonExactReviewed(draft){return current(draft)&&!review.matches.some(m=>m.classification==='exact')}};
})();
