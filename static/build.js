// Report the packaged server build without delaying inventory initialization.
(async () => {
    const badges = [...document.querySelectorAll('[data-build-info],#buildInfo')];
    if (!badges.length) return;
    try {
        const response = await fetch('/api/build', {cache:'no-store',signal:AbortSignal.timeout(10000)});
        if (!response.ok) throw Error('Build unavailable');
        const build = await response.json();
        if (!Number.isSafeInteger(build.build_number) || build.build_number < 1) throw Error('Invalid build');
        for(const badge of badges)badge.textContent = 'Build '+build.build_number+' · Release notes';
    } catch {
        for(const badge of badges)badge.textContent = 'Build unavailable · Release notes';
    }
})();
