import openpyxl, datetime as d, random; random.seed(3)
wb=openpyxl.Workbook(); ws=wb.active; ws.title='Lista Operazione'; rows=[]; day=d.date(2022,11,21); end=d.date(2026,11,20); n=0
shops=['Mercato Fantasia','Trattoria Inventata']+[f'Negozio Finto {i}' for i in range(250)]
while day<=end:
    for _ in range(random.choice([2,3,4,5])):
        n+=1; s=random.choice(shops[:2]*30+shops); rows.append((day,s,f'Pagamento su POS {s.upper()} {day:%d/%m}1130 Carta n.0000 XXXX XXXX XX00 COD. {n:07d}/00001','Altre uscite',-round(random.uniform(3,70),2)))
    if day.day==27: n+=1; rows.append((day,'Stipendio',f'Accredito emolumenti inventati {n}','Stipendi e pensioni',3900))
    if day.day==3: n+=1; rows.append((day,'Bonifico disposto a favore di Padrone Casa',f'0126{n:010d} affitto inventato','Casa varie',-650))
    day+=d.timedelta(days=1)
ws['B7']='Conti e Carte:'; ws['C7']='Conto 9999 / 00001111'; ws['B15']='I movimenti selezionati sono:'; ws['C15']=len(rows); ws['B17']='Data inizio periodo:'; ws['C17']='21/11/2022'; ws['B18']='Data fine periodo:'; ws['C18']='20/11/2026'
for i,h in enumerate(['Data','Operazione','Dettagli','Conto o carta','Contabilizzazione','Categoria ','Valuta','Importo']): ws.cell(20,i+1,h)
for k,(day,op,det,cat,amt) in enumerate(rows):
    for i,v in enumerate([d.datetime(day.year,day.month,day.day),op,det,'Conto 9999/00001111','SI',cat,'EUR',amt]): ws.cell(21+k,i+1,v)
    ws.cell(21+k,1).number_format='mm-dd-yy'
wb.save('test/tmp/enorme.xlsx'); print(len(rows))
