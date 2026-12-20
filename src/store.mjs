import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
export function openStore(path) {
 if (path !== ':memory:') mkdirSync(dirname(path), {recursive:true});
 const db = new DatabaseSync(path);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
 db.exec(readFileSync(new URL('../migrations/001.sql',import.meta.url),'utf8'));
 const get=id=>{const row=db.prepare('SELECT * FROM audits WHERE id=?').get(id); return row && {...row,report:row.report?JSON.parse(row.report):null};};
 return {
  db,get,
  add(url){const id=randomUUID();db.prepare("INSERT INTO audits (id,url,created_at,status,stage) VALUES (?,?,?,'queued','Waiting')").run(id,url,new Date().toISOString());return get(id);},
  list(){return db.prepare("SELECT id,url,created_at,status,stage,finished_at,json_extract(report,'$.scores.performance') AS performance FROM audits ORDER BY created_at DESC LIMIT 200").all();},
  next(){return db.prepare("SELECT id FROM audits WHERE status='queued' ORDER BY created_at LIMIT 1").get()?.id;},
  update(id,status,stage,report=null,error=null){db.prepare("UPDATE audits SET status=?,stage=?,report=?,error=?,finished_at=? WHERE id=? AND status NOT IN ('cancelled','completed','partial','failed')").run(status,stage,report?JSON.stringify(report):null,error,['queued','running'].includes(status)?null:new Date().toISOString(),id);},
  remove(id){return db.prepare("DELETE FROM audits WHERE id=? AND status NOT IN ('queued','running')").run(id).changes;},
  recover(){db.exec("UPDATE audits SET status='failed',stage='Interrupted',error='Server restarted during audit',finished_at=datetime('now') WHERE status='running'");}
 };
}
