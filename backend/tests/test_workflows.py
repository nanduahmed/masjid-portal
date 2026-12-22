from fastapi.testclient import TestClient
from app.main import app


def test_receipt_expense_partial_payment_and_void(monkeypatch):
    monkeypatch.setenv('ADMIN_TOKEN', 'test-token')
    with TestClient(app) as client:
        login=client.post('/api/auth/login',json={'admin_token':'test-token'})
        assert login.status_code==200,login.text
        headers={'Authorization':f"Bearer {login.json()['access_token']}"}
        r=client.post('/api/income',headers=headers,json={
            'date':'2026-12-21','mode':'Cash','deposit_code':'1020','donor':'Test Donor',
            'lines':[{'head_code':'4010','amount':'80.00'},{'head_code':'4030','amount':'20.00'}]
        })
        assert r.status_code==200, r.text
        receipt=r.json(); assert receipt['amount']=='100.00' and receipt['voucher_no'].startswith('IR-2026-')
        rows=client.get('/api/vouchers',headers=headers).json()
        v=next(x for x in rows if x['id']==receipt['id'])
        assert v['status']=='POSTED' and len(v['code'].split(','))==2
        e=client.post('/api/expenses',headers=headers,json={
            'date':'2026-12-21','head_code':'5020','amount':'150.00','payee':'Water Board',
            'bill_no':'WB-18','due_date':'2027-01-10','mode':'Bank','paid':False,'narration':'Water bill'
        })
        assert e.status_code==200,e.text
        bill_id=e.json()['id']; assert e.json()['bill_status']=='UNPAID'
        p=client.post(f'/api/bills/{bill_id}/payments',headers=headers,json={'date':'2026-12-22','amount':'50.00','mode':'UPI','paid_from':'1010.1'})
        assert p.status_code==200,p.text
        assert p.json()['bill_status']=='PARTIAL' and p.json()['remaining']=='100.00'
        v=client.get('/api/vouchers',headers=headers).json()
        bill=next(x for x in v if x['id']==bill_id)
        assert bill['paid_amount']=='50.00' and bill['bill_status']=='PARTIAL'
        report=client.get('/api/reports/trial-balance',headers=headers)
        assert report.status_code==200,report.text
        assert report.json()['results']['DEBIT']==report.json()['results']['CREDIT']
        void=client.post(f"/api/vouchers/{receipt['id']}/void",headers=headers,json={'reason':'Duplicate entry'})
        assert void.status_code==200,void.text
        assert next(x for x in client.get('/api/vouchers',headers=headers).json() if x['id']==receipt['id'])['status']=='CANCELLED'


def test_auth_required(monkeypatch):
    monkeypatch.setenv('ADMIN_TOKEN', 'test-token')
    with TestClient(app) as client:
        assert client.get('/api/coa').status_code==401
