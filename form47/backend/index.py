import os, json, re, urllib.request, urllib.parse, base64

def handler(event, context):
    origin = (event.get('headers') or {}).get('origin') or (event.get('headers') or {}).get('Origin')
    allowed = os.environ.get('SITE_ORIGIN', 'https://antonportfolio.ru')
    headers = {'Content-Type':'application/json','Access-Control-Allow-Origin':allowed,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'}
    def reply(status, ok):
        return {'statusCode':status,'headers':headers,'body':json.dumps({'ok':ok})}
    if origin != allowed:
        return reply(403, False)
    method = event.get('httpMethod')
    if method == 'OPTIONS':
        return reply(204, True)
    if method != 'POST':
        return reply(405, False)
    try:
        raw = event.get('body') or ''
        if event.get('isBase64Encoded'):
            raw = base64.b64decode(raw).decode('utf-8')
        if len(raw)>6000:
            return reply(413, False)
        data = json.loads(raw)
        name = data['name'].strip()
        phone = data['phone'].strip()
        estimate = data['estimate'].strip()
        if data.get('website') or not data.get('consent') or not 1<=len(name)<=80 or not re.fullmatch(r'[+0-9 ()-]{7,30}',phone) or not 1<=len(estimate)<=3000:
            return reply(400, False)
    except (ValueError, KeyError, TypeError, AttributeError):
        return reply(400, False)
    try:
        payload = urllib.parse.urlencode({'chat_id':os.environ['TELEGRAM_CHAT_ID'],'text':'Новая заявка FORM 47\nИмя: '+name+'\nТелефон: '+phone+'\n\n'+estimate}).encode()
        request = urllib.request.Request('https://api.telegram.org/bot'+os.environ['TELEGRAM_BOT_TOKEN']+'/sendMessage',data=payload)
        with urllib.request.urlopen(request,timeout=8) as response:
            ok = json.load(response).get('ok') is True
        return reply(200 if ok else 502,ok)
    except Exception:
        return reply(502,False)
