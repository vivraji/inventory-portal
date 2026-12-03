function showComponentDetails(component) {
    const dialog = document.getElementById('componentDetails');
    dialog.querySelector('h2').textContent = component.name;
    dialog.querySelector('.inventory-number').textContent = component.inventory_number || '';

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
        const caption = document.createElement('figcaption');
        caption.textContent = label;
        figure.append(image, caption);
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
