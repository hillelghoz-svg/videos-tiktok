import foot,os,concurrent.futures as cf,threading
import pyarrow.parquet as pq,pyarrow as pa,pyarrow.compute as pc
os.makedirs('raw',exist_ok=True); X0,Y0,X1,Y1=foot.BOX
C=['names.primary','brand.names.primary','confidence','addresses.list.element.freeform','addresses.list.element.locality','addresses.list.element.postcode','addresses.list.element.country','basic_category','taxonomy.primary','bbox.xmin','bbox.ymin','operating_status','sources.list.element.dataset','sources.list.element.license']
loc=threading.local()
def one(a):
    k,n,g=a; o=f"raw/{k.split('part-')[1][:5]}-{g}.parquet"
    if os.path.exists(o): return 0
    if not hasattr(loc,'f'): loc.f={}
    f=loc.f.get(k) or loc.f.setdefault(k,pq.ParquetFile(foot.R(foot.B+k,int(n)),pre_buffer=True))
    t=f.read_row_group(g,columns=C,use_threads=False); b=t['bbox'].combine_chunks(); x,y=pc.struct_field(b,'xmin'),pc.struct_field(b,'ymin')
    t=t.filter(pc.and_(pc.and_(pc.greater(x,X0),pc.less(x,X1)),pc.and_(pc.greater(y,Y0),pc.less(y,Y1))))
    pq.write_table(t,o+'.t'); os.rename(o+'.t',o); return t.num_rows
L=[l for l in open('files.txt').read().strip().split('\n') if l.split('part-')[1][:5] in('00006','00007','00008','00009','00010')]
with cf.ThreadPoolExecutor(5) as x: J=[(k,n,g) for k,n,gs,_,_ in x.map(foot.look,L) for g in gs]
print(len(J),flush=True); T=0
with cf.ThreadPoolExecutor(16) as x:
    for i,r in enumerate(x.map(one,J)):
        T+=r
        if i%50==0: print(i,T,flush=True)
print('FIN',T)
