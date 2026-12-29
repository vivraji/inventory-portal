"""Real temporary portal; AI responses only are mocked. Started by browser tests."""
import io
import json
import sys
import uuid
from pathlib import Path

from PIL import Image
import uvicorn

root=Path(sys.argv[1]).resolve()
sys.path.insert(0,str(root))
import app

assert app.ROOT==root
calls={'identification':0,'comparison':0}
png=io.BytesIO();Image.new('RGB',(32,24),'green').save(png,format='PNG')
mini={'chip':'ESP32-C3','board':'ESP32-C3 Super Mini','form_factor':'Super Mini','flash':'4 MB'}
devkit={**mini,'board':'ESP32-C3 DevKitM-1','form_factor':'DevKit'}

def seed(name,model,identity,quantity):
    photo='/uploads/'+uuid.uuid4().hex+'.png';(app.UPLOADS/photo.rsplit('/',1)[1]).write_bytes(png.getvalue())
    values=app.Component(name=name,model=model,manufacturer='Fixture maker',quantity=quantity,location='A-1A.1',image=photo,
                         notes='Original retained description.',catalog_data=json.dumps({'identity':identity,'photos':[photo]})).model_dump()
    ident=uuid.uuid4().hex;stamp=app.now()
    with app.db() as con:
        con.execute('INSERT INTO components (id,'+','.join(app.FIELDS)+',created_at,updated_at) VALUES ('+','.join('?' for _ in range(len(app.FIELDS)+3))+')',
                    [ident,*[values[k] for k in app.FIELDS],stamp,stamp])
        con.execute('INSERT INTO inventory_numbers (component_id) VALUES (?)',(ident,))
        return app.get_component(con,ident)

seed('ESP32-C3 Super Mini','ESP32-C3 Super Mini',mini,3)
seed('TFT LCD display ST7735','DISPLAY-A',{'chip':'ST7789','function':'color LCD display','interfaces':'SPI'},2)

async def identify(system,prompt,model,images=(),audit=None):
    calls['identification']+=1
    assert model is app.intel.IntakeIdentification
    incoming=json.loads(prompt)['incoming']
    lidar='lidar' in incoming['name'].lower()
    identity={'function':'LiDAR distance sensing','form_factor':'cylindrical assembly','interfaces':'5-wire cable'} if lidar else devkit if 'devkit' in incoming['name'].lower() else mini
    return app.intel.IntakeIdentification(name=incoming['name'],model=incoming.get('model') or incoming['name'],identity=app.intel.Identity(**identity),
        manufacturer='Fixture maker',notes='Identified fixture.',confidence='high',candidates=[]),'claude'

async def compare(provider,system,prompt,model,images=(),**kwargs):
    calls['comparison']+=1
    data=json.loads(prompt);incoming=data['incoming'];failed='FAIL' in incoming['notes']
    if failed and provider=='openai':
        return {},app.intel.MatchFindings.model_validate({})
    matches=[]
    for target in data['candidates']:
        different='NEGATIVE' in incoming['notes']
        same=app.intel.catalog(incoming['catalog_data'])['identity']['board']==app.intel.catalog(target['catalog_data'])['identity']['board']
        verdict='different' if different else 'exact' if same else 'related'
        matches.append(app.intel.MatchFinding(inventory_number=target['inventory_number'],classification=verdict,confidence='high',
            reason='Fixture visual finding: '+verdict,existing_identity=app.intel.Identity(**app.intel.catalog(target['catalog_data'])['identity']),
            merged_description='Polished combined description. Original retained description. New arrival.'))
    return {},app.intel.MatchFindings(matches=matches)

app.intel.ai_json=identify
app.intel.provider_request=compare

@app.app.get('/__fixture/calls')
def counts():
    return calls

uvicorn.run(app.app,host='127.0.0.1',port=int(sys.argv[2]),log_level='error')
