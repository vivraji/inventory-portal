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
    function applyIdentification(suggestion){
        metadata=parse(byId('form').elements.namedItem('catalog_data')?.value||JSON.stringify(metadata));
        metadata.identity={...(metadata.identity||{})};
        for(const [key,value] of Object.entries(suggestion.identity||{})){
            if(value&&!String(metadata.identity[key]||'').trim())metadata.identity[key]=String(value).trim();
            const input=byId('form').elements.namedItem('identity_'+key);
            if(input&&!String(input.value||'').trim()&&value)input.value=String(value).trim();
        }
        metadata.labels=metadata.labels||[];
        const labels=metadata.labels,known=new Set(labels.map(label=>label.text));
        for(const label of suggestion.labels||[])if(label.text&&!known.has(label.text)){
            metadata.labels.push({text:label.text,kind:label.kind||'manufacturer',source:'ai-identify',photo_index:label.photo_index});
            known.add(label.text);
        }
        const labelField=byId('form').elements.namedItem('label_text');
        if(labelField)labelField.value=metadata.labels.map(label=>label.text).join('\n');
        return metadata;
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
        box.append(node('h3','Inventory comparison'));
        box.append(node('p',review.catalog_scanned+' catalog identities searched · '+review.visually_reviewed+' candidates compared with photos.'));
        if(review.uncertainty)box.append(node('p',review.uncertainty,'evidence-warning'));
        const stale=!current(componentDraft());
        if(stale)box.append(node('p','Identifying details or photos changed. Run Identify & compare again before merging.','evidence-warning'));
        function renderFinding(finding,container){
            const saved=finding.component,card=node('article',undefined,'intake-match '+finding.classification);
            const reviewerName=opinion=>opinion.role==='primary'?opinion.provider+' · primary':opinion.provider;
            const title={exact:'Exact model match',related:'Related · different variant',different:'Different component',uncertain:'Needs more evidence'}[finding.classification];
            const confidence=finding.confidence==='unknown'?'Confidence not established':finding.confidence+' confidence';
            card.append(node('strong',title+(finding.classification==='different'?' · excluded':' · '+confidence)),node('h4',saved.inventory_number+' · '+saved.name));
            if(finding.primary_provider)card.append(node('p','Primary reviewer: '+finding.primary_provider,'field-help'));
            card.append(node('p','Storage recorded in this review: '+(saved.location||'Unassigned')+' · '+saved.quantity+' units.'));
            card.append(node('p',finding.reason));
            for(const opinion of finding.provider_findings||[])if(opinion.status!=='ok')card.append(node('p',reviewerName(opinion)+': '+(opinion.message||(opinion.error==='ValidationError'?'Invalid comparison response; review incomplete.':'Review unavailable ('+(opinion.error||'unknown error')+').')),'evidence-warning'));
            const evidence=node('details',undefined,'comparison-evidence');evidence.append(node('summary','Evidence, differences and reviewer findings'));
            for(const opinion of finding.provider_findings||[])evidence.append(node('p',reviewerName(opinion)+': '+(opinion.status==='ok'?opinion.classification+' · '+opinion.confidence+' · '+opinion.reason:opinion.message||opinion.error||'Review unavailable'),'field-help'));
            for(const text of [...finding.differences,...finding.missing_evidence,...(finding.identity_warnings||[])])evidence.append(node('p',text,'evidence-warning'));
            card.append(evidence);
            const actions=node('div',undefined,'actions');
            const compare=node('button','Compare details','btn');compare.type='button';compare.onclick=()=>showComparison({...componentDraft(),inventory_number:'Incoming component',image:photoEditor.slots()[0].preview,image_back:photoEditor.slots()[1].preview},saved);actions.append(compare);
            const details=node('button','View saved entry','btn');details.type='button';details.onclick=()=>showComponentDetails(saved);actions.append(details);
            if(finding.classification==='exact'&&finding.can_merge){const merge=node('button','Preview merge · add '+componentDraft().quantity+' units','btn primary');merge.type='button';merge.disabled=stale||busy;merge.onclick=()=>previewMerge(saved.id);actions.append(merge)}
            card.append(actions);container.append(card);
        }
        for(const finding of review.matches)renderFinding(finding,box);
        if(!review.matches.length)box.append(node('p','No confirmed exact or related match was found. Review the identification and save a new entry.'));
        if(review.unresolved?.length){const section=node('details',undefined,'unresolved-comparisons');section.append(node('summary','Unresolved comparisons · not confirmed matches'));for(const finding of review.unresolved)renderFinding(finding,section);box.append(section)}
        if(review.rejected?.length){const section=node('details',undefined,'rejected-comparisons');section.append(node('summary','Excluded comparisons ('+review.rejected.length+') · different components'));for(const finding of review.rejected)renderFinding(finding,section);box.append(section)}
        if(review.excluded?.length){const section=node('details');section.append(node('summary','Excluded by identifying evidence ('+review.excluded.length+')'));for(const item of review.excluded)section.append(node('p',item.inventory_number+' · '+item.reason));box.append(section)}
        const separate=node('button',review.matches.length||review.unresolved?.length?'Save as a separate entry':'Save new component','btn');separate.type='button';separate.onclick=event=>{separateKey=key(componentDraft());save(event,true)};box.append(separate);
    }
    function applyReview(value,version){
        if(version!==formVersion){status('The review finished, but the form changed. Your edits were kept. Run a new review to compare the updated evidence.');return}
        if(value.status==='saved'||value.status==='merged'){status('This arrival was already saved or merged. It cannot add stock again.');return}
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
    async function recoverLatest(){
        if(busy)return;setBusy(true);
        try{
            const value=await api('/api/intake/reviews/latest');
            if(value.status==='merged'||value.status==='saved'){status('The latest arrival was already '+value.status+'. It cannot be added twice.');return}
            const form=byId('form');
            if((editing||form.elements.namedItem('name').value||photoEditor.slots().some(p=>p.path||p.file))&&!confirm('Replace the current draft with the last saved comparison? No AI calls or stock changes will be made.'))return;
            form.reset();editing=value.source_component_id||null;formVersion++;
            const saved=components.find(c=>c.id===editing);
            byId('formTitle').textContent=editing?'Edit component':'Add component';
            byId('inventoryNumber').textContent=saved?.inventory_number||'Inventory number assigned when saved';
            byId('deleteBtn').style.display=editing?'inline-block':'none';clearSimilarWarning();showSaveError('');
            for(const field of form.elements)if(field.name&&value.draft[field.name]!==undefined)field.value=value.draft[field.name];
            const refs=parse(value.draft.catalog_data).photos||[];
            photoEditor.reset([value.draft.image||'',value.draft.image_back||''],refs.filter(p=>p!==value.draft.image&&p!==value.draft.image_back).slice(0,4));
            pendingReview={id:value.review_id,version:formVersion};applyReview(value,formVersion);
            status('Saved comparison recovered and checked with current rules. No new AI calls or stock changes were made.');
        }catch(error){status(error.message);toast(error.message)}finally{setBusy(false);if(review)render()}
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
            const route=result.provider===result.summarizer?'Provider: '+result.provider:'Source search: '+result.provider+' · synthesis: '+result.summarizer;
            box.append(node('h4','Researched uses · review before adding'),node('p',route,'field-help'),node('p',result.summary));
            for(const use of result.use_cases){box.append(node('h4',use.title+' · '+use.compatibility.replaceAll('_',' ')),node('p',use.description));if(use.requirements)box.append(node('p','Needs: '+use.requirements));if(use.limitations)box.append(node('p','Limits: '+use.limitations))}
            const refs=node('ul');for(const source of result.sources){const li=node('li'),link=node('a',source.title);if(safeReferenceURL(source.url)){link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';li.append(link);refs.append(li)}}box.append(refs);
            if(result.uncertainty)box.append(node('p',result.uncertainty,'evidence-warning'));
            const use=node('button','Append these use cases and references','btn');use.type='button';use.onclick=()=>{
                const field=byId('form').elements.namedItem('use_case');const text=[field.value.trim(),research.use_case].filter(Boolean).join('\n\n');
                if(text.length>30000){toast('Combined use cases exceed 30000 characters. Review the existing text before appending.');return}
                field.value=text;metadata.sources=unique([...(metadata.sources||[]),...research.sources]);metadata.use_cases=unique([...(metadata.use_cases||[]),...research.use_cases]);
                metadata.research={provider:research.provider,summarizer:research.summarizer,researched_at:research.researched_at,uncertainty:research.uncertainty};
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
    return {reset,collect,applyIdentification,persist,analyze,checkPending,recoverLatest,previewMerge,confirmMerge,researchUses,render,
        get busy(){return busy},current,
        invalidatePhotos(){reviewKey='';if(review)render()},
        separateApproved(draft){return separateKey===key(draft)},
        hasExact(draft){return current(draft)&&review.matches.some(m=>m.classification==='exact')},
        nonExactReviewed(draft){return current(draft)&&!review.matches.some(m=>m.classification==='exact')&&!review.unresolved?.length}};
})();
