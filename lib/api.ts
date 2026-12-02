import {randomUUID} from 'node:crypto';
import {database,transaction,type Sql} from './database.ts';
import {identity,authorize,cookie,hash,session,type Identity} from './auth.ts';
import {initialize,createDemo,log} from './seed.ts';
import {AppError,choice,date,email,id,integer,record,text} from './validation.ts';
import {calculateInvoice,invoiceTransition} from './finance.ts';
const tables=['clients','projects','tasks','milestones','members','invoices'] as const;
type Table=typeof tables[number];
async function owned(db:Sql,table:Table,key:unknown,who:Identity) {
 const {rows}=await db.query(`SELECT * FROM workbase.${table} WHERE workspace_id=$1 AND id=$2`,[who.workspace_id,id(key)]);
 if(!rows[0]) throw new AppError('Record not found in your workspace.',404);
 return rows[0];
}
async function body(req:Request) {
 const raw=await req.text(); if(raw.length>32768) throw new AppError('Request too large.',413);
 try{return record(JSON.parse(raw));}catch(e){if(e instanceof AppError)throw e;throw new AppError('Invalid JSON request.');}
}
function json(data:unknown,status=200,headers:Record<string,string>={}) {
 return Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}});
}
async function snapshot(who:Identity) {
 const db=database();const result:Record<string,unknown>={identity:who};
 for(const table of ['clients','projects','tasks','milestones','members','project_members','activity']) {
  const select=table==='projects'&&who.role==='member'?'id,workspace_id,client_id,name,description,due_date,status': '*';
  result[table]=(await db.query(`SELECT ${select} FROM workbase.${table} WHERE workspace_id=$1${table==='activity'?' ORDER BY created_at DESC LIMIT 40':''}`,[who.workspace_id])).rows;
 }
 if(who.role!=='member') {
  result.invoices=(await db.query('SELECT * FROM workbase.invoices WHERE workspace_id=$1 ORDER BY created_at DESC',[who.workspace_id])).rows;
  result.invoice_items=(await db.query('SELECT * FROM workbase.invoice_items WHERE workspace_id=$1',[who.workspace_id])).rows;
 }
 return result;
}
async function mutate(req:Request,who:Identity,table:Table,key:string|undefined) {
 const b=await body(req);const editing=req.method==='PATCH';
 if(req.method!=='POST'&&!editing) throw new AppError('Method not allowed.',405);
 if(editing&&!key)throw new AppError('Record identifier required.');
 if(!editing&&key)throw new AppError('Method not allowed.',405);
 return transaction(async db=>{
  const old=editing?await owned(db,table,key,who):null;
  const recordId=old?.id??randomUUID();const w=who.workspace_id;
  if(table==='tasks'&&(who.role==='member'||(editing&&Object.keys(b).length===1&&Object.hasOwn(b,'status')))){
   if(!old||(who.role==='member'&&(old.assignee_id!==who.id||Object.keys(b).some(key=>key!=='status'))))throw new AppError('You may update only your assigned task status.',403);
   const status=choice(b.status,['backlog','in_progress','review','done'],'task status');
   await db.query('UPDATE workbase.tasks SET status=$1 WHERE workspace_id=$2 AND id=$3',[status,w,recordId]);
  }else if(table==='milestones'&&editing&&Object.keys(b).length===1&&Object.hasOwn(b,'completed')){
   authorize(who);
   if(typeof b.completed!=='boolean')throw new AppError('Milestone completion must be true or false.');
   await db.query('UPDATE workbase.milestones SET completed=$1 WHERE workspace_id=$2 AND id=$3',[b.completed,w,recordId]);
  }else{
   authorize(who);
   if(table==='clients'){
    const values=[text(b.name,'Client name'),text(b.contact_name,'Contact name'),email(b.email),text(b.industry,'Industry',80),text(b.notes??'','Notes',2000,true),choice(b.status??'active',['active','archived'],'client status')];
    if(editing)await db.query('UPDATE workbase.clients SET name=$1,contact_name=$2,email=$3,industry=$4,notes=$5,status=$6 WHERE workspace_id=$7 AND id=$8',[...values,w,recordId]);
    else await db.query('INSERT INTO workbase.clients(name,contact_name,email,industry,notes,status,workspace_id,id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[...values,w,recordId]);
   }else if(table==='projects'){
    await owned(db,'clients',b.client_id,who);
    const values=[id(b.client_id),text(b.name,'Project name'),text(b.description??'','Description',2000,true),integer(b.budget,'Budget'),date(b.due_date),choice(b.status,['planned','active','on_hold','completed'],'project status')];
    if(!Array.isArray(b.member_ids)||b.member_ids.length>20)throw new AppError('Choose project team members.');
    const members=[...new Set(b.member_ids.map(id))];for(const m of members)await owned(db,'members',m,who);
    if(editing)await db.query('UPDATE workbase.projects SET client_id=$1,name=$2,description=$3,budget=$4,due_date=$5,status=$6 WHERE workspace_id=$7 AND id=$8',[...values,w,recordId]);
    else await db.query('INSERT INTO workbase.projects(client_id,name,description,budget,due_date,status,workspace_id,id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[...values,w,recordId]);
    await db.query('DELETE FROM workbase.project_members WHERE workspace_id=$1 AND project_id=$2',[w,recordId]);
    for(const m of members)await db.query('INSERT INTO workbase.project_members VALUES($1,$2,$3)',[w,recordId,m]);
   }else if(table==='tasks'){
    await owned(db,'projects',b.project_id,who);await owned(db,'members',b.assignee_id,who);
    const values=[id(b.project_id),id(b.assignee_id),text(b.title,'Task title'),text(b.description??'','Description',2000,true),date(b.due_date),choice(b.priority,['low','medium','high'],'priority'),choice(b.status,['backlog','in_progress','review','done'],'task status')];
    if(editing)await db.query('UPDATE workbase.tasks SET project_id=$1,assignee_id=$2,title=$3,description=$4,due_date=$5,priority=$6,status=$7 WHERE workspace_id=$8 AND id=$9',[...values,w,recordId]);
    else await db.query('INSERT INTO workbase.tasks(project_id,assignee_id,title,description,due_date,priority,status,workspace_id,id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[...values,w,recordId]);
   }else if(table==='milestones'){
    await owned(db,'projects',b.project_id,who);
    if(typeof b.completed!=='boolean')throw new AppError('Milestone completion must be true or false.');
    const values=[id(b.project_id),text(b.name,'Milestone name'),date(b.due_date),b.completed];
    if(editing)await db.query('UPDATE workbase.milestones SET project_id=$1,name=$2,due_date=$3,completed=$4 WHERE workspace_id=$5 AND id=$6',[...values,w,recordId]);
    else await db.query('INSERT INTO workbase.milestones(project_id,name,due_date,completed,workspace_id,id) VALUES($1,$2,$3,$4,$5,$6)',[...values,w,recordId]);
   }else if(table==='members'){
    authorize(who,['owner']);
    const role=choice(b.role,['owner','manager','member'],'role');
    if(old?.role==='owner')throw new AppError('The demo owner role is protected.',409);
    if(role==='owner')throw new AppError('The demo has one protected owner.',409);
    const values=[text(b.name,'Name'),email(b.email),role,text(b.title,'Job title')];
    if(editing)await db.query('UPDATE workbase.members SET name=$1,email=$2,role=$3,title=$4 WHERE workspace_id=$5 AND id=$6',[...values,w,recordId]);
    else await db.query('INSERT INTO workbase.members(name,email,role,title,workspace_id,id) VALUES($1,$2,$3,$4,$5,$6)',[...values,w,recordId]);
   }else if(table==='invoices'){
    authorize(who,['owner']);
    if(editing){
     // Lock status before checking the transition to prevent concurrent stale updates.
     const {rows:[locked]}=await db.query('SELECT status FROM workbase.invoices WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[w,recordId]);
     if(!locked)throw new AppError('Record not found in your workspace.',404);
     if(Object.hasOwn(b,'status')){
      if(Object.keys(b).length!==1)throw new AppError('Change invoice status separately from its details.');
      const status=choice(b.status,['sent','paid','void'],'invoice status');invoiceTransition(String(locked.status),status);
      await db.query("UPDATE workbase.invoices SET status=$1,paid_at=CASE WHEN $1='paid' THEN now() ELSE NULL END WHERE workspace_id=$2 AND id=$3",[status,w,recordId]);
     }else{
      if(locked.status!=='draft')throw new AppError('Only draft invoices can be edited.',409);
      await owned(db,'projects',b.project_id,who);
      const sum=calculateInvoice(b.items,b.tax_basis_points);
      await db.query('UPDATE workbase.invoices SET project_id=$1,due_date=$2,tax_basis_points=$3,subtotal=$4,tax=$5,total=$6 WHERE workspace_id=$7 AND id=$8',[id(b.project_id),date(b.due_date),sum.tax_basis_points,sum.subtotal,sum.tax,sum.total,w,recordId]);
      await db.query('DELETE FROM workbase.invoice_items WHERE workspace_id=$1 AND invoice_id=$2',[w,recordId]);
      for(const item of sum.items)await db.query('INSERT INTO workbase.invoice_items VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),w,recordId,item.description,item.quantity,item.unit_price]);
     }
    }else{
     await owned(db,'projects',b.project_id,who);
     const sum=calculateInvoice(b.items,b.tax_basis_points);
     const number=`WB-${randomUUID().slice(0,8).toUpperCase()}`;
     await db.query("INSERT INTO workbase.invoices(id,workspace_id,project_id,number,due_date,status,tax_basis_points,subtotal,tax,total) VALUES($1,$2,$3,$4,$5,'draft',$6,$7,$8,$9)",[recordId,w,id(b.project_id),number,date(b.due_date),sum.tax_basis_points,sum.subtotal,sum.tax,sum.total]);
     for(const item of sum.items)await db.query('INSERT INTO workbase.invoice_items VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),w,recordId,item.description,item.quantity,item.unit_price]);
    }
   }
  }
  await log(db,who,`${editing?'Updated':'Created'} ${table.slice(0,-1)}: ${String(b.name??b.title??old?.name??old?.title??old?.number??recordId)}`);
  return {id:recordId};
 });
}
export async function handle(req:Request,path:string[]) {
 try{
  if(req.method!=='GET'){
   const origin=req.headers.get('origin');
   if(origin&&origin!==new URL(req.url).origin)throw new AppError('Cross-origin request rejected.',403);
   if(req.headers.get('sec-fetch-site')==='cross-site')throw new AppError('Cross-site request rejected.',403);
  }
  await initialize();const [resource,key]=path;
  if(resource==='demo'&&req.method==='POST'){
   const b=await body(req);const role=choice(b.role,['owner','manager','member'],'demo role');
   // Existing visitors keep their private workspace when changing demo perspective.
   let who:Identity|undefined;
   try{who=await identity(req);}catch(e){if(!(e instanceof AppError&&e.status===401))throw e;}
   if(who){
    const {rows:[member]}=await database().query<Identity>('SELECT * FROM workbase.members WHERE workspace_id=$1 AND role=$2 ORDER BY name LIMIT 1',[who.workspace_id,role]);
    if(!member)throw new AppError('No team member has this role.',409);
    const token=await session(database(),member);return json({identity:member},200,{'Set-Cookie':cookie(token)});
   }
   const result=await createDemo(role);return json({identity:result.identity},201,{'Set-Cookie':cookie(result.token)});
  }
  const who=await identity(req);
  if(resource==='logout'&&req.method==='POST'){
   const token=req.headers.get('cookie')?.match(/(?:^|;\s*)workbase_session=([^;]+)/)?.[1];
   if(token)await database().query('DELETE FROM workbase.sessions WHERE token_hash=$1',[hash(token)]);
   return json({ok:true},200,{'Set-Cookie':cookie('')});
  }
  if(resource==='workspace'&&req.method==='GET')return json(await snapshot(who));
  if(resource==='reports'&&req.method==='GET'){
   authorize(who);const {rows}=await database().query('SELECT number,due_date,status,subtotal,tax,total FROM workbase.invoices WHERE workspace_id=$1 ORDER BY created_at DESC',[who.workspace_id]);
   const escape=(v:unknown)=>`"${String(v??'').replace(/"/g,'""')}"`;
   const csv=['Number,Due date,Status,Subtotal IDR,Tax IDR,Total IDR',...rows.map(r=>[r.number,String(r.due_date).slice(0,10),r.status,r.subtotal,r.tax,r.total].map(escape).join(','))].join('\r\n');
   return new Response(csv,{headers:{'Content-Type':'text/csv;charset=utf-8','Content-Disposition':'attachment; filename="workbase-demo-invoices.csv"','Cache-Control':'no-store'}});
  }
  if(tables.includes(resource as Table)){
   if(req.method==='GET'&&key){
    if(resource==='invoices')authorize(who);
    const row=await owned(database(),resource as Table,key,who);
    if(resource==='projects'&&who.role==='member')delete row.budget;
    return json(row);
   }
   return json(await mutate(req,who,resource as Table,key),req.method==='POST'?201:200);
  }
  throw new AppError('Endpoint not found.',404);
 }catch(e){
  if(e instanceof AppError)return json({error:e.message},e.status);
  const code=(e as {code?:string})?.code;
  if(code==='23505')return json({error:'A record with these details already exists.'},409);
  if(code==='23503')return json({error:'A related record no longer exists in this workspace.'},409);
  // Never return connection strings or driver error text to visitors.
  return json({error:'The database is temporarily unavailable. Nothing was accepted. Please retry.'},503);
 }
}
