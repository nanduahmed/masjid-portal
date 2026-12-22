import os, secrets, json, base64, hashlib, hmac, time
from datetime import datetime, date, timedelta
from decimal import Decimal, InvalidOperation
from typing import Optional
from fastapi import FastAPI, Depends, HTTPException, Header, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, select, func, String, Integer, Date, DateTime, Numeric, ForeignKey, Boolean, Text
from sqlalchemy.orm import Mapped, mapped_column

# Configure library before importing its models/reports.
from python_accounting.config import config
DB_URL=os.getenv('DATABASE_URL')
if not DB_URL:
 raise RuntimeError('DATABASE_URL is not set. Configure it in the environment or .env file.')
if DB_URL.startswith('postgres://'): DB_URL=DB_URL.replace('postgres://','postgresql+psycopg2://',1)
elif DB_URL.startswith('postgresql://'): DB_URL=DB_URL.replace('postgresql://','postgresql+psycopg2://',1)
config.configure_database(DB_URL)
config.configure_hashing(salt=os.getenv('LEDGER_HASH_SALT','development-only-change-me'), algorithm='sha256', chain='entity')
from python_accounting.models.base import Base
from python_accounting.mixins import IsolatingMixin
from python_accounting.models import Entity, Currency, Account, ReportingPeriod, LineItem, Transaction, Ledger
from python_accounting.transactions.journal_entry import JournalEntry
from python_accounting.database.session import get_session
from python_accounting.reports import TrialBalance

engine=create_engine(DB_URL,pool_pre_ping=True)
app=FastAPI(title='Masjid Finance', version='1.0.0')
app.add_middleware(CORSMiddleware, allow_origins=os.getenv('CORS_ORIGINS','*').split(','), allow_methods=['*'], allow_headers=['*'])

INCOME={'4010':'Monthly Subscription Donations','4020':'Recurring Monthly Collections (5th–7th)','4030':'Friday Gathering Donations','4040':'Donation Boxes','4050':'Rental Income'}
EXPENSE={'5010':'Salaries / Wages','5020':'Utilities','5030':'Repairs and Maintenance','5040':'Cleaning Supplies and Services','5050':'Miscellaneous Expense'}
COA=[('1010','Operating Bank Account','BANK','Bank'),('1010.1','UPI Transactions','BANK','Bank'),('1010.2','Cash Deposits','BANK','Bank'),('1020','Petty Cash','BANK','Cash'),('2010','Accounts Payable','PAYABLE','Liability'),('3010','Masjid General Fund Balance','EQUITY','Equity'),*[(k,v,'OPERATING_REVENUE','Income') for k,v in INCOME.items()],*[(k,v,'OVERHEAD_EXPENSE','Expense') for k,v in EXPENSE.items()],('1030','Cash in Hand – Donation Collections','BANK','Cash')]
class CoACode(IsolatingMixin,Base):
 __tablename__='coa_codes'; coa_code:Mapped[str]=mapped_column(String(12)); label:Mapped[str]=mapped_column(String(160)); group_name:Mapped[str]=mapped_column(String(30)); is_extra:Mapped[bool]=mapped_column(Boolean,default=False); account_id:Mapped[int]=mapped_column(ForeignKey('account.id'),unique=True)
class Voucher(IsolatingMixin,Base):
 __tablename__='vouchers'; voucher_no:Mapped[str]=mapped_column(String(40)); kind:Mapped[str]=mapped_column(String(20)); status:Mapped[str]=mapped_column(String(20),default='POSTED'); transaction_id:Mapped[int]=mapped_column(Integer); transaction_ids:Mapped[str]=mapped_column(Text,default=''); txn_date:Mapped[date]=mapped_column(Date); amount:Mapped[Decimal]=mapped_column(Numeric(14,2)); head_code:Mapped[str]=mapped_column(String(120)); party:Mapped[str]=mapped_column(String(200),default=''); payment_mode:Mapped[str]=mapped_column(String(20),default=''); narration:Mapped[str]=mapped_column(Text,default=''); bill_no:Mapped[str]=mapped_column(String(80),default=''); due_date:Mapped[Optional[date]]=mapped_column(Date,nullable=True); bill_status:Mapped[str]=mapped_column(String(20),default=''); bill_total:Mapped[Decimal]=mapped_column(Numeric(14,2),default=0); paid_amount:Mapped[Decimal]=mapped_column(Numeric(14,2),default=0); parent_bill_id:Mapped[Optional[int]]=mapped_column(Integer,nullable=True); cancel_reason:Mapped[str]=mapped_column(Text,default='')
class Member(IsolatingMixin,Base):
 __tablename__='members'; member_no:Mapped[str]=mapped_column(String(50),unique=True); name:Mapped[str]=mapped_column(String(200)); active:Mapped[bool]=mapped_column(Boolean,default=True)
class Counter(IsolatingMixin,Base):
 __tablename__='voucher_counters'; fy:Mapped[int]=mapped_column(Integer); kind:Mapped[str]=mapped_column(String(20)); last_no:Mapped[int]=mapped_column(Integer,default=0)

@app.on_event('startup')
def startup():
 Base.metadata.create_all(engine)
 db=get_session(engine)
 try:
  ent=db.scalar(select(Entity).limit(1))
  if ent is None:
   ent=Entity(name=os.getenv('MASJID_NAME','Masjid'),year_start=4,locale='en_IN'); db.add(ent); db.flush()
   cur=Currency(name='Indian Rupee',code='INR',entity_id=ent.id); db.add(cur); db.flush(); ent.currency_id=cur.id; db.flush()
  db.entity=ent
  cur=db.get(Currency,ent.currency_id)
  for code,label,typ,group in COA:
   existing=db.scalar(select(CoACode).where(CoACode.coa_code==code))
   if existing: continue
   a=Account(name=label,account_type=getattr(Account.AccountType,typ),currency_id=cur.id,entity_id=ent.id); db.add(a); db.flush()
   db.add(CoACode(coa_code=code,label=label,group_name=group,is_extra=(code=='1030'),account_id=a.id,entity_id=ent.id))
  db.commit()
 except Exception: db.rollback(); raise
 finally: db.close()

def session_entity():
 db=get_session(engine); ent=db.scalar(select(Entity).limit(1))
 if ent is None: db.close(); raise HTTPException(503,'Accounting entity not initialized')
 db.entity=ent
 return db

SESSION_TTL_SECONDS=8*60*60

def admin_token():
 expected=os.getenv('ADMIN_TOKEN')
 if not expected:
  raise HTTPException(503,'Admin authentication is not configured. Set ADMIN_TOKEN on the API service.')
 return expected

def b64url(data:bytes)->str:
 return base64.urlsafe_b64encode(data).rstrip(b'=').decode('ascii')

def session_signing_key()->bytes:
 return hmac.new(admin_token().encode(),b'masjid-finance-session-v1',hashlib.sha256).digest()

def issue_session()->str:
 now=int(time.time())
 header=b64url(json.dumps({'alg':'HS256','typ':'JWT'},separators=(',',':')).encode())
 payload=b64url(json.dumps({'sub':'admin','iat':now,'exp':now+SESSION_TTL_SECONDS},separators=(',',':')).encode())
 signing_input=f'{header}.{payload}'.encode('ascii')
 signature=b64url(hmac.new(session_signing_key(),signing_input,hashlib.sha256).digest())
 return f'{header}.{payload}.{signature}'

def verify_session(token:str)->bool:
 try:
  header,payload,signature=token.split('.')
  decode=lambda value:base64.urlsafe_b64decode(value+'='*(-len(value)%4))
  metadata=json.loads(decode(header))
  if not isinstance(metadata,dict) or metadata.get('alg')!='HS256' or metadata.get('typ')!='JWT': return False
  signing_input=f'{header}.{payload}'.encode('ascii')
  expected=b64url(hmac.new(session_signing_key(),signing_input,hashlib.sha256).digest())
  if not hmac.compare_digest(signature,expected): return False
  claims=json.loads(decode(payload))
  return claims.get('sub')=='admin' and isinstance(claims.get('exp'),int) and claims['exp']>int(time.time())
 except (ValueError,TypeError,KeyError,json.JSONDecodeError):
  return False

def auth(authorization:Optional[str]=Header(None)):
 scheme,separator,provided=(authorization or '').partition(' ')
 if not separator or scheme.lower()!='bearer' or not verify_session(provided):
  raise HTTPException(401,'Invalid or missing bearer token.')

def account_by_code(db,code):
 row=db.scalar(select(CoACode).where(CoACode.coa_code==code))
 if not row: raise HTTPException(422,f'Unknown account code: {code}')
 return row

def fy_year(d): return d.year if d.month>=4 else d.year-1
def txn_datetime(d): return datetime(d.year,d.month,d.day,12,0)
def next_no(db,kind,d):
 fy=fy_year(d); row=db.scalar(select(Counter).where(Counter.fy==fy,Counter.kind==kind).with_for_update())
 if not row: row=Counter(fy=fy,kind=kind,last_no=0,entity_id=db.entity.id); db.add(row); db.flush()
 row.last_no+=1; return f"{'IR' if kind=='INCOME' else 'ER'}-{fy}-{row.last_no:05d}"

def post_simple(db,main_code,other_code,amount,d,narration,main_debit=True):
 m=account_by_code(db,main_code); o=account_by_code(db,other_code); amt=Decimal(str(amount))
 doc=JournalEntry(account_id=m.account_id,credited=not main_debit,transaction_date=txn_datetime(d),narration=narration,entity_id=db.entity.id)
 db.add(doc); db.flush()
 line=LineItem(narration=narration,account_id=o.account_id,amount=amt,quantity=Decimal('1'),credited=main_debit,entity_id=db.entity.id)
 db.add(line); db.flush(); doc.line_items.add(line); db.flush(); doc.post(db); db.flush()
 return doc

class IncomeIn(BaseModel):
 date:date; lines:list[dict]; donor:str=''; anonymous:bool=False; mode:str; deposit_code:str=''; narration:str=''
class ExpenseIn(BaseModel):
 date:date; head_code:str; amount:Decimal=Field(gt=0); payee:str=''; bill_no:str=''; due_date:Optional[date]=None; mode:str=''; paid:bool=True; paid_from:str=''; tag:str=''; narration:str=''
class PaymentIn(BaseModel): date:date; amount:Decimal=Field(gt=0); mode:str; paid_from:str=''
class VoidIn(BaseModel): reason:str
class MemberIn(BaseModel): member_no:str; name:str; active:bool=True
class LoginIn(BaseModel): admin_token:str

@app.get('/api/health')
def health(): return {'ok':True}
@app.post('/api/auth/login')
def login(x:LoginIn):
 expected=admin_token()
 if not secrets.compare_digest(x.admin_token,expected):
  raise HTTPException(401,'Invalid admin credentials.')
 return {'access_token':issue_session(),'token_type':'bearer','expires_in':SESSION_TTL_SECONDS}
@app.get('/api/coa',dependencies=[Depends(auth)])
def coa(db=Depends(session_entity)):
 try: return [{'code':r.coa_code,'label':r.label,'group':r.group_name,'extra':r.is_extra} for r in db.scalars(select(CoACode).order_by(CoACode.coa_code))]
 finally: db.close()
@app.post('/api/income',dependencies=[Depends(auth)])
def income(x:IncomeIn,db=Depends(session_entity)):
 try:
  if not x.lines: raise HTTPException(422,'Add at least one income head')
  deposit=x.deposit_code or {'Cash':'1020','UPI':'1010.1','Bank':'1010'}.get(x.mode,'')
  if deposit not in ('1010','1010.1','1010.2','1020','1030'): raise HTTPException(422,'Choose a valid deposit account')
  for line in x.lines:
   code=str(line.get('head_code','')); amt=Decimal(str(line.get('amount','0')))
   if code not in INCOME or amt<=0: raise HTTPException(422,'Invalid income line')
  total=sum((Decimal(str(a['amount'])) for a in x.lines),Decimal('0')); no=next_no(db,'INCOME',x.date); txns=[]
  for line in x.lines:
   tx=post_simple(db,deposit,str(line['head_code']),Decimal(str(line['amount'])),x.date,x.narration or 'Donation receipt',True); txns.append(tx.id)
  v=Voucher(voucher_no=no,kind='INCOME',transaction_id=txns[0],transaction_ids=json.dumps(txns),txn_date=x.date,amount=total,head_code=','.join(str(a['head_code']) for a in x.lines),party='Anonymous' if x.anonymous else x.donor,payment_mode=x.mode,narration=x.narration,entity_id=db.entity.id)
  db.add(v); db.commit(); return {'id':v.id,'voucher_no':no,'amount':str(total)}
 except HTTPException: db.rollback(); raise
 except Exception as e: db.rollback(); raise HTTPException(422,str(e))
 finally: db.close()
@app.post('/api/expenses',dependencies=[Depends(auth)])
def expense(x:ExpenseIn,db=Depends(session_entity)):
 try:
  if x.head_code not in EXPENSE: raise HTTPException(422,'Invalid expense head')
  paid_from=x.paid_from or {'Cash':'1020','UPI':'1010.1','Bank':'1010'}.get(x.mode,'')
  if x.paid and paid_from not in ('1010','1010.1','1010.2','1020','1030'): raise HTTPException(422,'Choose a paid-from account')
  no=next_no(db,'EXPENSE',x.date); liability=not x.paid
  tx=post_simple(db,x.head_code,'2010' if liability else paid_from,x.amount,x.date,x.narration or x.tag or 'Expense voucher',True)
  v=Voucher(voucher_no=no,kind='EXPENSE',transaction_id=tx.id,txn_date=x.date,amount=x.amount,head_code=x.head_code,party=x.payee,payment_mode=x.mode,narration=x.narration or x.tag,bill_no=x.bill_no,due_date=x.due_date,bill_status='UNPAID' if liability else 'PAID',bill_total=x.amount,paid_amount=Decimal('0') if liability else x.amount,entity_id=db.entity.id)
  db.add(v); db.commit(); return {'id':v.id,'voucher_no':no,'bill_status':v.bill_status}
 except HTTPException: db.rollback(); raise
 except Exception as e: db.rollback(); raise HTTPException(422,str(e))
 finally: db.close()
@app.post('/api/bills/{bill_id}/payments',dependencies=[Depends(auth)])
def payment(bill_id:int,x:PaymentIn,db=Depends(session_entity)):
 try:
  bill=db.get(Voucher,bill_id)
  if not bill or bill.kind!='EXPENSE' or bill.bill_status not in ('UNPAID','PARTIAL'): raise HTTPException(404,'Open bill not found')
  left=Decimal(bill.bill_total)-Decimal(bill.paid_amount)
  if x.amount>left: raise HTTPException(422,'Payment exceeds balance due')
  source=x.paid_from or {'Cash':'1020','UPI':'1010.1','Bank':'1010'}.get(x.mode,'')
  if source not in ('1010','1010.1','1010.2','1020','1030'): raise HTTPException(422,'Choose payment account')
  no=next_no(db,'EXPENSE',x.date); tx=post_simple(db,'2010',source,x.amount,x.date,'Payment against '+bill.voucher_no,True)
  v=Voucher(voucher_no=no,kind='PAYMENT',transaction_id=tx.id,txn_date=x.date,amount=x.amount,head_code='2010',party=bill.party,payment_mode=x.mode,narration='Bill payment',bill_status='PAID',parent_bill_id=bill.id,entity_id=db.entity.id); db.add(v)
  bill.paid_amount=Decimal(bill.paid_amount)+x.amount; bill.bill_status='PAID' if bill.paid_amount==bill.bill_total else 'PARTIAL'; db.commit()
  return {'voucher_no':no,'bill_status':bill.bill_status,'remaining':str(Decimal(bill.bill_total)-Decimal(bill.paid_amount))}
 except HTTPException: db.rollback(); raise
 except Exception as e: db.rollback(); raise HTTPException(422,str(e))
 finally: db.close()
@app.get('/api/vouchers',dependencies=[Depends(auth)])
def vouchers(kind:str='',db=Depends(session_entity)):
 try:
  q=select(Voucher).order_by(Voucher.txn_date.desc(),Voucher.id.desc())
  if kind: q=q.where(Voucher.kind==kind.upper())
  return [{'id':v.id,'voucher_no':v.voucher_no,'kind':v.kind,'status':v.status,'date':str(v.txn_date),'amount':str(v.amount),'code':v.head_code,'party':v.party,'mode':v.payment_mode,'narration':v.narration,'bill_no':v.bill_no,'due_date':str(v.due_date) if v.due_date else None,'bill_status':v.bill_status,'bill_total':str(v.bill_total),'paid_amount':str(v.paid_amount),'remaining':str(Decimal(v.bill_total)-Decimal(v.paid_amount)) if v.bill_total else '0'} for v in db.scalars(q)]
 finally: db.close()
@app.post('/api/vouchers/{vid}/void',dependencies=[Depends(auth)])
def void(vid:int,x:VoidIn,db=Depends(session_entity)):
 try:
  v=db.get(Voucher,vid)
  if not v or v.status!='POSTED': raise HTTPException(404,'Posted voucher not found')
  txids=json.loads(v.transaction_ids) if v.transaction_ids else [v.transaction_id]
  for txid in txids:
   tx=db.get(Transaction,txid)
   if not tx or not tx.line_items: raise HTTPException(422,'No posted transaction lines found')
   for original_line in tx.line_items:
    rev=JournalEntry(account_id=original_line.account_id,credited=not tx.credited,transaction_date=txn_datetime(date.today()),narration='Void '+v.voucher_no+' — '+x.reason,entity_id=db.entity.id)
    db.add(rev); db.flush()
    li=LineItem(narration='Reversal '+v.voucher_no,account_id=tx.account_id,amount=original_line.amount,quantity=original_line.quantity,credited=tx.credited,entity_id=db.entity.id)
    db.add(li); db.flush(); rev.line_items.add(li); db.flush(); rev.post(db)
  v.status='CANCELLED'; v.cancel_reason=x.reason
  if v.kind=='PAYMENT' and v.parent_bill_id:
   bill=db.get(Voucher,v.parent_bill_id); bill.paid_amount=max(Decimal('0'),Decimal(bill.paid_amount)-Decimal(v.amount)); bill.bill_status='UNPAID' if bill.paid_amount==0 else 'PARTIAL'
  elif v.kind=='EXPENSE' and v.bill_status in ('UNPAID','PARTIAL'): v.bill_status='CANCELLED'
  db.commit(); return {'ok':True}
 except HTTPException: db.rollback(); raise
 except Exception as e: db.rollback(); raise HTTPException(422,str(e))
 finally: db.close()
@app.get('/api/members',dependencies=[Depends(auth)])
def members(db=Depends(session_entity)):
 try:return [{'id':m.id,'member_no':m.member_no,'name':m.name,'active':m.active} for m in db.scalars(select(Member).order_by(Member.name))]
 finally:db.close()
@app.post('/api/members',dependencies=[Depends(auth)])
def add_member(x:MemberIn,db=Depends(session_entity)):
 try:m=Member(member_no=x.member_no,name=x.name,active=x.active,entity_id=db.entity.id);db.add(m);db.commit();return {'id':m.id}
 except Exception as e:db.rollback();raise HTTPException(422,str(e))
 finally:db.close()
@app.get('/api/reports/trial-balance',dependencies=[Depends(auth)])
def tb(db=Depends(session_entity)):
 try:
  report=TrialBalance(db)
  return {'title':'Trial Balance','totals':{str(k):str(v) for k,v in report.totals.items()},'results':{str(k):str(v) for k,v in report.result_amounts.items()}}
 except Exception as e:raise HTTPException(422,str(e))
 finally:db.close()
@app.get('/api/reports/summary',dependencies=[Depends(auth)])
def summary(db=Depends(session_entity)):
 try:
  rows=db.scalars(select(Voucher)).all(); incomes=sum((Decimal(v.amount) for v in rows if v.kind=='INCOME' and v.status=='POSTED'),Decimal(0)); expenses=sum((Decimal(v.amount) for v in rows if v.kind=='EXPENSE' and v.status=='POSTED'),Decimal(0)); outstanding=sum((Decimal(v.bill_total)-Decimal(v.paid_amount) for v in rows if v.kind=='EXPENSE' and v.bill_status in ('UNPAID','PARTIAL')),Decimal(0))
  return {'income':str(incomes),'expenses':str(expenses),'surplus':str(incomes-expenses),'unpaid_bills':str(outstanding)}
 finally:db.close()
@app.get('/api/settings',dependencies=[Depends(auth)])
def settings():return {'masjid_name':os.getenv('MASJID_NAME','Masjid'),'fy_start_month':4,'currency':'INR','cloudinary_enabled':bool(os.getenv('CLOUDINARY_CLOUD_NAME')),'acknowledgement_80g':False}
# Serve the Vite build when the API and frontend share one origin (Docker/Render or local
# preview). Neon Functions run the API only; host the frontend separately (see DEPLOY.md).
static=os.getenv('FRONTEND_DIST') or '/app/frontend/dist'
if not os.path.isdir(static):
 local_static=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..','frontend','dist'))
 if os.path.isdir(local_static): static=local_static
if os.path.isdir(static):
 app.mount('/assets',StaticFiles(directory=static+'/assets'),name='assets')
 @app.get('/{path:path}')
 def spa(path:str):
  target=os.path.join(static,path)
  return FileResponse(target if os.path.isfile(target) else static+'/index.html')
