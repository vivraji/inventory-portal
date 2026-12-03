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
    for (const [field, label] of [['image', 'Front'], ['image_back', 'Back']]) {
        const source = component[field] || '';
        if (!source.startsWith('/uploads/')) continue;

        const figure = document.createElement('figure');
        const image = document.createElement('img');
        image.src = source;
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
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    gallery.scrollLeft = 0;
}
