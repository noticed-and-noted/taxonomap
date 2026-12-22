"""Extract the study regions from the public GBIF snapshot, resumable by batch."""
import duckdb,time,os,sys
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),"occ"); part,parts=int(sys.argv[1]),int(sys.argv[2])
B="https://gbif-open-data-eu-central-1.s3.eu-central-1.amazonaws.com/occurrence/2026-12-01/occurrence.parquet/"
R={"sw_britain":(50.0,52.7,-5.8,-1.8),"flanders":(50.65,51.55,2.5,6.0),"s_ontario":(42.0,45.3,-82.0,-75.5),"w_cape":(-34.9,-32.5,17.8,21.5),"costa_rica":(8.0,11.3,-86.0,-82.5),"kenya":(-2.6,1.4,34.0,38.5)}
case="case "+" ".join(f"when decimallatitude between {a} and {b} and decimallongitude between {c} and {d} then '{n}'" for n,(a,b,c,d) in R.items())+" end"
c=duckdb.connect(); c.execute("load httpfs; set s3_region='eu-central-1'; set threads=24; set memory_limit='5GB'; set enable_progress_bar=false; set http_retries=8; set preserve_insertion_order=false")
N,STEP=10139,100
for b in range(0,N,STEP):
    if (b//STEP)%parts!=part: continue
    o=f"{OUT}/b{b:05d}.parquet"
    if os.path.exists(o): continue
    fs=[B+"%06d"%i for i in range(b,min(b+STEP,N))]
    for attempt in range(4):
        try:
            t=time.time()
            c.execute(f"""copy (select * from (select {case} region, datasetkey, specieskey, kingdom, phylum, class, "order", decimallatitude lat, decimallongitude lon, coordinateuncertaintyinmeters unc, eventdate::date d, year, month, day, basisofrecord bor, hash(recordedby) rec, coalesce(len(recordedby),0)=0 norec
              from read_parquet({fs}) where specieskey is not null and decimallatitude is not null and occurrencestatus='DETECTED' and basisofrecord not in ('FOSSIL_SPECIMEN','LIVING_SPECIMEN')) where region is not null) to '{o}.tmp' (format parquet, compression zstd)""")
            os.rename(o+".tmp",o); print(b,round(time.time()-t,1),"s",round(os.path.getsize(o)/1e6,1),"MB",flush=True); break
        except Exception as e: print(b,"ERR",str(e)[:200],flush=True); time.sleep(5)
