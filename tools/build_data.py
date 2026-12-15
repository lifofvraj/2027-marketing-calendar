#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate data.js (public) and vault.js (unlocked after the lead form) from the
lead-magnet source (data.py + the CK/HK lists in build.py).
Usage: python3 tools/build_data.py [path/to/lead-magnet/src]"""
import ast, json, os, re, sys
SRC = sys.argv[1] if len(sys.argv) > 1 else "/workspace/lead-magnet/src"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, SRC)
from data import MONTHS

# ---- CK (checklist) and HK (hooks) live inside build.py: read them without running it
tree = ast.parse(open(os.path.join(SRC, "build.py"), encoding="utf-8").read())
lists = {}
for n in tree.body:
    if isinstance(n, ast.Assign) and isinstance(n.targets[0], ast.Name) and n.targets[0].id in ("CK", "HK"):
        lists[n.targets[0].id] = ast.literal_eval(n.value)
CK, HK = lists["CK"], lists["HK"]

MON = {m: i + 1 for i, m in enumerate(["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"])}
DIM = [31,28,31,30,31,30,31,31,30,31,30,31]
def iso(y, m, d): return "%04d-%02d-%02d" % (y, m, d)

def parse_dates(label, mnum):
    """label such as 'Jan 14–15', 'Dec 24 → Jan 1', 'All month', 'Late May–Jun', 'July (TBA)' -> (start, end) ISO"""
    s = label.replace("~", "").strip()
    s = re.sub(r"\(.*?\)", "", s).strip()
    if s.lower().startswith("all month"):
        return iso(2027, mnum, 1), iso(2027, mnum, DIM[mnum-1])
    early = late = False
    if s.startswith("Early "): early, s = True, s[6:]
    if s.startswith("Late "): late, s = True, s[5:]
    parts = re.split(r"\s*[–→-]\s*", s)
    def mon(tok):
        k = tok[:3].title()
        return MON.get(k)
    def one(tok, default_m=None):
        t = tok.strip().split()
        if len(t) == 2 and mon(t[0]) and t[1].isdigit(): return mon(t[0]), int(t[1])
        if len(t) == 1 and t[0].isdigit(): return default_m, int(t[0])
        if len(t) >= 1 and mon(t[0]): return mon(t[0]), None
        raise ValueError(tok)
    am, ad = one(parts[0])
    if early: ad = 1
    if late: ad = 20
    if ad is None: ad = 1
    if len(parts) == 1:
        if early: return iso(2027, am, 1), iso(2027, am, 10)
        if late: return iso(2027, am, 20), iso(2027, am, DIM[am-1])
        # single date, or a bare month name (e.g. 'July')
        if re.fullmatch(r"[A-Za-z]+", parts[0].strip()): return iso(2027, am, 1), iso(2027, am, DIM[am-1])
        return iso(2027, am, ad), iso(2027, am, ad)
    bm, bd = one(parts[1], am)
    if bd is None: bd = DIM[bm-1]
    y2 = 2027 + (1 if bm < am else 0)
    return iso(2027, am, ad), iso(y2, bm, bd)

EVPLAY = {
 "1-0":["1-0"],"1-1":["1-0"],"1-2":["1-3"],"1-4":["1-1"],"1-5":["1-1"],"1-8":["1-2"],
 "2-2":["2-0"],"2-4":["2-1"],"2-7":["2-2"],"2-8":["2-2","2-3"],
 "3-1":["3-3"],"3-2":["3-0"],"3-3":["3-1"],"3-4":["4-1"],"3-8":["3-2"],"3-9":["3-2"],"3-10":["3-3"],
 "4-2":["4-0"],"4-3":["4-0"],"4-4":["4-0"],"4-5":["4-0"],"4-7":["4-2"],"4-9":["4-3"],
 "5-4":["5-1"],"5-5":["5-0"],"5-7":["5-2"],"5-9":["5-3"],
 "6-0":["6-0"],"6-1":["6-2"],"6-6":["6-1"],"6-7":["6-2"],"6-8":["6-3"],
 "7-3":["7-1"],"7-4":["7-0"],"7-9":["7-2","7-3"],
 "8-0":["8-0"],"8-4":["8-1"],"8-6":["8-2"],"8-8":["8-3"],
 "9-0":["9-0"],"9-3":["9-1"],"9-4":["9-2"],"9-5":["9-3"],"9-7":["10-0"],"9-8":["9-3"],
 "10-3":["10-0"],"10-4":["10-0"],"10-6":["10-2"],"10-7":["10-1"],"10-8":["10-1"],"10-9":["10-1"],"10-10":["10-3"],
 "11-1":["11-3"],"11-3":["11-0"],"11-5":["11-3"],"11-7":["11-1"],"11-8":["11-1"],"11-10":["11-1"],"11-11":["11-2"],
 "12-5":["12-1"],"12-6":["12-0"],"12-7":["12-2"],"12-8":["12-3"],
}
# play id -> (anchor, lead_days | explicit promo-start ISO, window end ISO or None)
PLAY_T = {
 "1-0":("2027-01-01",21,"2027-02-07"),"1-1":("2027-01-14",14,"2027-01-15"),"1-2":("2027-01-26","2027-01-10",None),"1-3":("2027-01-02","2026-12-26","2027-01-31"),
 "2-0":("2027-02-06",28,None),"2-1":("2027-02-08",42,"2027-03-09"),"2-2":("2027-02-14",21,None),"2-3":("2027-02-14",14,None),
 "3-0":("2027-03-08",14,None),"3-1":("2027-03-10",28,None),"3-2":("2027-03-21",14,"2027-03-22"),"3-3":("2027-03-07",21,"2027-03-28"),
 "4-0":("2027-04-07",14,"2027-04-15"),"4-1":("2027-03-10","2027-02-01","2027-05-15"),"4-2":("2027-04-22",14,None),"4-3":("2027-04-01",42,"2027-06-30"),
 "5-0":("2027-05-09",21,None),"5-1":("2027-05-08",21,"2027-05-09"),"5-2":("2027-05-17",21,None),"5-3":("2027-05-31",10,None),
 "6-0":("2027-06-01",28,"2027-06-30"),"6-1":("2027-06-20",21,None),"6-2":("2027-06-05",14,"2027-06-21"),"6-3":("2027-06-24",14,"2027-07-25"),
 "7-0":("2027-07-01",28,"2027-07-31"),"7-1":("2027-07-07",7,None),"7-2":("2027-07-01",28,"2027-09-30"),"7-3":("2027-07-01","2027-06-24","2027-09-30"),
 "8-0":("2027-08-01",7,None),"8-1":("2027-08-15",10,None),"8-2":("2027-08-17",21,None),"8-3":("2027-08-25",14,None),
 "9-0":("2027-09-04",21,"2027-09-14"),"9-1":("2027-09-12",14,None),"9-2":("2027-09-15",28,None),"9-3":("2027-09-16","2027-09-16","2027-09-29"),
 "10-0":("2027-09-30",28,"2027-10-09"),"10-1":("2027-10-27",42,"2027-10-31"),"10-2":("2027-10-18",14,None),"10-3":("2027-10-31",28,None),
 "11-0":("2027-11-11",21,None),"11-1":("2027-11-26",42,"2027-11-29"),"11-2":("2027-11-01",56,"2028-02-28"),"11-3":("2027-11-04",14,"2027-11-14"),
 "12-0":("2027-12-01","2027-11-08","2027-12-24"),"12-1":("2027-12-24",21,"2028-01-01"),"12-2":("2027-12-26","2027-12-15","2027-12-31"),"12-3":("2027-12-26",14,"2027-12-31"),
}
FREE = {"2-2", "5-0", "10-3"}  # shown in full before the form: Valentine's, Mother's Day, Halloween

IND = [
 ("fnb","F&B & cafés", r"F&B|café|cafe|restaurant|bakeri|bakery|sweets|cater|\bbars?\b|grocery|chocolate|delivery"),
 ("ecom","Ecommerce & D2C", r"ecommerce|D2C|electronics|home|mattress|decor|furniture"),
 ("fashion","Fashion", r"fashion|kidswear|sportswear|athleisure"),
 ("beauty","Beauty & salons", r"beauty|salon|mehendi|grooming"),
 ("retail","Retail stores", r"retail|stores|gifting|florist|party supplies"),
 ("jewel","Jewellery", r"jewel|gold"),
 ("realestate","Real estate", r"real estate"),
 ("fitness","Gyms & fitness", r"fitness|gym|wellness|athleisure"),
 ("edu","Education & coaching", r"education|coaching|school|stationery|courses|batches"),
 ("health","Healthcare & clinics", r"healthcare|clinic|dental"),
 ("travel","Travel & hospitality", r"travel|hotel|hospitality|venues"),
 ("local","Local services", r"local services|home services|photograph|events|automobile|entertainment|telecom"),
 ("b2b","B2B & professional", r"B2B|SaaS|finance|employer branding|new business launches"),
]
def industries(best):
    if re.search(r"every (industry|brand)", best, re.I) and "Every brand selling" not in best:
        return [k for k,_,_ in IND]
    if "Every brand selling" in best: return [k for k,_,_ in IND]
    return [k for k,_,rx in IND if re.search(rx, best, re.I)]

months, events, plays, vault = [], [], [], {"plays": {}, "checklist": [], "hooks": []}
for m in MONTHS:
    n = m["num"]
    months.append(dict(n=n, name=m["name"], accent=m["accent"], soft=m["soft"], theme=m["theme"], focus=m["focus"], prep=m["prep"]))
    for i, (lab, days, name, rs, fl) in enumerate(m["events"]):
        s, e = parse_dates(lab, n)
        eid = "%d-%d" % (n, i)
        events.append(dict(id=eid, m=n, label=lab, name=name, r=rs, f=fl, s=s, e=e, d=days, p=EVPLAY.get(eid, [])))
    for i, p in enumerate(m["plays"]):
        pid = "%d-%d" % (n, i)
        anchor, lead, end = PLAY_T[pid]
        from datetime import date, timedelta
        ay, am, ad = map(int, anchor.split("-"))
        promo = lead if isinstance(lead, str) else (date(ay, am, ad) - timedelta(days=lead)).isoformat()
        end = end or anchor
        flag = "t" if "tentative" in p["date"] else ("a" if ("TBA" in p["date"] or "target window" in p["date"]) else "")
        ads = [dict(o=o, f=f, h=h) for (o, f, h) in p["ads"]]
        rec = dict(id=pid, m=n, name=p["name"], date=p["date"], r=p["regions"], lead=p["lead"], f=flag,
                   a=anchor, ps=promo, pe=end, ind=industries(p["best"]), free=pid in FREE,
                   ev=[e["id"] for e in events if pid in e["p"]])
        full = dict(ads=ads, content=p["content"], best=p["best"], tip=p["tip"])
        if pid in FREE:
            rec["full"] = full
        else:
            rec["ad1"] = dict(o=ads[0]["o"], f=ads[0]["f"])
            vault["plays"][pid] = full
        plays.append(rec)

vault["checklist"] = [dict(t=t, items=items) for t, items in CK]
vault["hooks"] = [dict(t=t, items=items) for t, items in HK]
pub = dict(months=months, events=events, plays=plays, industries=[dict(k=k, n=n) for k, n, _ in IND],
           regions=[dict(k="GL",n="Global",c="#1B1A1F"),dict(k="US",n="US",c="#2557A7"),dict(k="UK",n="UK/EU",c="#6B4FA0"),dict(k="ME",n="Middle East",c="#0F7B6C"),
                    dict(k="IN",n="India",c="#D9771E"),dict(k="AS",n="East/SE Asia",c="#C0392B"),dict(k="LA",n="LatAm",c="#4F8A2B"),dict(k="AU",n="ANZ",c="#1C7FA6")],
           toolkit=dict(checklist_titles=[t for t, _ in CK], hooks_titles=[t for t, _ in HK],
                        checklist_free=dict(t=CK[0][0], items=CK[0][1]), hooks_free=dict(t=HK[0][0], items=HK[0][1])))
dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
open(os.path.join(OUT, "data.js"), "w", encoding="utf-8").write("/* Generated by tools/build_data.py. Public calendar data. */\nwindow.CAL_DATA=" + dump(pub) + ";\n")
open(os.path.join(OUT, "vault.js"), "w", encoding="utf-8").write("/* Generated by tools/build_data.py. Loaded only after the lead form is submitted. */\nwindow.CAL_VAULT=" + dump(vault) + ";\n")
print("events", len(events), "plays", len(plays), "free", sum(p["free"] for p in plays), "linked events", sum(1 for e in events if e["p"]))
for e in events:
    if e["label"].lower().find("month") >= 0 or " " not in e["label"] or e["s"] != e["e"]: pass
import collections
print(collections.Counter(len(p["ind"]) for p in plays))
