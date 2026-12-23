import json,urllib.request,time,websocket
t=[x for x in json.load(urllib.request.urlopen('http://localhost:9222/json')) if x['type']=='page'][0]; print(t['url'])
w=websocket.create_connection(t['webSocketDebuggerUrl'],suppress_origin=True)
def ev(e):
    w.send(json.dumps(dict(id=1,method='Runtime.evaluate',params=dict(expression=e,returnByValue=True))))
    while True:
        r=json.loads(w.recv())
        if r.get('id')==1: return r['result']['result'].get('value',r)
print('VERSION',ev("AppCamping.versionApk()")); print('VOIX',ev("AppCamping.voixPrete()"),'possible',ev("Mouette.voixPossible()"))
print('PARLE',ev("Mouette.parler('Bonjour ! Je suis la mouette du camping. Tu m entends bien ?',true),'envoyé'"))
import subprocess
for i in range(12):
    time.sleep(.5); o=subprocess.run("adb shell dumpsys audio | grep -iE 'state:started' | head -3",shell=True,capture_output=True,text=True).stdout
    if o.strip(): print('SON EN COURS',o); break
else: print('AUCUN SON VU')
