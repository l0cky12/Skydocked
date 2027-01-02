import json,sys,glob,os
K={1:"yes",2:"yes",3:"no",4:"no",5:"yes",6:"no",7:"no",8:"yes",9:"yes",10:"no",11:"yes",12:"no",13:"yes",14:"no",15:"yes",16:"no",17:"no",18:"yes",19:"no",20:"no"}
base=sys.argv[1]
one = "round1" in base
if one: K={q:a for q,a in K.items() if q<=10}
for d in sorted(glob.glob(base+"/*/")):
    f=d+"answers.json"
    if not os.path.exists(f): print(os.path.basename(d[:-1]),"missing"); continue
    A={int(x["q"]):x for x in json.load(open(f))}
    bad=[q for q in K if str(A[q]["answer"]).lower().strip()!=K[q]]
    print(f"{os.path.basename(d[:-1])}: {len(K)-len(bad)}/{len(K)} sure {sum(int(A[q]['sure']) for q in K)/len(K):.1f}")
    for q in bad: print("   WRONG",q,A[q]["answer"],"|",A[q]["because"][:200],"|",A[q]["confusing"][:200])
    for q in A:
        if q not in K: print("   ",q,str(A[q]["answer"])[:160])
        elif A[q]["confusing"] and q not in bad: print("    ?",q,A[q]["confusing"][:220])
