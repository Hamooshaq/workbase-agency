import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {database,transaction,type Sql} from './database.ts';
import {session,type Identity,type Role} from './auth.ts';
import {AppError} from './validation.ts';
let initialized:Promise<void>|undefined;
export function initialize() {
 return initialized??=(async()=>{
  const sql=await readFile(join(process.cwd(),'db/schema.sql'),'utf8');
  for(const statement of sql.split(';').filter(s=>s.trim())) await database().query(statement);
 })().catch(e=>{initialized=undefined;throw e;});
}
const offset=(days:number)=>new Date(Date.now()+days*86400000).toISOString().slice(0,10);
export async function log(db:Sql,who:Identity,message:string) {
 await db.query('INSERT INTO workbase.activity(id,workspace_id,actor,message) VALUES($1,$2,$3,$4)',[randomUUID(),who.workspace_id,who.name,message]);
}
export async function createDemo(role:Role) {
 await initialize();
 return transaction(async db=>{
  // Serializes demo capacity checks across application instances.
  await db.query('LOCK TABLE workbase.workspaces IN SHARE ROW EXCLUSIVE MODE');
  for(const table of ['sessions','invoice_items','invoices','tasks','milestones','project_members','projects','clients','members','activity']) await db.query(`DELETE FROM workbase.${table} WHERE workspace_id IN (SELECT id FROM workbase.workspaces WHERE expires_at<now())`);
  await db.query('DELETE FROM workbase.workspaces WHERE expires_at<now()');
  const {rows:[count]}=await db.query<{count:string}>('SELECT count(*) FROM workbase.workspaces');
  if(Number(count.count)>=200) throw new AppError('Demo capacity is temporarily full. Please try again later.',503);
  const workspace=randomUUID();
  await db.query('INSERT INTO workbase.workspaces(id,name) VALUES($1,$2)',[workspace,'Northstar Digital']);
  const members=[['Alya Putri','owner','Studio director'],['Raka Wijaya','manager','Project lead'],['Nadia Pratama','member','Product designer'],['Bima Aditya','member','Full-stack engineer']];
  const ids:string[]=[]; let who:Identity|undefined;
  for(const [name,r,title] of members){
   const member:Identity={id:randomUUID(),workspace_id:workspace,name,role:r as Role,email:name.toLowerCase().split(' ')[0]+'@northstar.example'};
   ids.push(member.id);
   await db.query('INSERT INTO workbase.members(id,workspace_id,name,email,role,title) VALUES($1,$2,$3,$4,$5,$6)',[member.id,workspace,name,member.email,r,title]);
   if(r===role&&!who) who=member;
  }
  const clients=[['Sora Living','Dewi Santoso','hello@sora.example','Retail'],['Karsa Wellness','Rizky Anwar','team@karsa.example','Wellness'],['Atlas Logistics','Arif Rahman','ops@atlas.example','Logistics']];
  const projectNames=['Sora commerce experience','Karsa booking platform','Atlas operations portal'];
  for(let i=0;i<clients.length;i++){
   const client=randomUUID(),project=randomUUID();
   await db.query('INSERT INTO workbase.clients(id,workspace_id,name,contact_name,email,industry,notes) VALUES($1,$2,$3,$4,$5,$6,$7)',[client,workspace,...clients[i],'Synthetic portfolio demonstration client.']);
   await db.query('INSERT INTO workbase.projects(id,workspace_id,client_id,name,description,budget,due_date,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[project,workspace,client,projectNames[i],['A considered storefront with product discovery, clear navigation and responsive checkout.','A service booking experience connecting customers with the right practitioners.','A clear operational view for dispatch teams and account managers.'][i],[48000000,36000000,62000000][i],offset([14,28,45][i]),i===2?'planned':'active']);
   for(const member of ids.slice(i===2?1:0)) await db.query('INSERT INTO workbase.project_members VALUES($1,$2,$3)',[workspace,project,member]);
   for(let m=0;m<3;m++) await db.query('INSERT INTO workbase.milestones VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),workspace,project,['Discovery & direction','Design approval','Launch readiness'][m],offset(m*10+2+i*5),m===0&&i<2]);
   const titles=[['Audit product discovery','Design product detail flow','Build responsive cart','Review checkout accessibility'],['Map booking journey','Design availability selector','Build booking API','Review cancellation rules'],['Interview dispatch stakeholders','Map shipment data model','Design operations overview','Define release checklist']][i];
   for(let t=0;t<4;t++) await db.query('INSERT INTO workbase.tasks(id,workspace_id,project_id,assignee_id,title,description,due_date,priority,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[randomUUID(),workspace,project,ids[t%2+2],titles[t],'Capture acceptance criteria and review the result with the project lead.',offset(t*3+i*6-1),t===2?'high':'medium',['done','review','in_progress','backlog'][t]]);
   const invoice=randomUUID(),amount=[12000000,18000000,15500000][i],status=['paid','sent','draft'][i];
   await db.query('INSERT INTO workbase.invoices(id,workspace_id,project_id,number,due_date,status,tax_basis_points,subtotal,tax,total,paid_at) VALUES($1,$2,$3,$4,$5,$6,0,$7,0,$7,$8)',[invoice,workspace,project,`WB-2026-00${i+1}`,offset(i*7-3),status,amount,status==='paid'?new Date().toISOString():null]);
   await db.query('INSERT INTO workbase.invoice_items VALUES($1,$2,$3,$4,1,$5)',[randomUUID(),workspace,invoice,'Project discovery and delivery milestone',amount]);
  }
  await log(db,who!,'Created your private agency demo. All clients and payments are synthetic.');
  const token=await session(db,who!);return {token,identity:who};
 });
}
