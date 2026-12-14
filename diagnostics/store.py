"""Private on-device store. Reads and writes are requested by the local Node adapter."""
import json
import math
import os
import sqlite3
import sys
import time
from pathlib import Path

DAY = 86_400_000
LIMIT = 50_000
columns = "id session release at received screen action result ms style metric value incident sample motion engine fault bundle line column scene frames late worst build dirty online controlled asset".split()


def read_rows(db, sql, params=()):
    return [dict(row) for row in db.execute(sql, params)]


def percentile(values, p):
    return sorted(values)[math.ceil(p * len(values)) - 1] if values else None


def main():
    req = json.load(sys.stdin)
    path = Path(req["path"])
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    now = int(time.time() * 1000)
    cutoff = now - DAY
    result = {}
    with sqlite3.connect(path, timeout=8) as db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("PRAGMA secure_delete=ON")
        db.executescript(Path(__file__).with_name("schema.sql").read_text(encoding="utf-8-sig"))
        db.execute("BEGIN IMMEDIATE")
        existing = {row["name"] for row in db.execute("PRAGMA table_info(events)")}
        for name, kind in (("bundle", "TEXT"), ("line", "INTEGER"), ("column", "INTEGER"),
                           ("scene", "TEXT"), ("frames", "INTEGER"), ("late", "INTEGER"), ("worst", "INTEGER"),
                           ("build", "TEXT"), ("dirty", "INTEGER"), ("online", "INTEGER"),
                           ("controlled", "INTEGER"), ("asset", "TEXT")):
            if name not in existing:
                db.execute("ALTER TABLE events ADD COLUMN " + name + " " + kind)
        db.execute("DELETE FROM events WHERE at < ?", (cutoff,))
        if req["op"] == "ingest":
            ids = []
            for event in req["events"]:
                if event["at"] < cutoff:
                    continue
                event["received"] = now
                if "scene" in event:
                    event["scene"] = json.dumps(event["scene"], separators=(",", ":"), sort_keys=True)
                db.execute("INSERT OR IGNORE INTO events (" + ",".join(columns) +
                           ") VALUES (" + ",".join("?" for _ in columns) + ")",
                           [event.get(key) for key in columns])
                ids.append(event["id"])
            excess = db.execute("SELECT max(0,count(*)-?) FROM events", (LIMIT,)).fetchone()[0]
            if excess:
                db.execute("DELETE FROM events WHERE id IN (SELECT id FROM events ORDER BY at ASC LIMIT ?)", (excess,))
            return {"accepted": ids}
        if req["op"] == "purge":
            return {}
        args = req.get("args", {})
        start = max(cutoff, now - args.get("hours", 24)*3600000)
        clauses, params = ["at BETWEEN ? AND ?"], [start, now]
        for field in ["screen", "release", "engine","style"]:
            if args.get(field):
                clauses.append(field + "=?")
                params.append(args[field])
        for i, field in enumerate(["ocean", "land", "icons"]):
            if field in args:
                clauses.append(f"json_extract(scene,'$.mix[{i}]')=?")
                params.append(args[field])
        if args.get("pipeline"):
            clauses.append("json_extract(scene,'$.pipeline')=?")
            params.append(args["pipeline"])
        where = " FROM events WHERE " + " AND ".join(clauses)
        def rows(projection, suffix="", extra=()):
            return read_rows(db, "SELECT "+projection+where+suffix, params+list(extra))
        totals = rows("count(*) AS events,count(DISTINCT session) AS sessions,max(received) AS latestReceivedMs,max(at) AS latestEventMs,count(CASE WHEN received-at>300000 THEN 1 END) AS receivedOverFiveMinutesLate,count(CASE WHEN sample<1 THEN 1 END) AS sampledObservations")[0]
        result = {"schema":1, "source":"local-device","fromMs":start,"throughMs":now, **totals,
                  "coverage":"Events reported by browsers using this workstation collector",
                  "status":"ok" if totals["events"] else "empty"}
        op = req["op"]
        if op in ["summary","health"]:
            result["releases"] = rows("release,count(*) AS events,count(DISTINCT session) AS sessions"," GROUP BY release ORDER BY max(at) DESC LIMIT 25")
            result["hourly"] = rows("cast(at/3600000 as integer)*3600000 AS hourMs,count(*) AS events,count(DISTINCT session) AS sessions,sum(result IN ('failed','denied','timeout','unavailable')) AS failures"," GROUP BY hourMs ORDER BY hourMs")
            result["emptyHours"] = now // 3600000 - start // 3600000 + 1 - len(result["hourly"])
            result["builds"] = rows("release,build,dirty,count(*) AS events,count(DISTINCT session) AS sessions,max(at) AS lastMs",
                                    " GROUP BY release,build,dirty ORDER BY lastMs DESC LIMIT 50")
            result["delivery"] = rows("action,result,count(*) AS reports,sum(CASE WHEN metric='count' THEN value ELSE 0 END) AS count"," AND action IN ('drop','sync','register','install','activate','health') GROUP BY action,result")
        if op == "summary":
            result["screenCoverage"] = rows("release,screen,count(*) AS events,count(DISTINCT session) AS sessions,sum(result IN ('failed','denied','timeout','unavailable')) AS failures", " GROUP BY release,screen ORDER BY release,screen")
            recent = rows("session", " AND screen='welcome' AND action IN ('continue-ready','ready') ORDER BY at DESC LIMIT 1")
            result["startup"] = []
            if recent:
                session = recent[0]["session"]
                entries = rows("screen,action,result,at,ms", " AND session=? AND screen IN ('boot','welcome','radio') ORDER BY at LIMIT 32", (session,))
                origin = next((e["at"] - e["ms"] for e in entries if e["screen"] == "boot" and e["action"] == "ready" and e["ms"] is not None), None)
                result["startup"] = [{**e, "elapsedMs": round(e["at"] - origin) if origin is not None else None} for e in entries]
        if op in ["summary","errors"]:
            result["errors"] = rows("release,build,dirty,screen,action,result,fault,asset,online,controlled,bundle,line,column,count(*) AS occurrences,count(DISTINCT session) AS sessions,min(at) AS firstMs,max(at) AS lastMs"," AND result IN ('failed','denied','timeout','unavailable') GROUP BY release,build,dirty,screen,action,result,fault,asset,online,controlled,bundle,line,column ORDER BY sessions DESC,occurrences DESC LIMIT 50")
        if op in ["summary","slow"]:
            # Keep animation windows separate from wave draw intervals. Only
            # group matching releases, browsers, motion preferences and mixes.
            result["mapHealth"] = rows(
                "action,result,count(*) AS reports,max(ms) AS maxMs,max(worst) AS worstMs,"
                "sum(frames) AS frames,sum(late) AS late,max(at) AS lastMs",
                " AND screen='map' GROUP BY action,result ORDER BY lastMs DESC")
            result["mapProfiles"] = rows(
                "release,build,engine,motion,style,action,json_extract(scene,'$.mix') AS mix,"
                "json_extract(scene,'$.mood') AS mood,json_extract(scene,'$.renderer') AS renderer,json_extract(scene,'$.pipeline') AS pipeline,"
                "json_extract(scene,'$.waves') AS waves,json_extract(scene,'$.sky') AS sky,json_extract(scene,'$.camera') AS camera,"
                "count(*) AS windows,sum(frames) AS frames,sum(late) AS late,max(worst) AS worstMs,"
                "max(value) AS maxP95,max(at) AS lastMs",
                " AND screen='map' AND metric='frame_p95' AND frames IS NOT NULL "
                "GROUP BY release,build,engine,motion,style,action,mix,mood,renderer,pipeline,waves,sky,camera ORDER BY maxP95 DESC,lastMs DESC LIMIT 100")
            for item in result["mapProfiles"]:
                for field in ("mix", "waves", "sky", "camera"):
                    if item[field]:
                        item[field] = json.loads(item[field])
            result["mapLog"] = rows(
                "at,release,build,engine,motion,style,scene,action,result,ms,metric,value,frames,late,worst,fault",
                " AND screen='map' ORDER BY at DESC,rowid DESC LIMIT 60")
            result["pressure"] = rows(
                "screen,action,count(*) AS observations,max(ms) AS maxMs,sum(ms>=100) AS over100,"
                "sum(ms>=250) AS over250",
                " AND action IN ('long-task','input') AND ms IS NOT NULL GROUP BY screen,action ORDER BY maxMs DESC")
            groups = {}
            for row in rows("release,build,screen,action,metric,value,ms,style,motion,sample,engine,json_extract(scene,'$.pipeline') AS pipeline"," AND (ms IS NOT NULL OR value IS NOT NULL)"):
                key = (row["release"],row["build"],row["screen"],row["action"],row["style"],row["motion"],row["engine"],row["pipeline"],row["metric"] or "duration",row["sample"] or 1)
                groups.setdefault(key, []).append(row["value"] if row["value"] is not None else row["ms"])
            metrics = []
            for key, values in groups.items():
                item = dict(zip(["release","build","screen","action","style","motion","engine","pipeline","metric","sample"],key))
                item.update(observations=len(values), max=max(values), p75=percentile(values,.75) if len(values)>=30 else None,
                            p95=percentile(values,.95) if len(values)>=100 else None)
                metrics.append(item)
            result["timings"] = sorted(metrics,key=lambda m: (-m["observations"],m["screen"],m["action"]))[:100]
            # Durations of gestures, choreography and playback are useful
            # on the timeline, but are not user-input delays.
            timed = [m for m in metrics if m["metric"] in ("inp","frame_p95","lcp") or
                     (m["metric"] == "duration" and m["action"] in
                      ("input","long-task","open","render","filter","search","commit","save","remove","reorder","pulse-prepare","guide-ready"))]
            result["slowInteractions"] = sorted(timed, key=lambda m: (m["p95"] is not None,m["p75"] is not None,m["p95"] or m["p75"] or m["max"]), reverse=True)[:20]
        if op in ["summary","incident"]:
            result["incidents"] = rows("incident,screen,at"," AND incident IS NOT NULL ORDER BY at DESC LIMIT 20")
        if op == "incident":
            match = rows("session,at"," AND incident=? ORDER BY at DESC LIMIT 1",(args["id"],))
            if not match:
                result.update(status="unknown_incident",timeline=[])
            else:
                anchor=match[0]
                result["timeline"] = rows("at,release,build,dirty,screen,action,result,ms,metric,value,fault,asset,online,controlled,style,bundle,line,column,scene,frames,late,worst"," AND session=? AND at BETWEEN ? AND ? ORDER BY at DESC,rowid DESC LIMIT 100",
                                          (anchor["session"],anchor["at"]-300000,anchor["at"]))[::-1]
                for item in result["timeline"]:
                    item["relativeMs"] = item["at"] - anchor["at"]
        for item in result.get("mapLog", []) + result.get("timeline", []):
            if item["scene"]:
                item["scene"] = json.loads(item["scene"])
        return result


if __name__ == "__main__":
    os.umask(0o077)
    print(json.dumps(main(),allow_nan=False))
