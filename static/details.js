function viewComponentPhoto(source) {
    const viewer = document.getElementById('photoViewer');
    const image = viewer.querySelector('img');
    const scrollArea = viewer.querySelector('.photo-viewer-scroll');
    const zoom = viewer.querySelector('#photoOriginalSize');
    image.src = source.src;
    image.alt = source.alt;
    viewer.querySelector('h2').textContent = source.alt;
    scrollArea.classList.remove('original-size');
    zoom.setAttribute('aria-pressed', 'false');
    zoom.textContent = 'Original size';
    zoom.onclick = () => {
        const enlarged = scrollArea.classList.toggle('original-size');
        zoom.setAttribute('aria-pressed', String(enlarged));
        zoom.textContent = enlarged ? 'Fit to screen' : 'Original size';
    };
    viewer.showModal();
    scrollArea.scrollTo(0, 0);
}

function showComponentDetails(component) {
    const dialog = document.getElementById('componentDetails');
    dialog.querySelector('h2').textContent = component.name;
    dialog.querySelector('.inventory-number').textContent = component.inventory_number || '';
    const example = dialog.querySelector('#detailExample');
    const text = component.use_case?.trim() || 'No example has been added yet.';
    example.replaceChildren();
    for (const line of text.split('\n')) {
        if (example.childNodes.length) example.append('\n');
        if (!/^https:\/\/[^\s]+$/i.test(line)) {
            example.append(line);
            continue;
        }
        const link = document.createElement('a');
        link.href = line;
        link.textContent = line;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        example.append(link);
    }

    const gallery = dialog.querySelector('.detail-photos');
    const controls = dialog.querySelector('.photo-controls');
    gallery.replaceChildren();
    controls.replaceChildren();
    const references=componentCatalog(component);
    const photoEntries=[['image','Front'],['image_back','Back']].filter(([field])=>component[field]).map(([field,label])=>[component[field],label]);
    for(const path of references.photos||[])if(!photoEntries.some(([saved])=>saved===path))photoEntries.push([path,'Reference '+(photoEntries.length+1)]);
    for (const [source, label] of photoEntries) {
        if (!source.startsWith('/uploads/')) continue;

        const figure = document.createElement('figure');
        const image = document.createElement('img');
        image.src = source;
        image.loading='lazy';
        image.alt = component.name + ' — ' + label.toLowerCase();
        const caption = document.createElement('span');
        caption.textContent = label + ' · View full size';
        const view = document.createElement('button');
        view.type = 'button';
        view.className = 'photo-view-button';
        view.setAttribute('aria-label', 'View ' + label.toLowerCase() + ' photo');
        view.onclick = () => viewComponentPhoto(image);
        view.append(image, caption);
        figure.append(view);
        gallery.append(figure);

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn';
        button.textContent = label;
        button.onclick = () => gallery.scrollBy({left: figure.getBoundingClientRect().left - gallery.getBoundingClientRect().left});
        controls.append(button);
    }
    controls.hidden = gallery.childElementCount < 2;
    gallery.hidden = !gallery.childElementCount;
    dialog.querySelector('.no-detail-photos').hidden = !gallery.hidden;

    const fields = dialog.querySelector('dl');
    fields.replaceChildren();
    for (const [key, label] of [...componentDetailFields, ['created_at', 'Added'], ['updated_at', 'Last updated']]) {
        if (key === 'use_case') continue;
        const term = document.createElement('dt');
        term.textContent = label;
        const description = document.createElement('dd');
        const value = String(component[key] ?? '');
        if (key === 'datasheet' && /^https?:\/\//i.test(value)) {
            const link = document.createElement('a');
            link.href = value;
            link.textContent = value;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            description.append(link);
        } else {
            description.textContent = value || '—';
        }
        fields.append(term, description);
    }

    dialog.querySelector('.edit-details').onclick = () => {
        dialog.close();
        if (components.some(record => record.id === component.id)) openForm(component.id);
        else toast('This component is no longer available.');
    };
    let evidence=dialog.querySelector('#componentEvidence');
    if(!evidence){evidence=document.createElement('details');evidence.id='componentEvidence';evidence.className='component-evidence';dialog.append(evidence)}
    evidence.replaceChildren();evidence.open=false;
    const summary=document.createElement('summary');summary.textContent='Identity, labels, sources and merged arrivals';evidence.append(summary);
    for(const [field,value] of Object.entries(references.identity||{})){
        if(!value)continue;const line=document.createElement('p');line.textContent=field.replaceAll('_',' ')+': '+value;evidence.append(line);
    }
    for(const label of references.labels||[]){
        const text=document.createElement('p');text.className='original-label';text.textContent=label.text;evidence.append(text);
        if(String(label.photo||'').startsWith('/uploads/')){const button=document.createElement('button');button.type='button';button.className='btn';button.textContent='View original label photo';button.onclick=()=>{const image=document.createElement('img');image.src=label.photo;image.alt='Manufacturer label · '+component.name;viewComponentPhoto(image)};evidence.append(button)}
    }
    for(const source of references.sources||[]){
        let url;try{url=new URL(source.url)}catch{continue}if(url.protocol!=='https:'||url.username||url.password)continue;
        const p=document.createElement('p'),link=document.createElement('a');link.href=url.href;link.textContent=(source.kind==='github'?'GitHub · ':'')+source.title;link.target='_blank';link.rel='noopener noreferrer';p.append(link);evidence.append(p);
    }
    if(references.research?.uncertainty){const caveat=document.createElement('p');caveat.textContent=references.research.uncertainty;caveat.className='evidence-warning';evidence.append(caveat)}
    const history=document.createElement('div'),load=document.createElement('button');load.type='button';load.className='btn';load.textContent='Show merged arrivals and original descriptions';
    load.onclick=async()=>{
        load.disabled=true;history.replaceChildren();
        try{
            const items=await api('/api/components/'+encodeURIComponent(component.id)+'/merge-history');
            if(!items.length){const p=document.createElement('p');p.textContent='No merged arrivals have been recorded.';history.append(p)}
            for(const item of items){const block=document.createElement('section');block.className='merge-history-entry';const heading=document.createElement('h4');heading.textContent=item.receipt.before+' + '+item.receipt.added+' = '+item.receipt.after+' units · '+(item.receipt.location||'Unassigned')+' · '+item.created_at;block.append(heading);
                for(const [label,record] of [['Original entry',item.before],['Incoming arrival',item.incoming]]){const h=document.createElement('h4');h.textContent=label;const p=document.createElement('p');p.textContent=record.notes||'No description';block.append(h,p);for(const [key,title] of [['manufacturer','Manufacturer'],['model','Model'],['location','Entered storage'],['vendor','Vendor'],['price','Unit price'],['project','Project'],['datasheet','Datasheet']]){const detail=document.createElement('p');detail.textContent=title+': '+(record[key]??'—');block.append(detail)}}history.append(block)}
        }catch(error){const p=document.createElement('p');p.textContent=error.message;history.append(p);load.disabled=false}
    };evidence.append(load,history);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    gallery.scrollLeft = 0;
}
