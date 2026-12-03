const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = vm.createContext({});
vm.runInContext(fs.readFileSync('static/search.js','utf8'),context);
test('all metadata, prefixes and common typos match the shared API search contract',()=>{
    const cases=JSON.parse(fs.readFileSync('tests/search-cases.json','utf8'));
    for(const {record,queries} of cases)
        for(const [query,expected] of Object.entries(queries))
            assert.equal(context.componentMatchesSearch(record,query),expected,JSON.stringify({record,query}));
});

test('bin lookup matches the stored location or its final bin label', () => {
    const matchesBin = context.componentMatchesBin;
    const component = {location: 'Drawer A / Bin 03', model: '103'};
    for (const query of ['', ' 03 ', 'bIN 03', 'drawer a / bin 03']) {
        assert.equal(matchesBin(component, query), true, query);
    }
    for (const query of ['3', '103', 'Drawer A', '033']) {
        assert.equal(matchesBin(component, query), false, query);
    }
    assert.equal(matchesBin({location: 'A-03'}, 'Bin A-03'), true);
    assert.equal(matchesBin({location: 'Bin 030'}, '03'), false);
    assert.equal(matchesBin({location: ''}, '03'), false);
});

test('slot codes format automatically and parent bins find both slots', () => {
    const input = {value: 'a1a2'};
    context.formatBinInput(input);
    assert.equal(input.value, 'A-1A.2');
    assert.equal(context.canonicalBinCode(' a - 5 e . 1 '), 'A-5E.1');
    assert.equal(context.componentMatchesBin({location: 'Drawer / Bin a-1a.2'}, 'a1a'), true);
    assert.equal(context.componentMatchesBin({location: 'A-1A.2'}, 'A-1A.1'), false);
    const legacy = {value: 'Drawer A / Bin 03'};
    context.formatBinInput(legacy);
    assert.equal(legacy.value, 'Drawer A / Bin 03');
});

test('open bins enumerate all 50 slots and exclude each assigned slot once', () => {
    const all = Array.from(context.binAvailability([]).open);
    assert.equal(new Set(all).size, 50);
    assert.deepEqual(all.slice(0, 4), ['A-1A.1', 'A-1A.2', 'A-2A.1', 'A-2A.2']);
    assert.equal(all.at(-1), 'A-5E.2');

    const records = [
        {location: 'A-1A.1', quantity: 0},
        {location: 'Drawer / Bin a1a1', quantity: 5},
        {location: 'A-5E.2', quantity: 1},
        {location: 'Bin 03', quantity: 1}
    ];
    assert.deepEqual(Array.from(context.binAvailability(records).open),
        all.filter(slot => slot !== 'A-1A.1' && slot !== 'A-5E.2'));
    assert.equal(context.binAvailability(all.map(location => ({location}))).open.length, 0);
    const ambiguous = context.binAvailability([...records, {location: 'A-1A'}]);
    assert.equal(ambiguous.open.includes('A-1A.2'), false);
    assert.deepEqual(Array.from(ambiguous.needsAssignment), ['A-1A']);
});
