"""
数据流转测试（只在本机的测试环境里跑，不要对着正式服务器跑）。

把建单 → 认领 / 指派 → 打卡 → 收费确认 → 完工 → 退回 → 验收闭环，以及暂停、转交、作废、
销售的客户、主管统计、总经理只看不操作，整套通过 HTTP 接口走一遍，逐项打印 PASS / FAIL。

怎么跑：
  1. 在一个空目录里放 appsettings.json、appsettings.Development.json，建好 data/ 和 wwwroot/admin/ 两个空目录
  2. 在这个目录里启动：
       ASPNETCORE_ENVIRONMENT=Development WeChat__MockMode=true Urls=http://127.0.0.1:5099 \
         dotnet <项目>/bin/Debug/net8.0/Huotong.AfterSales.Api.dll
     （Development 会灌种子数据；MockMode 才有 dev-login，脚本靠它拿各个角色的登录令牌）
  3. python3 flow-test.py
每次跑之前要用全新的数据库（脚本会新建几个固定手机号的账号）。
"""
import json, urllib.request, urllib.error, uuid, sys, base64, zlib, struct
B='http://127.0.0.1:5099'
res=[]
def call(tok, method, path, body=None, raw=None, ctype='application/json'):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else (b'{}' if method!='GET' else None))
    req = urllib.request.Request(B+path, data=data, method=method)
    if data is not None: req.add_header('Content-Type', ctype)
    if tok: req.add_header('Authorization','Bearer '+tok)
    try:
        with urllib.request.urlopen(req, timeout=20) as r: return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        t=e.read()
        try: return e.code, json.loads(t)
        except Exception: return e.code, {'message': t[:200].decode('utf-8','replace')}
def ok(name, cond, extra=''):
    res.append((name, bool(cond), extra)); print(('PASS ' if cond else 'FAIL ')+name+((' — '+str(extra)) if (extra and not cond) else ''))
def must(name, r, want=200):
    code, j = r
    good = code==want and (want!=200 or j.get('code')==0)
    ok(name, good, f"{code} {j.get('message')}")
    return j.get('data') if good else None
def login(phone):
    c,j=call(None,'POST','/api/auth/dev-login',{'phone':phone}); assert c==200, (phone,c,j); return j['data']['token'], j['data']['user']
def png():
    w,h=64,48; row=b'\x00'+b'\xb0\xb8\xc8'*w; raw=row*h
    def ch(t,d): c=struct.pack('>I',len(d))+t+d; return c+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
    return b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+ch(b'IDAT',zlib.compress(raw))+ch(b'IEND',b'')
def upload(tok, category, name='t.png', content=None):
    bd='----b'+uuid.uuid4().hex; content=content or png()
    body=(f'--{bd}\r\nContent-Disposition: form-data; name="category"\r\n\r\n{category}\r\n--{bd}\r\nContent-Disposition: form-data; name="file"; filename="{name}"\r\nContent-Type: application/octet-stream\r\n\r\n').encode()+content+f'\r\n--{bd}--\r\n'.encode()
    c,j=call(tok,'POST','/api/files',raw=body,ctype='multipart/form-data; boundary='+bd)
    if c!=200: print('   upload failed',category,c,j.get('message')); return None
    return j['data']['id']
def order(customer, service='Remote', urgency='Normal', **kw):
    b=dict(source='SalesReferral',problemType='Fault',urgency=urgency,serviceType=service,customerName=customer,contactName='张工',contactPhone='13800001234',
           address='苏州市工业园区星湖街 1 号',latitude=31.30,longitude=120.72,projectNo='HT-FLOW-1',satSigned=True,satDate='2025-01-20',
           devices=[{'name':'高压反应釜','sn':'SN-F1','model':'HTR-250'}],faultTime='12月3日 下午',symptom='升温到 180℃ 不再加热',customerTried='重启',siteEnvironment='通风橱')
    b.update(kw); return b

sup,supU=login('13900000001'); min_,minU=login('13900000010'); lei,leiU=login('13900000011')
# 找两位工程师
c,j=call(sup,'GET','/api/engineers'); engs=[e['user'] for e in j['data']]
c,j=call(sup,'GET','/api/admin/employees'); emps=j['data'] if isinstance(j['data'],list) else j['data'].get('items',[])
phone={e['id']:e['phone'] for e in emps}
# 种子数据里的工程师有的还在别的客户现场，这里新建两位干净的
for n,p in [('流程-工程师甲','13911110003'),('流程-工程师乙','13911110004')]:
    cc,jj=call(sup,'POST','/api/admin/employees',{'name':n,'phone':p,'position':'Engineer','department':'售后部门'}); assert cc==200,(cc,jj)
t1,e1=login('13911110003'); t2,e2=login('13911110004')
print('engineers:',e1['name'],e2['name'])
# 建销售总监、总经理
r=call(sup,'POST','/api/admin/employees',{'name':'流程-销售总监','phone':'13911110001','position':'SalesManager','department':'销售部门'}); must('后台新建销售主管账号',r)
r=call(sup,'POST','/api/admin/employees',{'name':'流程-总经理','phone':'13911110002','position':'GeneralManager','department':'总经办','isAdmin':True,'canApprove':True}); d=must('后台新建总经理账号',r)
ok('总经理账号不带管理员和审批权限', d and d.get('isAdmin')==False and d.get('canApprove')==False, d)
dirT,_=login('13911110001'); boss,bossU=login('13911110002')
ok('总经理登录后角色是 Boss', bossU.get('role')=='Boss', bossU.get('role'))

print('\n== 一 远程工单：建单 → 认领 → 收费确认四步 → 完工 → 验收闭环 ==')
d=must('销售建远程工单', call(min_,'POST','/api/orders',order('流程-远程客户'))); oid=d['id']
ok('建完是待认领', d['status']=='Pending', d['status'])
must('工程师在大厅能看到', call(t1,'GET','/api/orders/hall'))
d=must('工程师认领', call(t1,'POST',f'/api/orders/{oid}/claim')); ok('认领后待启动', d and d['status']=='Accepted')
c,j=call(t2,'POST',f'/api/orders/{oid}/claim'); ok('别人不能重复认领', c!=200, j.get('message'))
d=must('工程师开始处理', call(t1,'POST',f'/api/orders/{oid}/start')); ok('开始后处理中', d and d['status']=='InProgress')
must('写今天的工作', call(t1,'POST',f'/api/orders/{oid}/work-logs',{'content':'远程指导客户检查加热棒接线'}))
d=must('工程师判断要收费，交给销售', call(t1,'POST',f'/api/orders/{oid}/charge/decide',{'charge':True,'reason':'过保，需更换温控模块','salesId':minU['id']}))
c,j=call(min_,'GET','/api/orders/charge-todos'); ok('销售的待处理收费里有这张', c==200 and any(x['orderId']==oid for x in j['data']), j.get('message'))
c,j=call(lei,'POST',f'/api/orders/{oid}/charge/quote',{'amount':1000}); ok('别的销售不能替他报价', c!=200, j.get('message'))
must('销售报价 3200', call(min_,'POST',f'/api/orders/{oid}/charge/quote',{'amount':3200,'note':'含上门'}))
c,j=call(min_,'POST',f'/api/orders/{oid}/charge/review',{'approve':True,'paid':True}); ok('普通销售不能审核', c!=200, j.get('message'))
must('销售总监退回', call(dirT,'POST',f'/api/orders/{oid}/charge/review',{'approve':False,'note':'单价偏高'}))
must('销售改价 2800 再提交', call(min_,'POST',f'/api/orders/{oid}/charge/quote',{'amount':2800}))
must('销售总监审核通过（已付款）', call(dirT,'POST',f'/api/orders/{oid}/charge/review',{'approve':True,'paid':True}))
d=must('售后主管确认收费', call(sup,'POST',f'/api/orders/{oid}/charge/confirm',{'approve':True}))
ok('确认后工单价格是 2800', d and float(d.get('price') or 0)==2800 and d.get('priceSet')==True, (d or {}).get('price'))
c,j=call(t1,'POST',f'/api/orders/{oid}/complete',{'formVersion':2,'faultCause':'接线氧化'}); ok('完工缺必填项会被拦住', c!=200, j.get('message'))
p1=upload(t1,'ProcessPhoto')
d=must('工程师提交完工', call(t1,'POST',f'/api/orders/{oid}/complete',{'formVersion':2,'faultCause':'接线端子氧化','solution':'指导客户更换端子','runStatus':'Normal','customerConfirm':'电话确认','processPhotoIds':[p1] if p1 else []}))
ok('提交后待验收', d and d['status']=='Submitted', (d or {}).get('status'))
c,j=call(min_,'POST',f'/api/orders/{oid}/close'); ok('销售不能验收', c!=200, j.get('message'))
d=must('主管验收闭环', call(sup,'POST',f'/api/orders/{oid}/close',{'note':'OK'})); ok('闭环', d and d['status']=='Closed', (d or {}).get('status'))

print('\n== 二 上门工单：主管指派带协助人 → 到场 / 离场打卡 → 完工被退回 → 重新提交 → 定价 → 闭环 ==')
d=must('销售建紧急上门工单', call(lei,'POST','/api/orders',order('流程-上门客户','Onsite','Urgent'))); o2=d['id']
d=must('主管指派并加协助人', call(sup,'POST',f'/api/orders/{o2}/assign',{'engineerId':e1['id'],'assistantIds':[e2['id']]}))
ok('指派后待启动、协助人 1 位', d and d['status']=='Accepted' and len(d.get('assistants') or [])==1, d and d.get('status'))
ph=upload(t1,'PunchPhoto')
d=must('负责人到场打卡', call(t1,'POST','/api/punches',{'orderId':o2,'kind':'Arrive','latitude':31.3001,'longitude':120.7201,'address':'星湖街 1 号','photoFileId':ph,'formVersion':2}))
c,j=call(t1,'GET',f'/api/orders/{o2}'); ok('第一次到场后自动变处理中', j['data']['status']=='InProgress', j['data']['status'])
ph2=upload(t1,'PunchPhoto')
c,j=call(t1,'POST','/api/punches',{'orderId':o2,'kind':'Leave','latitude':31.3001,'longitude':120.7201,'address':'星湖街 1 号','photoFileId':ph2,'formVersion':2}); ok('离场不写今天的工作会被拦住', c!=200, j.get('message'))
ph2=upload(t1,'PunchPhoto')
must('写了工作内容后离场打卡', call(t1,'POST','/api/punches',{'orderId':o2,'kind':'Leave','latitude':31.3001,'longitude':120.7201,'address':'星湖街 1 号','photoFileId':ph2,'formVersion':2,'workContent':'更换加热管，测试升温正常'}))
ph3=upload(t2,'PunchPhoto')
must('协助人也能到场打卡', call(t2,'POST','/api/punches',{'orderId':o2,'kind':'Arrive','latitude':31.3001,'longitude':120.7201,'address':'星湖街 1 号','photoFileId':ph3,'formVersion':2}))
ph4=upload(t2,'PunchPhoto')
must('协助人离场打卡', call(t2,'POST','/api/punches',{'orderId':o2,'kind':'Leave','latitude':31.3001,'longitude':120.7201,'address':'星湖街 1 号','photoFileId':ph4,'formVersion':2,'workContent':'协助更换'}))
c,j=call(t2,'POST',f'/api/orders/{o2}/complete',{'formVersion':2}); ok('协助人不能提交完工', c!=200, j.get('message'))
bf=upload(t1,'ProcessPhoto'); af=upload(t1,'ProcessPhoto'); form=upload(t1,'Attachment','登记表.png')
body={'formVersion':2,'faultCause':'加热管老化','solution':'更换加热管','runStatus':'Normal','beforePhotoIds':[bf],'afterPhotoIds':[af],'repairFormIds':[form]}
c,j=call(t1,'POST',f'/api/orders/{o2}/charge/decide',{'charge':False}); print('   收费判断（不收费）:',c,j.get('message'))
d=must('负责人提交完工（维修前后照片 + 登记表）', call(t1,'POST',f'/api/orders/{o2}/complete',body))
d=must('主管退回完工', call(sup,'POST',f'/api/orders/{o2}/reject',{'reason':'缺一张维修后照片'})); ok('退回后回到处理中', d and d['status']=='InProgress', (d or {}).get('status'))
bf=upload(t1,'ProcessPhoto'); af=upload(t1,'ProcessPhoto'); body['beforePhotoIds']=[bf]; body['afterPhotoIds']=[af]; body['repairFormIds']=[]
d=must('负责人重新提交（登记表之前传过，不用再传）', call(t1,'POST',f'/api/orders/{o2}/complete',body))
c,j=call(sup,'GET',f'/api/orders/{o2}'); dd=j['data']; print('   待验收时：priceSet =',dd.get('priceSet'),' actions =',dd.get('actions'))
if 'close' not in (dd.get('actions') or []):
    must('主管定价（保内免费）', call(sup,'POST',f'/api/orders/{o2}/price',{'price':0}))
d=must('主管验收闭环', call(sup,'POST',f'/api/orders/{o2}/close')); ok('闭环', d and d['status']=='Closed', (d or {}).get('status'))
c,j=call(sup,'GET',f'/api/hours/month?engineerId={e1["id"]}'); ok('负责人的工时里有这次现场记录', c==200 and j['data'].get('totalMinutes') is not None, j.get('message'))

print('\n== 三 暂停申请、转交、作废 ==')
d=must('销售再建一张远程工单', call(min_,'POST','/api/orders',order('流程-暂停转交'))); o3=d['id']
must('工程师认领', call(t1,'POST',f'/api/orders/{o3}/claim')); must('开始处理', call(t1,'POST',f'/api/orders/{o3}/start'))
d=must('工程师申请暂停（等备件）', call(t1,'POST',f'/api/orders/{o3}/hold-requests',{'reasonType':'WaitParts','note':'进口密封件'}))
reqs=[r for r in (d.get('requests') or []) if r.get('status')=='Pending']; ok('详情里有一条待审批的申请', len(reqs)==1, d.get('requests'))
c,j=call(sup,'GET','/api/home/supervisor'); ok('主管首页待处理里有这条暂停申请', any(t['type']=='HoldRequest' and t['orderId']==o3 for t in j['data']['todos']))
d=must('主管同意暂停', call(sup,'POST',f'/api/orders/{o3}/requests/{reqs[0]["id"]}/approve')) if reqs else None
ok('同意后工单暂停', d and d['status']=='OnHold', (d or {}).get('status'))
d=must('主管恢复', call(sup,'POST',f'/api/orders/{o3}/resume')); ok('恢复后回到处理中', d and d['status']=='InProgress', (d or {}).get('status'))
d=must('负责人转交给另一位工程师', call(t1,'POST',f'/api/orders/{o3}/transfers',{'engineerId':e2['id'],'reason':'明天请假'}))
tr=(d or {}).get('pendingTransfer') or {}
c,j=call(t1,'GET',f'/api/orders/{o3}'); ok('对方确认前，负责人还是原来的人', j['data']['assignee']['id']==e1['id'])
d=must('对方接受转交', call(t2,'POST',f'/api/orders/{o3}/transfers/{tr.get("id")}/accept')); ok('接受后负责人换成对方', d and d['assignee']['id']==e2['id'], d and d.get('assignee'))
c,j=call(t1,'GET',f'/api/orders/{o3}'); ok('原负责人还能看这张单（已退出）', c==200 and j['data'].get('myRole')=='Former', j.get('message') or j['data'].get('myRole'))
d=must('销售建一张单用来作废', call(min_,'POST','/api/orders',order('流程-作废'))); o4=d['id']
d=must('主管作废', call(sup,'POST',f'/api/orders/{o4}/void',{'reason':'客户取消'})); ok('作废', d and d['status']=='Voided', (d or {}).get('status'))

print('\n== 四 销售的客户 ==')
c,j=call(min_,'GET','/api/customers'); names=[x['name'] for x in j['data']]
ok('销售打开客户，自己提过单的客户自动出现', '流程-远程客户' in names and '流程-暂停转交' in names, names[:6])
ok('别的销售的客户看不到', '流程-上门客户' not in names)
ok('作废的单不算客户', '流程-作废' not in names)
d=must('销售新建客户', call(min_,'POST','/api/customers',{'name':'流程-手建客户','contactName':'李工','contactPhone':'13900005678','projectNo':'HT-9','devices':[{'name':'搅拌反应器','model':'HTS-100'}]})); cid=d['id']
c,j=call(lei,'GET',f'/api/customers/{cid}'); ok('别的销售打不开这个客户', c==404, f"{c} {j.get('message')}")
c,j=call(t1,'GET','/api/customers'); ok('工程师不能用客户功能', c==403, c)
far=[x for x in call(min_,'GET','/api/customers')[1]['data'] if x['name']=='流程-远程客户'][0]
d=must('客户详情', call(min_,'GET',f'/api/customers/{far["id"]}')); ok('详情里有 1 张报修记录、累计收费 2800、名称锁定', d and d['orderCount']==1 and float(d['chargeTotal'])==2800 and d['nameLocked'], d and (d['orderCount'],d['chargeTotal'],d['nameLocked']))

print('\n== 五 主管统计 ==')
d=must('主管看本月统计', call(sup,'GET','/api/stats/month'))
ov=d['overview']; ok('概览自洽：新建 = 已闭环 + 进行中 = 现场 + 远程 + 返厂', ov['created']==ov['closed']+ov['active']==ov['onsite']+ov['remote']+ov['factory'], ov)
ok('收费页签里有 2800 那张', any(float(x.get('amount') or 0)==2800 for x in d['charge']['items']))
ok('销售统计里有每位销售', len(d['sales'])>=3)
c,j=call(min_,'GET','/api/stats/month'); ok('销售不能看统计', c==403, c)

print('\n== 六 总经理：全都能看，只看不操作 ==')
d=must('总经理总览', call(boss,'GET','/api/home/boss')); ok('总览有 14 天的柱子和今日现场', d and len(d['daily'])==14 and len(d['timeline'])>=2)
d=must('总经理看全部工单', call(boss,'GET','/api/orders?pageSize=50')); ok('能看到别人建的单', any(x['id']==o2 for x in d['items']))
d=must('总经理打开工单详情', call(boss,'GET',f'/api/orders/{oid}')); ok('详情里没有任何可操作项', d and not d.get('actions'), d and d.get('actions')); ok('能看到价格', d and float(d.get('price') or 0)==2800)
must('总经理看统计', call(boss,'GET','/api/stats/month'))
d=must('总经理看全公司客户', call(boss,'GET','/api/customers')); ok('两位销售的客户都在，带销售名字', d and {'流程-远程客户','流程-上门客户'}<=set(x['name'] for x in d) and all(x.get('ownerName') for x in d), d and [(x['name'],x.get('ownerName')) for x in d][:4])
d=must('总经理打开别人的客户（只读）', call(boss,'GET',f'/api/customers/{cid}')); ok('标记为只读', d and d.get('readOnly')==True)
MSG='总经理账号只能查看，不能操作'
for name,m,p,b in [('建单','POST','/api/orders',order('老板建单')),('指派','POST',f'/api/orders/{o3}/assign',{'engineerId':e1['id']}),('定价','POST',f'/api/orders/{o3}/price',{'price':1}),
                   ('验收','POST',f'/api/orders/{o3}/close',None),('作废','POST',f'/api/orders/{o3}/void',{'reason':'x'}),('改客户','PUT',f'/api/customers/{cid}',{'name':'x','contactName':'y','contactPhone':'13800000000','projectNo':'p'}),
                   ('新建客户','POST','/api/customers',{'name':'x','contactName':'y','contactPhone':'13800000000','projectNo':'p'}),('加附件','POST',f'/api/orders/{o3}/attachments',{'attachments':[]}),
                   ('后台建账号','POST','/api/admin/employees',{'name':'x','phone':'13911119999','position':'Engineer','department':'售后部门'}),('打卡','POST','/api/punches',{'orderId':o3,'kind':'Arrive'})]:
    c,j=call(boss,m,p,b); ok(f'总经理不能{name}', c==403 and j.get('message')==MSG, f"{c} {j.get('message')}")
c,j=call(boss,'GET','/api/admin/employees'); ok('总经理进不了电脑后台的账号管理', c==403, c)
c,j=call(boss,'PUT','/api/me/notices',{'key':'progress','on':False}); ok('总经理可以改自己的提醒设置', c==200, f"{c} {j.get('message')}")
c,j=call(boss,'POST','/api/me/inbox/read'); ok('总经理可以把通知标成已读', c==200, f"{c} {j.get('message')}")
c,j=call(boss,'GET',f'/api/orders/{o3}'); ok('被拒绝的操作没有留下任何改动', j['data']['status']=='InProgress' and j['data']['assignee']['id']==e2['id'])

print('\n== 七 站内通知 ==')
c,j=call(t1,'GET','/api/me/inbox'); ok('工程师收到了通知（指派、申请结果、退回等）', c==200 and len(j['data']['items'])>=3, c==200 and len(j['data']['items']))
c,j=call(boss,'GET','/api/me/inbox'); ok('总经理没有收到任何通知', c==200 and len(j['data']['items'])==0, c==200 and len(j['data']['items']))

f=[r for r in res if not r[1]]
print(f'\n合计 {len(res)} 项，通过 {len(res)-len(f)}，失败 {len(f)}')
for n,_,e in f: print('  FAIL',n,'—',e)
