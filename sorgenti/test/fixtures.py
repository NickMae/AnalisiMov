"""File di prova GENERICI: non imitano i formati Intesa o Fineco, che non sono noti."""
import sys, datetime as d, openpyxl
out=sys.argv[1]
wb=openpyxl.Workbook(); ws=wb.active; ws.title='Prova'
ws['A1']='SEGRETO TITOLARE'; ws['A2']='IT00SEGRETO'
ws.append([]); ws.append(['Colonna data','Colonna testo','Colonna importo','Colonna sigla','Importo testo'])
for i in range(400):
    ws.append([d.date(2026,1,1)+d.timedelta(days=i%300),f'SEGRETO voce {i} & <è>',-12.34+i,'EUR' if i%2 else 'A','-1.234,56' if i%3 else '1.000,00'])
    ws.cell(row=ws.max_row,column=1).number_format='DD/MM/YYYY'
ws2=wb.create_sheet('Vuoto'); wb.save(out+'/a.xlsx')
ws['B6']='altro'; wb.save(out+'/b.xlsx')
wb=openpyxl.Workbook(write_only=True); ws=wb.create_sheet('X'); ws.append(['Solo','due']); ws.append([1,2.5]); wb.save(out+'/c.xlsx')
open(out+'/vecchio.xls','wb').write(bytes([0xd0,0xcf,0x11,0xe0])+b'0'*600)
open(out+'/finto.xls','w').write('<html><table></table></html>')

# Stessa STRUTTURA della Lista Operazioni Intesa, con contenuti inventati.
def intesa(name, frm, to, rows):
    wb=openpyxl.Workbook(); ws=wb.active; ws.title='Lista Operazione'
    ws['B7']='Conti e Carte:'; ws['C7']='Conto 9999 / 00001111'
    ws['B15']='I movimenti selezionati sono:'; ws['C15']=len(rows); ws['B17']='Data inizio periodo:'; ws['C17']=frm; ws['B18']='Data fine periodo:'; ws['C18']=to
    for i,h in enumerate(['Data','Operazione','Dettagli','Conto o carta','Contabilizzazione','Categoria ','Valuta','Importo']): ws.cell(20,i+1,h)
    for n,(day,op,det,bk,cat,amt) in enumerate(rows):
        for i,v in enumerate([d.datetime(2026,11,day),op,det,'Conto 9999/00001111',bk,cat,'EUR',amt]): ws.cell(21+n,i+1,v)
        ws.cell(21+n,1).number_format='mm-dd-yy'
    wb.save(f'{out}/{name}.xlsx')
pos=lambda n,dd,hh,c:f'Pagamento su POS {n} {dd:02d}/11{hh} Carta n.0000 XXXX XXXX XX00 COD. {c}'
S="Accantonamento sul Salvadanaio per arrotondamento dell'addebito del 10.11.2026 di EUR 7.50"
a=[(10,'Libreria Inventata',pos('LIBRERIA INVENTATA',10,'1130','1111111/00001'),'SI','Libri',-7.5),
   (10,'Arrotondamento operazioni',S,'SI','Salvadanaio',-2.5),
   (11,'Bonifico disposto a favore di Prova','0126000000000001 NOTPROVIDED Bonifico da Voi disposto a favore di Prova','SI','Bonifici in uscita',-500.0),
   (11,'Commissione Disposizione Di Bonifico','Bonifico COMMISSIONI 0126000000000001','SI','Commissioni',-0.5),
   (12,'Pagamento Pos','Fornaio Fantasia','NO','Alimentari',-20.1),
   (12,'Pagamento Pos','Emporio Rossi','NO','Altre uscite',-33.0)]
b=a[:2]+[(12,'Fornaio Fantasia Srl',pos('FORNAIO FANTASIA SRL',12,'0900','2222222/00002'),'SI','Alimentari',-20.1),
   (13,'Merceria Blu',pos('MERCERIA BLU',12,'1000','3333333/00003'),'SI','Altre uscite',-33.0),
   (14,'Stipendio','Accredito inventato','SI','Entrate',1500.0)]
intesa('intesa1','10/11/2026','12/11/2026',a); intesa('intesa2','10/11/2026','14/11/2026',b)

# Schermate inventate con la stessa disposizione di Portafoglio > Sintesi.
from PIL import Image, ImageDraw, ImageFont
def shot(name, items, tot=None):
    im=Image.new('RGB',(1185,200*len(items)+720),'white'); dr=ImageDraw.Draw(im)
    f=lambda s,b=False: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans'+('-Bold' if b else '')+'.ttf',s)
    dr.text((415,190),'Portafoglio',font=f(56),fill='#0055a0'); dr.text((60,320),'Dossier 00000000',font=f(36),fill='#0055a0')
    y0=420
    if tot:
        dr.text((70,420),'VALORIZZAZIONE €',font=f(30),fill='#555'); dr.text((790,420),'VAR €',font=f(30),fill='#555'); dr.text((1030,420),'VAR %',font=f(30),fill='#555')
        dr.text((70,480),tot[0],font=f(50),fill='#222'); dr.text((865,480),tot[1],font=f(50),fill='#008a00',anchor='ra'); dr.text((1115,480),tot[2]+'%',font=f(50),fill='#008a00',anchor='ra'); y0=620
    for i,(n,q,g,p) in enumerate(items):
        y=y0+200*i; c='#008a00' if g[0]=='+' else '#b52424'
        dr.text((48,y),n,font=f(36),fill='#0055a0'); dr.text((48,y+65),'Q.ta '+q,font=f(36),fill='#808080')
        dr.text((860,y+65),g+' €',font=f(36,True),fill=c,anchor='ra'); dr.text((1137,y+65),p+'%',font=f(36,True),fill=c,anchor='ra')
        dr.line((48,y+140,1137,y+140),fill='#ddd',width=2)
    im.save(f'{out}/{name}.png')
H=[('ALFA INVENTATA','12','+100,00','10,00'),('Beta World UCITS ETF Acc','40','-50,00','-5,00'),('Gamma Bond UCITS ETF','7','+1200,50','24,01')]
shot('fineco1',H[:2],('9.050,50','1250,50','16,03')); shot('fineco2',H[1:])

# 13 mesi inventati: stipendio, affitto, abbonamento con rincaro, bolletta bimestrale, spesa, un doppio addebito, un rimborso, bonifici verso Fineco.
wb=openpyxl.load_workbook(out+'/intesa1.xlsx'); ws=wb.active; ws['C15']=8
for k,(op,amt) in enumerate((('Ricarica ricevuta',50),('Acquisto con ricaricabile',-12.5))):
    for i,v in enumerate([d.datetime(2026,11,12),op,'inventato','Carta 0000/00002222','SI','Altre uscite','EUR',amt]): ws.cell(27+k,i+1,v)
    ws.cell(27+k,1).number_format='mm-dd-yy'
wb.save(out+'/carte.xlsx')
import random; random.seed(7)
def grande():
    rows=[]; start=d.date(2025,11,1); end=d.date(2026,11,20); n=[0]
    def add(day,op,det,cat,amt,bk='SI'):
        n[0]+=1; rows.append((day,op,det.replace('#',f'{n[0]:07d}'),bk,cat,round(amt,2)))
    pp=lambda day,name,cat,amt: add(day,name,f'Pagamento su POS {name.upper()} {day:%d/%m}1130 Carta n.0000 XXXX XXXX XX00 COD. #/00001',cat,-amt)
    day=start
    while day<=end:
        if day.day==27: add(day,'Stipendio','Accredito emolumenti inventati','Stipendi e pensioni',2100)
        if day.day==3: add(day,'Bonifico disposto a favore di Padrone Casa','01260000#99 affitto inventato','Casa varie',-650)
        if day.day==12: add(day,'Addebito diretto disposto a favore di VIDEOFLUSSO MANDATO ABC123','Cod. Disp. 01270000#9 Nome Videoflusso','Domiciliazioni e Utenze',-(12.99 if day<d.date(2026,10,1) else 15.99))
        if day.day==18 and day.month%2==0: add(day,'Addebito diretto disposto a favore di ENERGIA FINTA MANDATO XYZ','Cod. Disp. 01280000#9 Nome Energia','Domiciliazioni e Utenze',-random.uniform(80,110))
        if day.day==5: add(day,'Bonifico disposto a favore di Conto Titoli Mio','01290000#99 versamento','Bonifici in uscita',-300)
        if day.weekday() in(1,5): pp(day,'Mercato Fantasia','Generi alimentari e supermercato',random.uniform(35,65))
        if day.weekday()==4: pp(day,'Trattoria Inventata','Ristoranti e bar',random.uniform(22,38))
        if random.random()<.25: pp(day,random.choice(['Bottega Uno','Libreria Due','Negozio Tre']),'Altre uscite',random.uniform(5,40))
        day+=d.timedelta(days=1)
    pp(d.date(2026,11,10),'Mercato Fantasia','Generi alimentari e supermercato',260)
    for _ in range(2): pp(d.date(2026,11,12),'Bottega Uno','Altre uscite',18.4)
    pp(d.date(2026,11,2),'Negozio Tre','Altre uscite',79.9); add(d.date(2026,11,9),'Negozio Tre','Accredito POS NEGOZIO TRE COD. #/00001','Altre entrate',79.9)
    rows.sort(key=lambda r:r[0],reverse=True)
    wb=openpyxl.Workbook(); ws=wb.active; ws['B15']='I movimenti selezionati sono:'; ws['C15']=len(rows); ws['B17']='Data inizio periodo:'; ws['C17']='01/11/2025'; ws['B18']='Data fine periodo:'; ws['C18']='20/11/2026'
    for i,h in enumerate(['Data','Operazione','Dettagli','Conto o carta','Contabilizzazione','Categoria ','Valuta','Importo']): ws.cell(20,i+1,h)
    for k,(day,op,det,bk,cat,amt) in enumerate(rows):
        for i,v in enumerate([d.datetime(day.year,day.month,day.day),op,det,'Conto 9999/00001111',bk,cat,'EUR',amt]): ws.cell(21+k,i+1,v)
        ws.cell(21+k,1).number_format='mm-dd-yy'
    wb.save(f'{out}/grande.xlsx'); print('grande',len(rows))
grande()
# Composizioni inventate: intestazioni come nei CSV degli emittenti, titoli di fantasia.
open(out+'/beta.csv','w').write('Fondo Beta\nFund Holdings as of,"Nov 1, 2026"\n\nTicker,Name,Sector,Asset Class,Market Value,Weight (%),Notional Value,Quantity,Price,Location,Exchange,Currency\n"AAA","AQUILA INC","Technology","Equity","1,000.00","40.00","1,000.00","1","1","United States","X","USD"\n"BBB","BALENA SA","Health","Equity","1","35.50","1","1","1","France","X","EUR"\n"CCC","CERVO, PLC","Energy","Equity","1","20.00","1","1","1","United Kingdom","X","GBP"\n"-","CASH","Cash","Cash","1","4.50","1","1","1","-","-","EUR"\n\n"Testo legale"\n')
wb=openpyxl.Workbook(); ws=wb.active; ws.append(['Composizione']); ws.append(['Nome','ISIN','Peso','Settore','Paese'])
for r in [('Aquila Corp','US0000000001',.5,'Technology','United States'),('Delfino NV','NL0000000002',.3,'Energy','Netherlands'),('Balena','FR0000000003',.2,'Health','France')]: ws.append(r)
wb.save(out+'/gamma.xlsx')

# Movimenti Fineco inventati: struttura come il file reale, nomi e importi di fantasia.
wb=openpyxl.Workbook(); ws=wb.active; ws.title='Movimenti'; ws['A1']='Conto Corrente: 1112223'; ws['A2']='Intestazione Conto Corrente: PERSONA INVENTATA'; ws['A3']='Periodo Dal: 01/09/2026 Al: 20/12/2026'; ws['A5']='Saldo Finale: 9.999,99'
for i,h in enumerate(['Data_Operazione','Data_Valuta','Entrate','Uscite','Descrizione','Descrizione_Completa','Stato']): ws.cell(13,i+1,h)
T='Compravendita Titoli '
for k,(a,b,amt,t,f) in enumerate([(12,16,-880.5,T.strip(),T+'GAM BOND ACC Qta/Val.nom. 1,000000'),(11,17,-871.2,T.strip(),T+'GAM BOND ACC Qta/Val.nom. 1,000000'),(10,16,-865,T.strip(),T+'GAM BOND ACC Qta/Val.nom. 1,000000'),(10,2,700.4,T.strip(),T+'ZETA FINTA Qta/Val.nom. 50,000000'),(9,30,5.5,'Dividendo Italia','Div.su 12,000 GAM BOND ACC'),(9,21,-90,'Conferimento Fondo Pensione','FONDO FINTO Rata')]):
    r=14+k; ws.cell(r,1,d.datetime(2026,a,b)).number_format='dd/mm/yyyy'; ws.cell(r,2,d.datetime(2026,a,b)).number_format='dd/mm/yyyy'; ws.cell(r,3 if amt>0 else 4,amt); ws.cell(r,5,t); ws.cell(r,6,f); ws.cell(r,7,'Contabilizzato')
wb.save(out+'/finmov.xlsx')

# Liste di movimenti inventate, con la stessa disposizione delle due app: due schermate che si sovrappongono.
def elenco_intesa(name, rows, head):
    im=Image.new('RGB',(1206,2622),'white'); dr=ImageDraw.Draw(im); f=lambda s,b=False: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans'+('-Bold' if b else '')+'.ttf',s)
    dr.text((60,240),'Indietro',font=f(44),fill='#2a8a00'); y=330
    if head: dr.text((50,350),'Tutti i movimenti',font=f(96,True),fill='#000'); y=980
    for dt,t,a,acc,no in rows:
        dr.line((0,y-6,1206,y-6),fill='#ccc',width=3); dr.text((226,y+30),dt,font=f(34,True),fill='#333')
        if no: dr.text((760,y+30),'NON CONTABILIZZATO',font=f(30,True),fill='#2050e0')
        dr.ellipse((45,y+120,180,y+255),fill='#fbe3e8'); dr.text((226,y+160),t,font=f(38),fill='#333'); dr.text((1100,y+158),a+' €',font=f(42,True),fill='#000',anchor='ra'); dr.text((226,y+262),acc,font=f(38),fill='#666'); y+=368
    im.save(f'{out}/{name}.png')
def elenco_fineco(name, rows, month):
    im=Image.new('RGB',(1206,2622),'white'); dr=ImageDraw.Draw(im); f=lambda s,b=False: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans'+('-Bold' if b else '')+'.ttf',s)
    dr.text((430,200),'Movimenti',font=f(60),fill='#0055a0'); dr.text((26,520),month,font=f(56,True),fill='#0055a0'); y=670
    for l,a,dt in rows:
        for i,x in enumerate(l): dr.text((30,y+72*i),x,font=f(36),fill='#000')
        dr.text((1176,y+36),a+' €',font=f(46),fill='#c81414' if a[0]=='-' else '#0a8a0a',anchor='ra'); dr.text((30,y+72*len(l)),dt,font=f(34),fill='#999'); y+=72*len(l)+96; dr.line((30,y-24,1176,y-24),fill='#eee',width=3)
    im.save(f'{out}/{name}.png')
C='Conto 9999/00001111'; K='Carta 0000/00002222'
L=[('22.11.2026','Pagamento Tramite Pos','-6,30',C,1),('22.11.2026','Pagamento Tramite Pos','-6,30',C,1),('22.11.2026','Ricarica carta prepagata','-100,00',C,0),('21.11.2026','Pagamento Tramite Pos','-121,45',C,1),('21.11.2026','Arrotondamento operazioni','-1,15',C,0),('21.11.2026','Pasticceria Finta','-16,80',C,0),('20.11.2026','Merceria Finta','-8,40',C,0)]
elenco_intesa('mov1',L[:4],True); elenco_intesa('mov2',L[2:],False); elenco_intesa('movcarta',[('23.11.2026','Libreria Finta','-12,00',K,0),('22.11.2026','Ricarica ricevuta','+100,00',K,0)],True)
elenco_fineco('finmov1',[(['Compravendita Titoli GAM BOND-','ACC Qta/Val.nom. 3,000000'],'903,60','20/11/2026'),(['PREVIDENZA FINTA Rata 250000001','Dec 19.11.2026'],'-90,00','19/11/2026'),(['Compravendita Titoli BETA FINTA','Qta/Val.nom. 2,000000'],'-41,20','18/11/2026'),(['Canone Mensile Conto Ottobre 2026'],'-7,10','06/11/2026')],'Novembre 2026')

# Seconda carta inventata: la stessa operazione prima fotografata e poi in un Excel che contiene solo la carta.
elenco_intesa('movcarta2',[('13.11.2026','Cartoleria Finta','-9,00','Carta 0000/00003333',0),('12.11.2026','Ricarica ricevuta','+61,00','Carta 0000/00003333',0)],True)
wb=openpyxl.load_workbook(out+'/intesa1.xlsx'); ws=wb.active; ws['C15']=2
for r in range(21,40):
    for c in range(1,9): ws.cell(r,c).value=None
for k,(g,op,amt) in enumerate(((13,'Cartoleria Finta',-9.0),(12,'Ricarica ricevuta',61.0))):
    for i,v in enumerate([d.datetime(2026,11,g),op,'inventato','Carta 0000/00003333','SI','Altre uscite','EUR',amt]): ws.cell(21+k,i+1,v)
    ws.cell(21+k,1).number_format='mm-dd-yy'
wb.save(out+'/cartasola.xlsx')

# Due casi difficili: un file con due carte sconosciute e uno in cui la banca scrive il numero del conto.
def solo(name, rows):
    wb=openpyxl.load_workbook(out+'/cartasola.xlsx'); ws=wb.active; ws['C15']=len(rows)
    for k,(g,op,acc,amt) in enumerate(rows):
        for i,v in enumerate([d.datetime(2026,10,g),op,'inventato',acc,'SI','Altre uscite','EUR',amt]): ws.cell(21+k,i+1,v)
        ws.cell(21+k,1).number_format='mm-dd-yy'
    wb.save(f'{out}/{name}.xlsx')
solo('duecarte',[(13,'Fioraio Finto','Carta 0000/00007777',-3.0),(12,'Edicola Finta','Carta 0000/00008888',-4.0)])
solo('comeconto',[(14,'Giocattoli Finti','Conto 9999/00001111',-5.0),(12,'Vivaio Finto','Conto 9999/00001111',-6.0)])

# Excel della sola carta: la banca scrive un codice per riga e il nome della carta in alto.
import uuid
def carta(name, head, rows):
    wb=openpyxl.load_workbook(out+'/intesa1.xlsx'); ws=wb.active; ws['C15']=len(rows); [setattr(c,'value',None) for r in ws['A1:H14'] for c in r]; ws['B9']='Conti e Carte:'; ws['C9']=head; ws['C17']='01/11/2026'; ws['C18']='19/11/2026'
    for r in range(21,40):
        for c in range(1,9): ws.cell(r,c).value=None
    for k,(g,op,bk,cat,amt) in enumerate(rows):
        for i,v in enumerate([d.datetime(2026,11,g),op,op+' Finta',str(uuid.UUID(int=1000+k)),bk,cat,'EUR',amt]): ws.cell(21+k,i+1,v)
        ws.cell(21+k,1).number_format='mm-dd-yy'
    wb.save(f'{out}/{name}.xlsx')
carta('superfinta','Carta SuperFinta 4321 / 99998888',[(18,'Www.amazon.it','NO','Addebiti vari',-11.0),(16,'Ricarica','SI','Rimborsi spese e storni',70.0),(9,'Amazon* Ab1cd2ef3','SI','Tempo libero varie',-12.0),(5,'Paypal *netflix','SI','TV, Internet, telefono',-7.5),(3,'Paypal *itunesappst Ap','SI','Altre uscite',-0.99)])
