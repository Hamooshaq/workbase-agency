import {createHash,randomBytes} from 'node:crypto';
import {database,type Sql} from './database.ts';
import {AppError} from './validation.ts';
export type Role='owner'|'manager'|'member';
export interface Identity extends Record<string,unknown> {id:string;workspace_id:string;name:string;role:Role;email:string}
export const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
export async function session(db:Sql, member:Identity) {
 const token=randomBytes(32).toString('hex');
 await db.query("INSERT INTO workbase.sessions(token_hash,workspace_id,member_id,expires_at) VALUES($1,$2,$3,now()+interval '8 hours')",[hash(token),member.workspace_id,member.id]);
 return token;
}
export async function identity(request:Request):Promise<Identity> {
 const token=request.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith('workbase_session='))?.slice(17);
 if (!token || !/^[a-f0-9]{64}$/.test(token)) throw new AppError('Start a private demo to continue.',401);
 const {rows}=await database().query<Identity>(`SELECT m.* FROM workbase.sessions s JOIN workbase.members m ON m.id=s.member_id AND m.workspace_id=s.workspace_id JOIN workbase.workspaces w ON w.id=s.workspace_id WHERE s.token_hash=$1 AND s.expires_at>now() AND w.expires_at>now()`,[hash(token)]);
 if(!rows[0]) throw new AppError('Your demo session expired. Start a new private demo.',401);
 return rows[0];
}
export function authorize(who:Identity,roles:Role[]=['owner','manager']) {
 if(!roles.includes(who.role)) throw new AppError('Your role does not have permission for this action.',403);
}
export function cookie(token:string) {
 return `workbase_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${token?28800:0}${process.env.NODE_ENV==='production'?'; Secure':''}`;
}
